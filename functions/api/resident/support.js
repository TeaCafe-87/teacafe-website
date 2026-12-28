import { isOfficialUser, json, userOrError, writer } from '../../_lib/community.js';
import { TICKET_CATEGORIES, listTickets, messagesOf, mustWait, notOpenYet, readMessage, storeMessage, tidyTickets } from '../../_lib/tickets.js';
import { readFeatures } from '../site-features.js';

const mine = (env, id, member) => env.DB.prepare('SELECT id,category,title,status,updated_at FROM tickets WHERE id=? AND member_id=?').bind(Number(id) || 0, member).first();

// The member's own tickets, or one of them with ?id=. `open` says whether writing is allowed now.
export async function onRequestGet({ request, env }) {
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  if (!env.DB) return json({ configured: false, tickets: [], next_cursor: null });
  const query = new URL(request.url).searchParams;
  const member = String(user.id);
  try {
    await tidyTickets(env);
    const { enabled, note } = (await readFeatures(env)).support;
    const state = { configured: true, open: enabled || isOfficialUser(user, env), note };
    if (!query.has('id')) return json({ ...state, ...await listTickets(env, { member, cursor: query.get('cursor') }) });
    const ticket = await mine(env, query.get('id'), member);
    if (!ticket) return json({ error: 'ticket_not_found' }, 404);
    // The member sees who answered as 管理員, not which one.
    const messages = (await messagesOf(env, ticket.id)).map(({ author_name, ...message }) => message);
    return json({ ...state, ticket, messages });
  } catch (error) {
    return notOpenYet(error) ? json({ configured: false, tickets: [], next_cursor: null }) : json({ error: 'storage_failed' }, 503);
  }
}

// Form data: { category, title, body, media } opens a ticket, { ticket, body, media } answers an open one. Only officials close and reopen.
export async function onRequestPost({ request, env, waitUntil }) {
  const { user, settled, error: refused } = await writer(request, env);
  if (refused) return refused;
  const { form, body, files, error } = await readMessage(request);
  if (error) return error;
  const member = String(user.id);
  const id = form.get('ticket');
  try {
    await tidyTickets(env);
    const ticket = id && await mine(env, id, member);
    if (id && !ticket) return json({ error: 'ticket_not_found' }, 404);
    if (ticket?.status === 'closed') return json({ error: 'ticket_closed' }, 409);
    if (!isOfficialUser(user, env) && !(await readFeatures(env)).support.enabled) return json({ error: 'feature_paused' }, 503);

    const category = String(form.get('category') || '');
    const title = String(form.get('title') || '').trim();
    if (ticket ? !body && !files.length : !body || !title || title.length > 100 || !Object.hasOwn(TICKET_CATEGORIES, category)) return json({ error: 'invalid_message' }, 400);
    if (await mustWait(env, member, settled)) return json({ error: 'approval_required' }, 403);
    const hour = new Date(Date.now() - 3600000).toISOString(), day = new Date(Date.now() - 86400000).toISOString();
    const recent = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM ticket_messages WHERE author_id=? AND from_staff=0 AND created_at>?) messages, (SELECT COUNT(*) FROM tickets WHERE member_id=? AND created_at>?) tickets').bind(member, hour, member, day).first();
    if (recent.messages >= 20 || (!ticket && recent.tickets >= 5)) return json({ error: 'ticket_rate_limited' }, 429);
    // Asked before the files are stored; the unique index decides if two arrive together.
    if (!ticket && await env.DB.prepare("SELECT id FROM tickets WHERE member_id=? AND status<>'closed'").bind(member).first()) return json({ error: 'open_ticket_exists' }, 409);

    const now = new Date().toISOString();
    const failed = await storeMessage(env, {
      first: ticket ? env.DB.prepare("UPDATE tickets SET status='waiting_staff',updated_at=? WHERE id=? AND status<>'closed'").bind(now, ticket.id)
        : env.DB.prepare('INSERT INTO tickets (member_id,member_username,member_name,category,title,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').bind(member, String(user.username || 'Discord User'), user.global_name ? String(user.global_name) : null, category, title, now, now),
      ticket: ticket ? ["(SELECT id FROM tickets WHERE id=? AND status<>'closed')", ticket.id] : ["(SELECT id FROM tickets WHERE member_id=? AND status<>'closed')", member],
      author: user, staff: false, body, files
    });
    if (failed) return failed;
    if (ticket) return json({ ok: true, id: ticket.id });
    const opened = await env.DB.prepare('SELECT id FROM tickets WHERE member_id=? ORDER BY id DESC LIMIT 1').bind(member).first();
    if (env.DISCORD_SUPPORT_WEBHOOK) waitUntil(tellDiscord(env.DISCORD_SUPPORT_WEBHOOK, new URL(request.url).origin, opened.id, category));
    return json({ ok: true, id: opened.id }, 201);
  } catch (problem) {
    return notOpenYet(problem) ? json({ error: 'feature_paused' }, 503) : json({ error: 'storage_failed' }, 503);
  }
}

// Number, category and a link only: what the member wrote stays on the website.
async function tellDiscord(webhook, origin, id, category) {
  try {
    const response = await fetch(webhook, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowed_mentions: { parse: [] }, content: `新客服單 #${id}（${TICKET_CATEGORIES[category]}）${origin}/admin?ticket=${id}` })
    });
    if (!response.ok) console.error('Discord refused the ticket notice', response.status);
  } catch (error) { console.error('Could not send the ticket notice', error); }
}
