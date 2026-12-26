// What is sold and at what price is decided here, never by the page.
export const SEASON_PRICE = 250; // NT$; also written out in plans.html (tests/plans.mjs checks)
export const SUPPORT_MAX = 20000; // shortcut: provisional limit for test orders, set the real range with the payment provider
export const TERMS_VERSION = '2026-12-26'; // the date of the terms in legal.html (tests/plans.mjs checks)

// The season under way, or null. Without an end date it is under way until one is set.
export async function currentSeason(env) {
  const season = await env.DB.prepare('SELECT id,title,starts_at,ends_at FROM pass_seasons WHERE active=1 ORDER BY updated_at DESC LIMIT 1').first();
  const now = Date.now();
  if (!season || Date.parse(season.starts_at) > now || Date.parse(season.ends_at) <= now) return null;
  return season;
}

// Store codes that ran out become cancelled orders. Called before orders are read or added.
export async function expireOrders(env) {
  const now = new Date().toISOString();
  const late = "status='pending' AND pay_deadline<=?";
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO order_events (order_id,status,actor,created_at) SELECT id,'cancelled','system',? FROM orders WHERE ${late}`).bind(now, now),
    env.DB.prepare(`UPDATE orders SET status='cancelled',updated_at=? WHERE ${late}`).bind(now, now)
  ]);
}

export const notMigrated = error => /no such table/i.test(String(error?.message));
