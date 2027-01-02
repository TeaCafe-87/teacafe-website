import { json } from '../../_lib/community.js';
import { notMigrated } from '../../_lib/orders.js';

// The server plugin reports here; docs/backend.md describes the agreement. Every request is signed with BRIDGE_SECRET,
// so the site password (_middleware.js) and the Discord login do not apply.
const WINDOW = 300; // seconds a clock may differ
const MAX_BYTES = 256 * 1024;
const MAX_PLAYERS = 200;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const amount = value => Number.isFinite(value) && value >= 0;
const whole = value => Number.isSafeInteger(value) && value >= 0;

// One reported player as it is stored, or null when anything in it is wrong. A number the plugin does not know is left out.
function readPlayer(player) {
  const uuid = typeof player?.uuid === 'string' ? player.uuid.toLowerCase() : '';
  const { beans, playtime_minutes, pass } = player || {};
  if (!UUID.test(uuid) || (beans !== undefined && !amount(beans)) || (playtime_minutes !== undefined && !whole(playtime_minutes))) return null;
  if (pass !== undefined && !(pass && typeof pass.season === 'string' && pass.season.trim() && pass.season.length <= 60
    && whole(pass.level) && whole(pass.xp) && whole(pass.xp_needed))) return null;
  return { uuid, stats: { beans, playtime_minutes, pass: pass && { season: pass.season.trim(), level: pass.level, xp: pass.xp, xp_needed: pass.xp_needed } } };
}

async function signedBy(secret, signature, text) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(signature.match(/../g), pair => parseInt(pair, 16)), new TextEncoder().encode(text));
}

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.BRIDGE_SECRET) return json({ error: 'bridge_not_configured' }, 503);
  const sentAt = request.headers.get('X-Bridge-Time') || '';
  const signature = request.headers.get('X-Bridge-Signature') || '';
  const now = Math.floor(Date.now() / 1000);
  // Lower case only: the same signature in capitals would pass as a new one.
  if (!/^\d{10}$/.test(sentAt) || !/^[0-9a-f]{64}$/.test(signature)) return json({ error: 'invalid_signature' }, 401);
  if (Math.abs(now - sentAt) > WINDOW) return json({ error: 'expired' }, 401);
  if (Number(request.headers.get('Content-Length')) > MAX_BYTES) return json({ error: 'too_large' }, 413);
  const body = await request.text();
  if (body.length > MAX_BYTES) return json({ error: 'too_large' }, 413);
  if (!(await signedBy(env.BRIDGE_SECRET, signature, `${sentAt}.${body}`))) return json({ error: 'invalid_signature' }, 401);

  let data;
  try { data = JSON.parse(body); } catch { return json({ error: 'invalid_json' }, 400); }
  if (!Array.isArray(data?.players) || data.players.length > MAX_PLAYERS) return json({ error: 'invalid_players' }, 400);
  const players = data.players.map(readPlayer);
  // All or nothing, so a mistake in the plugin shows at once.
  if (players.includes(null)) return json({ error: 'invalid_player', index: players.indexOf(null) }, 400);

  try {
    // One transaction: when storing fails the signature is not kept either, and the plugin may send the same request again.
    await env.DB.batch([
      env.DB.prepare('INSERT INTO bridge_requests (signature,sent_at) VALUES (?,?)').bind(signature, Number(sentAt)),
      env.DB.prepare(`INSERT INTO player_stats (minecraft_uuid,stats,reported_at)
        SELECT json_extract(value,'$.uuid'), json_extract(value,'$.stats'), ? FROM json_each(?)
        WHERE json_extract(value,'$.uuid') IN (SELECT lower(minecraft_uuid) FROM player_links)
        ON CONFLICT(minecraft_uuid) DO UPDATE SET stats=excluded.stats,reported_at=excluded.reported_at WHERE excluded.reported_at>=player_stats.reported_at`)
        .bind(Number(sentAt), JSON.stringify(players)),
      env.DB.prepare('DELETE FROM bridge_requests WHERE sent_at<?').bind(now - 2 * WINDOW)
    ]);
  } catch (error) {
    if (/UNIQUE.*signature/i.test(String(error?.message))) return json({ error: 'already_received' }, 409);
    return json({ error: notMigrated(error) ? 'migration_required' : 'storage_failed' }, 503);
  }
  return json({ ok: true });
}
