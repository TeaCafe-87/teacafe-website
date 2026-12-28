import { isOfficialUser, json, userOrError, writer } from '../../_lib/community.js';
import { currentSeason, expireOrders, notMigrated, SEASON_PRICE, STORE_FEE, SUPPORT_MAX, TERMS_VERSION, withFee } from '../../_lib/orders.js';

const PAGE = 20;
const PLAYER = /^\.?\w{3,16}$/; // a leading dot is how Bedrock players show up on Java servers

export async function onRequestGet({ request, env }) {
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  const closed = { configured: false, orders: [], next_cursor: null };
  if (!env.DB) return json(closed);
  const [at, after] = (new URL(request.url).searchParams.get('cursor') || '').split('|');
  try {
    await expireOrders(env);
    const rows = (await env.DB.prepare(`SELECT id,plan,season_title,amount,minecraft_name,status,pay_method,pay_code,pay_deadline,terms_version,created_at
      FROM orders WHERE member_id=? AND is_test=0 ${after ? 'AND (created_at<? OR (created_at=? AND id<?))' : ''} ORDER BY created_at DESC, id DESC LIMIT ${PAGE + 1}`)
      .bind(String(user.id), ...(after ? [at, at, after] : [])).all()).results || [];
    const shown = rows.slice(0, PAGE);
    const last = shown.at(-1);
    return json({ configured: true, orders: shown.map(withFee), next_cursor: rows.length > PAGE ? `${last.created_at}|${last.id}` : null });
  } catch (error) {
    return notMigrated(error) ? json(closed) : json({ error: 'storage_failed' }, 503);
  }
}

// { plan, player, pay_method, amount (support only, without the store fee), agreed: { order, age, terms } }
// No payment provider is connected, so only officials get through, and only to a test order. docs/backend.md lists what opening needs.
export async function onRequestPost({ request, env }) {
  const { user, error } = await writer(request, env);
  if (error) return error;
  if (!isOfficialUser(user, env)) return json({ error: 'purchase_closed' }, 403);
  let data;
  try { data = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const season = data?.plan === 'season';
  if (!season && data?.plan !== 'support') return json({ error: 'invalid_plan' }, 400);
  if (!['card', 'store'].includes(data.pay_method)) return json({ error: 'invalid_pay_method' }, 400);
  const player = typeof data.player === 'string' ? data.player.trim() : '';
  if (!PLAYER.test(player)) return json({ error: 'invalid_player' }, 400);
  if (!['order', 'age', 'terms'].every(name => data.agreed?.[name] === true)) return json({ error: 'terms_not_agreed' }, 400);
  const amount = season ? SEASON_PRICE : data.amount;
  if (!Number.isInteger(amount) || amount < 1 || amount > SUPPORT_MAX) return json({ error: 'invalid_amount' }, 400);
  const member = String(user.id);
  const now = new Date().toISOString();
  const id = `TC${now.slice(2, 10).replaceAll('-', '')}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  try {
    const current = season ? await currentSeason(env) : null;
    if (season && !current?.ends_at) return json({ error: 'season_not_ready' }, 409);
    await expireOrders(env);
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO orders (id,member_id,plan,season_id,season_title,amount,minecraft_name,status,pay_method,terms_version,agreed_at,is_test,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,'pending',?,?,?,1,?,?)`)
        .bind(id, member, data.plan, current?.id ?? null, current?.title ?? null, amount + (data.pay_method === 'store' ? STORE_FEE : 0), player, data.pay_method, TERMS_VERSION, now, now, now),
      env.DB.prepare("INSERT INTO order_events (order_id,status,actor,created_at) VALUES (?,'pending',?,?)").bind(id, member, now)
    ]);
  } catch (problem) {
    if (/UNIQUE.*season_id/i.test(String(problem?.message))) return json({ error: 'already_ordered' }, 409);
    return json({ error: notMigrated(problem) ? 'migration_required' : 'storage_failed' }, 503);
  }
  return json({ ok: true, id }, 201);
}
