import { MAX_TOTAL_BYTES, MEDIA_TYPES, hasValidSignature, json } from './community.js';

export const TICKET_CATEGORIES = { account: '帳號與登入', game: '遊戲問題', report: '檢舉', pass: '季卡與贊助', other: '其他' };
const MAX_IMAGES = 9;
const PAGE = 20;
const ago = days => new Date(Date.now() - days * 86400000).toISOString();

// Pages Functions have no scheduler, so the clock runs whenever tickets are read or written:
// seven days without an answer closes a ticket, and thirty days after that its files go.
export async function tidyTickets(env) {
  await env.DB.prepare("UPDATE tickets SET status='closed',closed_at=strftime('%Y-%m-%dT%H:%M:%fZ',updated_at,'+7 days') WHERE status='waiting_member' AND updated_at<=?").bind(ago(7)).run();
  const old = (await env.DB.prepare(`SELECT f.id,f.object_key FROM tickets t JOIN ticket_messages m ON m.ticket_id=t.id JOIN ticket_files f ON f.message_id=m.id
    WHERE t.status='closed' AND t.closed_at<=? AND f.object_key IS NOT NULL LIMIT 90`).bind(ago(30)).all()).results || [];
  if (!old.length || !env.GALLERY_MEDIA) return;
  try {
    await env.GALLERY_MEDIA.delete(old.map(file => file.object_key));
    await env.DB.prepare(`UPDATE ticket_files SET object_key=NULL WHERE id IN (${old.map(() => '?').join(',')})`).bind(...old.map(file => file.id)).run();
  } catch (error) { console.error('Could not delete old ticket files', error); } // tried again next time
}

// The newest first, optionally of one member or one status; the cursor is updated_at|id.
export async function listTickets(env, { member, status, cursor }) {
  const [at, after] = (cursor || '').split('|');
  const clauses = [...(member ? ['member_id=?'] : []), ...(status ? ['status=?'] : []), ...(after ? ['(updated_at<? OR (updated_at=? AND id<?))'] : [])];
  const rows = (await env.DB.prepare(`SELECT id,category,title,status,updated_at,member_username,member_name FROM tickets
    ${clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''} ORDER BY updated_at DESC, id DESC LIMIT ${PAGE + 1}`)
    .bind(...(member ? [member] : []), ...(status ? [status] : []), ...(after ? [at, at, Number(after)] : [])).all()).results || [];
  const tickets = rows.slice(0, PAGE);
  const last = tickets.at(-1);
  return { tickets, next_cursor: rows.length > PAGE ? `${last.updated_at}|${last.id}` : null };
}

export async function messagesOf(env, ticket) {
  const [messages, files] = await Promise.all([
    env.DB.prepare('SELECT id,from_staff,author_name,body,created_at FROM ticket_messages WHERE ticket_id=? ORDER BY created_at,rowid').bind(ticket).all(),
    env.DB.prepare('SELECT f.id,f.message_id,f.mime_type,f.object_key IS NULL expired FROM ticket_files f JOIN ticket_messages m ON m.id=f.message_id WHERE m.ticket_id=? ORDER BY f.position').bind(ticket).all()
  ]);
  return (messages.results || []).map(({ id, ...message }) => ({
    ...message, from_staff: Boolean(message.from_staff),
    files: (files.results || []).filter(file => file.message_id === id).map(file => ({ type: file.mime_type, url: file.expired ? null : `/api/resident/support/${file.id}` }))
  }));
}

// The words and files of one message, or { error: Response }. Nine images or one video, 20 MiB together.
export async function readMessage(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_TOTAL_BYTES + 1024 * 1024) return { error: json({ error: 'files_too_large' }, 413) };
  let form;
  try { form = await request.formData(); } catch { return { error: json({ error: 'invalid_form' }, 400) }; }
  const body = String(form.get('body') || '').trim();
  const files = form.getAll('media').filter(file => file instanceof File && (file.size || file.name));
  if (body.length > 5000) return { error: json({ error: 'invalid_message' }, 400) };
  if (files.some(file => !file.size || !MEDIA_TYPES.has(file.type)) || !(await Promise.all(files.map(hasValidSignature))).every(Boolean)) return { error: json({ error: 'unsupported_media_type' }, 415) };
  if (files.length > (files.some(file => file.type.startsWith('video/')) ? 1 : MAX_IMAGES)) return { error: json({ error: 'too_many_files' }, 413) };
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES) return { error: json({ error: 'files_too_large' }, 413) };
  return { form, body, files };
}

// Stores the files, then runs `first` (opens or updates the ticket) and adds the message, all or nothing.
// `ticket` is SQL for the ticket's id with its value. Returns null, or the refusal as a Response.
export async function storeMessage(env, { first, ticket: [sql, value], author, staff, body, files }) {
  if (files.length && !env.GALLERY_MEDIA) return json({ error: 'storage_not_configured' }, 503);
  const id = crypto.randomUUID();
  const stored = files.map(file => { const name = crypto.randomUUID(); return { id: name, file, key: `tickets/${id}/${name}.${MEDIA_TYPES.get(file.type)}` }; });
  try {
    for (const { file, key } of stored) await env.GALLERY_MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
    await env.DB.batch([
      first,
      env.DB.prepare(`INSERT INTO ticket_messages (id,ticket_id,from_staff,author_id,author_name,body,created_at) VALUES (?,${sql},?,?,?,?,?)`)
        .bind(id, value, staff ? 1 : 0, String(author.id), String(author.global_name || author.username || 'Discord User'), body, new Date().toISOString()),
      ...stored.map(({ id: name, file, key }, position) => env.DB.prepare('INSERT INTO ticket_files (id,message_id,position,object_key,mime_type,byte_size) VALUES (?,?,?,?,?,?)').bind(name, id, position, key, file.type, file.size))
    ]);
    return null;
  } catch (error) {
    if (stored.length) await env.GALLERY_MEDIA.delete(stored.map(item => item.key)).catch(() => {});
    // idx_tickets_open: another ticket of this member is open.
    if (/UNIQUE constraint/i.test(String(error?.message))) return json({ error: 'open_ticket_exists' }, 409);
    // An official closed the ticket while the member's answer was on its way.
    if (/NOT NULL constraint failed: ticket_messages\.ticket_id/i.test(String(error?.message))) return json({ error: 'ticket_closed' }, 409);
    console.error('Could not store a ticket message', error);
    return json({ error: 'storage_failed' }, 503);
  }
}

export async function closeTicket(env, id) {
  const result = await env.DB.prepare("UPDATE tickets SET status='closed',closed_at=? WHERE id=? AND status<>'closed'").bind(new Date().toISOString(), id).run();
  return Boolean(result.meta?.changes);
}

// A member who joined less than three days ago may send three messages, until an official lets them go on.
export async function mustWait(env, member, settled) {
  if (settled) return false;
  const row = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM ticket_messages WHERE author_id=? AND from_staff=0) sent, EXISTS(SELECT 1 FROM tickets WHERE member_id=? AND approved_at IS NOT NULL) approved').bind(member, member).first();
  return !row.approved && row.sent >= 3;
}

export const notOpenYet = error => /no such table/i.test(String(error?.message));
