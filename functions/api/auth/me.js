import { isOfficialUser, json, membership } from '../../_lib/community.js';
import { getSessionUser } from '../../_lib/session.js';

export async function onRequestGet({ request, env }) {
  const user = await getSessionUser(request, env);
  if (!user) return json({ authenticated: false });
  // Without DISCORD_GUILD_ID everyone signed in may take part, and no page pays for a query.
  const isMember = !env.DISCORD_GUILD_ID || !env.DB || (await membership(env, user).catch(() => ({ member: false }))).member;
  return json({
    authenticated: true,
    is_official: isOfficialUser(user, env),
    is_member: isMember,
    user: { id: user.id, username: user.username, global_name: user.global_name, avatar_url: user.avatar_url }
  });
}
