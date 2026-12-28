import { isOfficialUser, json, sameOrigin, userOrError } from '../../_lib/community.js';
import { expireOrders, notMigrated, withFee } from '../../_lib/orders.js';

const failed = error => json({ error: notMigrated(error) ? 'migration_required' : 'storage_failed' }, 503);

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'database_not_configured' }, 503);
  if (!isOfficialUser(await userOrError(request, env), env)) return json({ error: 'official_only' }, 403);
  try {
    await expireOrders(env);
    // shortcut: the newest 100 only, add pages once real orders come in
    const rows = await env.DB.prepare(`SELECT o.id,o.plan,o.season_title,o.amount,o.minecraft_name,o.status,o.pay_method,o.is_test,o.created_at,
      COALESCE(m.global_name,m.username,o.member_id) member_name FROM orders o LEFT JOIN site_members m ON m.discord_id=o.member_id
      ORDER BY o.created_at DESC,o.id DESC LIMIT 100`).all();
    return json({ orders: (rows.results || []).map(withFee) });
  } catch (error) { return failed(error); }
}

// { id }: cancels a test order, so the same season can be tried again. Real orders are not changed by hand.
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'database_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  const user = await userOrError(request, env);
  if (!isOfficialUser(user, env)) return json({ error: 'official_only' }, 403);
  let data;
  try { data = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const id = String(data?.id || ''), now = new Date().toISOString();
  const open = "id=? AND is_test=1 AND status='pending'";
  try {
    const [, result] = await env.DB.batch([
      env.DB.prepare(`INSERT INTO order_events (order_id,status,actor,created_at) SELECT id,'cancelled',?,? FROM orders WHERE ${open}`).bind(String(user.id), now, id),
      env.DB.prepare(`UPDATE orders SET status='cancelled',updated_at=? WHERE ${open}`).bind(now, id)
    ]);
    return result.meta?.changes ? json({ ok: true }) : json({ error: 'order_not_open' }, 409);
  } catch (error) { return failed(error); }
}
