import { isOfficialUser, json, membership, sameOrigin, userOrError } from '../../_lib/community.js';
import { notify } from '../../_lib/notify.js';
import { closeTicket, listTickets, messagesOf, mustWait, readMessage, storeMessage, tidyTickets } from '../../_lib/tickets.js';

const STATUSES = ['waiting_staff', 'waiting_member', 'closed'];
const find = (env, id) => env.DB.prepare('SELECT * FROM tickets WHERE id=?').bind(Number(id) || 0).first();
const linkTo = ticket => ({ member: ticket.member_id, title: ticket.title, href: `/resident/support?ticket=${ticket.id}` });

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'storage_not_configured' }, 503);
  if (!isOfficialUser(await userOrError(request, env), env)) return json({ error: 'official_only' }, 403);
  const query = new URL(request.url).searchParams;
  const status = query.get('status');
  if (status && !STATUSES.includes(status)) return json({ error: 'invalid_status' }, 400);
  try {
    await tidyTickets(env);
    if (!query.has('id')) return json({ ...await listTickets(env, { status, cursor: query.get('cursor') }), discord_ready: Boolean(env.DISCORD_SUPPORT_WEBHOOK) });
    const ticket = await find(env, query.get('id'));
    if (!ticket) return json({ error: 'ticket_not_found' }, 404);
    const { settled } = await membership(env, { id: ticket.member_id });
    return json({ ticket, messages: await messagesOf(env, ticket.id), needs_approval: await mustWait(env, ticket.member_id, settled) });
  } catch { return json({ error: 'storage_failed' }, 503); }
}

// Form data: { ticket, body, media } answers (and reopens), { ticket, close: 1 } closes, { ticket, approve: 1 } lets a new member go on.
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'storage_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  const user = await userOrError(request, env);
  if (!isOfficialUser(user, env)) return json({ error: 'official_only' }, 403);
  const { form, body, files, error } = await readMessage(request);
  if (error) return error;
  try {
    const ticket = await find(env, form.get('ticket'));
    if (!ticket) return json({ error: 'ticket_not_found' }, 404);
    if (form.get('close')) {
      if (await closeTicket(env, ticket.id)) await notify(env, { ...linkTo(ticket), type: 'ticket_closed' });
      return json({ ok: true });
    }
    if (form.get('approve')) {
      await env.DB.prepare('UPDATE tickets SET approved_at=? WHERE id=?').bind(new Date().toISOString(), ticket.id).run();
      return json({ ok: true });
    }
    if (!body && !files.length) return json({ error: 'invalid_message' }, 400);
    const first = env.DB.prepare("UPDATE tickets SET status='waiting_member',updated_at=?,closed_at=NULL WHERE id=?").bind(new Date().toISOString(), ticket.id);
    const failed = await storeMessage(env, { first, ticket: ['?', ticket.id], author: user, staff: true, body, files });
    if (failed) return failed;
    await notify(env, { ...linkTo(ticket), type: 'ticket' });
    return json({ ok: true });
  } catch { return json({ error: 'storage_failed' }, 503); }
}
