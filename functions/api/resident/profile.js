import { json, membership, userOrError } from '../../_lib/community.js';

// A field the site cannot know is null, and the page leaves it out.
export async function onRequestGet({ request, env }) {
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  if (!env.DB) return json({ configured: false });
  const id = String(user.id);
  try {
    const [row, link, { member }] = await Promise.all([
      env.DB.prepare('SELECT first_login_at,guild_joined_at FROM site_members WHERE discord_id=?').bind(id).first(),
      env.DB.prepare('SELECT minecraft_uuid uuid,minecraft_name name,verified_at FROM player_links WHERE discord_id=?').bind(id).first(),
      membership(env, user)
    ]);
    return json({
      configured: true, first_login_at: row?.first_login_at || null,
      is_member: env.DISCORD_GUILD_ID ? member : null, joined_at: env.DISCORD_GUILD_ID ? row?.guild_joined_at || null : null,
      minecraft: link || null
    });
  } catch { return json({ error: 'storage_failed' }, 503); }
}
