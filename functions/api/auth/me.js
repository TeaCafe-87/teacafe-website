import { isOfficialUser, json, membership } from '../../_lib/community.js';
import { unreadCount } from '../../_lib/notify.js';
import { getSessionUser } from '../../_lib/session.js';

export async function onRequestGet({ request, env }) {
  const user = await getSessionUser(request, env);
  if (!user) return json({ authenticated: false });
  // Without DISCORD_GUILD_ID everyone signed in may take part.
  const [{ member }, unread] = await Promise.all([
    env.DISCORD_GUILD_ID && env.DB ? membership(env, user).catch(() => ({ member: false })) : { member: true },
    unreadCount(env, user)
  ]);
  return json({
    authenticated: true,
    is_official: isOfficialUser(user, env),
    is_member: member,
    unread,
    user: { id: user.id, username: user.username, global_name: user.global_name, avatar_url: user.avatar_url }
  });
}
