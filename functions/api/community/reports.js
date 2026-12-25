import { json, userOrError, sameOrigin, isOfficialUser, writer, publicPost, mediaOf, decidePost, settledBefore } from '../../_lib/community.js';

const HOLD_AT = 3; // reports by settled members that hide a post until an official decides

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'storage_not_configured' }, 503);
  if (!isOfficialUser(await userOrError(request, env), env)) return json({ error: 'official_only' }, 403);
  const rows = (await env.DB.prepare(`SELECT * FROM community_posts p WHERE EXISTS (SELECT 1 FROM community_reports r WHERE r.post_id=p.id AND r.resolved_at IS NULL)
    ORDER BY held_at IS NULL, updated_at DESC LIMIT 50`).all()).results || [];
  const ids = rows.map(row => row.id);
  const media = await mediaOf(env, ids);
  const reports = ids.length ? (await env.DB.prepare(`SELECT post_id,reporter_name,reason,created_at FROM community_reports WHERE resolved_at IS NULL AND post_id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at`).bind(...ids).all()).results || [] : [];
  return json({ posts: rows.map(row => ({ ...publicPost(row, media[row.id]), held: Boolean(row.held_at), reports: reports.filter(report => report.post_id === row.id) })) });
}

// { postId, reason } reports a post; { postId, decision: 'restore' | 'hide', reason } is an official's answer.
export async function onRequestPost({ request, env }) {
  let input;
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  try { input = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const { user, error } = await writer(request, env);
  if (error) return error;
  const id = String(input?.postId || '');
  const reason = String(input?.reason || '').trim();
  if (input?.decision !== undefined) {
    if (!isOfficialUser(user, env)) return json({ error: 'official_only' }, 403);
    if (!['restore', 'hide'].includes(input.decision)) return json({ error: 'invalid_decision' }, 400);
    if (input.decision === 'hide' && (!reason || reason.length > 200)) return json({ error: 'reason_required' }, 400);
    const reported = 'EXISTS (SELECT 1 FROM community_reports r WHERE r.post_id=community_posts.id AND r.resolved_at IS NULL)';
    if (!await decidePost(env, id, input.decision === 'restore' ? 'published' : 'hidden', reason, reported)) return json({ error: 'not_reported' }, 409);
    return json({ ok: true });
  }

  if (!reason || reason.length > 200) return json({ error: 'reason_required' }, 400);
  const post = await env.DB.prepare("SELECT author_id FROM community_posts WHERE id=? AND status='published'").bind(id).first();
  if (!post) return json({ error: 'post_not_found' }, 404);
  if (post.author_id === String(user.id)) return json({ error: 'own_post' }, 400);
  const day = new Date(Date.now() - 86400000).toISOString();
  const today = await env.DB.prepare('SELECT COUNT(*) count FROM community_reports WHERE reporter_id=? AND created_at>?').bind(String(user.id), day).first();
  if (Number(today?.count) >= 10) return json({ error: 'report_rate_limited' }, 429);
  const now = new Date().toISOString();
  const added = await env.DB.prepare('INSERT OR IGNORE INTO community_reports (post_id,reporter_id,reporter_name,reason,created_at) VALUES (?,?,?,?,?)')
    .bind(id, String(user.id), String(user.global_name || user.username || 'Discord User'), reason, now).run();
  if (!added.meta?.changes) return json({ error: 'already_reported' }, 409);
  // One statement counts and hides, so two reports at the same moment cannot both miss the third.
  await env.DB.prepare(`UPDATE community_posts SET status='hidden',held_at=?,updated_at=? WHERE id=? AND status='published' AND category<>'official' AND
    (SELECT COUNT(*) FROM community_reports r JOIN site_members m ON m.discord_id=r.reporter_id
      WHERE r.post_id=community_posts.id AND r.resolved_at IS NULL AND m.${env.DISCORD_GUILD_ID ? 'guild_joined_at' : 'first_login_at'}<=?)>=${HOLD_AT}`)
    .bind(now, now, id, settledBefore()).run();
  return json({ ok: true }, 201);
}
