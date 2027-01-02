import { json, userOrError } from '../../_lib/community.js';
import { notMigrated } from '../../_lib/orders.js';

// configured: false until the plugin has reported once. stats is null when it has said nothing about this player.
export async function onRequestGet({ request, env }) {
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  const closed = { configured: false };
  if (!env.DB) return json(closed);
  try {
    const last = await env.DB.prepare('SELECT MAX(sent_at) at FROM bridge_requests').first();
    if (!last?.at) return json(closed);
    const row = await env.DB.prepare(`SELECT l.minecraft_uuid uuid,l.minecraft_name name,s.stats FROM player_links l
      LEFT JOIN player_stats s ON s.minecraft_uuid=lower(l.minecraft_uuid) WHERE l.discord_id=?`).bind(String(user.id)).first();
    return json({
      configured: true, synced_at: new Date(last.at * 1000).toISOString(),
      minecraft: row ? { uuid: row.uuid, name: row.name } : null, stats: row?.stats ? JSON.parse(row.stats) : null
    });
  } catch (error) { return notMigrated(error) ? json(closed) : json({ error: 'storage_failed' }, 503); }
}
