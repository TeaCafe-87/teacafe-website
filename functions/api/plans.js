import { isOfficialUser, json, userOrError } from '../_lib/community.js';
import { currentSeason, SEASON_PRICE, STORE_FEE } from '../_lib/orders.js';

// Public: what /plans shows. `tester` is only there for officials, who may try the checkout.
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ configured: false, price: SEASON_PRICE, season: null });
  try {
    const user = await userOrError(request, env);
    const answer = { configured: true, price: SEASON_PRICE, store_fee: STORE_FEE, season: await currentSeason(env) };
    return json(isOfficialUser(user, env) ? { ...answer, tester: true } : answer);
  } catch { return json({ error: 'storage_failed' }, 503); }
}
