import { json, sameOrigin, userOrError } from '../../_lib/community.js';
import { notificationsSince, unreadCount } from '../../_lib/notify.js';

const PAGE = 30;

export async function onRequestGet({ request, env }) {
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  const closed = { configured: false, notifications: [], next_cursor: null };
  if (!env.DB) return json(closed);
  const [at, after] = (new URL(request.url).searchParams.get('cursor') || '').split('|');
  try {
    await env.DB.prepare('DELETE FROM notifications WHERE created_at<=?').bind(notificationsSince()).run();
    const rows = (await env.DB.prepare(`SELECT id,type,title,detail,href,count,created_at,read_at FROM notifications WHERE member_id=?
      ${after ? 'AND (created_at<? OR (created_at=? AND id<?))' : ''} ORDER BY created_at DESC, id DESC LIMIT ${PAGE + 1}`)
      .bind(String(user.id), ...(after ? [at, at, after] : [])).all()).results || [];
    const shown = rows.slice(0, PAGE);
    const last = shown.at(-1);
    return json({ configured: true, notifications: shown, unread: await unreadCount(env, user), next_cursor: rows.length > PAGE ? `${last.created_at}|${last.id}` : null });
  } catch (error) {
    if (/no such table/i.test(String(error?.message))) return json(closed);
    return json({ error: 'storage_failed' }, 503);
  }
}

// { id } marks one as read, { all: true } marks every one.
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'database_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  let data;
  try { data = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  if (data?.all !== true && !data?.id) return json({ error: 'invalid_request' }, 400);
  const one = data.all !== true;
  try {
    await env.DB.prepare(`UPDATE notifications SET read_at=? WHERE member_id=? AND read_at IS NULL ${one ? 'AND id=?' : ''}`)
      .bind(new Date().toISOString(), String(user.id), ...(one ? [String(data.id)] : [])).run();
  } catch { return json({ error: 'storage_failed' }, 503); }
  return json({ ok: true, unread: await unreadCount(env, user) });
}
