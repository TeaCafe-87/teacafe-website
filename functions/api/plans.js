import { isOfficialUser, json, userOrError } from '../_lib/community.js';
import { currentSeason, SEASON_PRICE } from '../_lib/orders.js';

// Public: what /plans shows. `tester` is only there for officials, who may try the checkout.
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ configured: false, price: SEASON_PRICE, season: null });
  try {
    const user = await userOrError(request, env);
    const season = await currentSeason(env);
    const answer = { configured: true, price: SEASON_PRICE, season };
    if (!isOfficialUser(user, env)) return json(answer);
    const player = await env.DB.prepare('SELECT minecraft_uuid uuid,minecraft_name name FROM player_links WHERE discord_id=?').bind(String(user.id)).first();
    return json({ ...answer, tester: { player: player || null } });
  } catch { return json({ error: 'storage_failed' }, 503); }
}
