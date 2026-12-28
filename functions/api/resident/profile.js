import { json, membership, sameOrigin, userOrError } from '../../_lib/community.js';
import { notMigrated } from '../../_lib/orders.js';

// The Minecraft name a member typed; '' when they have not, null before migration 0015.
async function claimedName(env, id) {
  try { return (await env.DB.prepare('SELECT minecraft_name name FROM player_claims WHERE discord_id=?').bind(id).first())?.name || ''; }
  catch (error) { if (notMigrated(error)) return null; throw error; }
}

// A field the site cannot know is null, and the page leaves it out.
export async function onRequestGet({ request, env }) {
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  if (!env.DB) return json({ configured: false });
  const id = String(user.id);
  try {
    const [row, link, claimed, { member }] = await Promise.all([
      env.DB.prepare('SELECT first_login_at,guild_joined_at FROM site_members WHERE discord_id=?').bind(id).first(),
      env.DB.prepare('SELECT minecraft_uuid uuid,minecraft_name name,verified_at FROM player_links WHERE discord_id=?').bind(id).first(),
      claimedName(env, id),
      membership(env, user)
    ]);
    return json({
      configured: true, first_login_at: row?.first_login_at || null,
      is_member: env.DISCORD_GUILD_ID ? member : null, joined_at: env.DISCORD_GUILD_ID ? row?.guild_joined_at || null : null,
      minecraft: link || null,
      claimed_name: link ? null : claimed
    });
  } catch { return json({ error: 'storage_failed' }, 503); }
}

// { minecraft_name }: the member's own word for it, kept apart from player_links. An empty name removes it.
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'database_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  let data;
  try { data = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const name = typeof data?.minecraft_name === 'string' ? data.minecraft_name.trim() : null;
  if (name === null || (name && !/^[A-Za-z0-9_]{3,16}$/.test(name))) return json({ error: 'invalid_minecraft_name' }, 400);
  const id = String(user.id);
  try {
    if (!name) await env.DB.prepare('DELETE FROM player_claims WHERE discord_id=?').bind(id).run();
    else if (await env.DB.prepare('SELECT 1 FROM player_links WHERE discord_id=?').bind(id).first()) return json({ error: 'already_linked' }, 409);
    else await env.DB.prepare(`INSERT INTO player_claims (discord_id,minecraft_name,updated_at) VALUES (?,?,?)
      ON CONFLICT(discord_id) DO UPDATE SET minecraft_name=excluded.minecraft_name,updated_at=excluded.updated_at`).bind(id, name, new Date().toISOString()).run();
  } catch (error) { return json({ error: notMigrated(error) ? 'migration_required' : 'storage_failed' }, 503); }
  return json({ ok: true, claimed_name: name });
}
