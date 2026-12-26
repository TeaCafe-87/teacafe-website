import { json, userOrError, sameOrigin, writer, findPublishedPost, authorFields, isOfficialUser } from '../../_lib/community.js';
import { notify } from '../../_lib/notify.js';
import { featureEnabled } from '../site-features.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ configured: false, comments: [] });
  const postId = new URL(request.url).searchParams.get('post') || '';
  if (!postId) return json({ error: 'post_required' }, 400);
  const post = await findPublishedPost(env, postId);
  if (!post) return json({ error: 'post_not_found' }, 404);
  const result = await env.DB.prepare('SELECT id,post_id,body,author_id,author_username,author_name,author_avatar_url,created_at FROM community_comments WHERE post_id=? ORDER BY created_at ASC LIMIT 200').bind(postId).all();
  return json({ configured: true, comments: result.results || [] });
}

export async function onRequestPost({ request, env }) {
  const { user, settled, error } = await writer(request, env);
  if (error) return error;
  let data;
  try { data = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const postId = String(data.postId || '');
  const body = String(data.body || '').trim();
  if (!body || body.length > 1000) return json({ error: 'invalid_comment' }, 400);
  if (!await findPublishedPost(env, postId)) return json({ error: 'post_not_found' }, 404);
  const target = await env.DB.prepare('SELECT kind,title,author_id FROM community_posts WHERE id = ?').bind(postId).first();
  if (target && ['forum', 'gallery'].includes(target.kind) && !isOfficialUser(user, env) && !await featureEnabled(env, target.kind)) {
    return json({ error: 'feature_paused' }, 503);
  }
  if (!isOfficialUser(user, env)) {
    const links = body.match(/(?:https?:\/\/)?(?:www\.|discord\.gg\/)|https?:\/\//gi)?.length || 0;
    if (links && !settled) return json({ error: 'links_not_yet' }, 403);
    if (links > 1) return json({ error: 'too_many_links' }, 400);
    const ago = ms => new Date(Date.now() - ms).toISOString();
    const recent = (await env.DB.prepare('SELECT body,created_at FROM community_comments WHERE author_id=? AND created_at > ? ORDER BY created_at DESC LIMIT 20').bind(String(user.id), ago(3600000)).all()).results || [];
    if (recent.length >= 20) return json({ error: 'comment_hourly_limit' }, 429);
    if (recent[0]?.created_at > ago(30000)) return json({ error: 'comment_rate_limited' }, 429);
    if (recent.some(comment => comment.body === body)) return json({ error: 'duplicate_comment' }, 409);
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare('INSERT INTO community_comments (id,post_id,body,author_id,author_username,author_name,author_avatar_url,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(id, postId, body, ...authorFields(user), now).run();
  if (target && target.author_id !== String(user.id)) await notify(env, { member: target.author_id, type: 'comment', title: target.title, href: `/${target.kind}/${postId}` });
  return json({ ok: true, comment: { id, post_id: postId, body, author_id: String(user.id), author_username: user.username, author_name: user.global_name || user.username, author_avatar_url: user.avatar_url, created_at: now } }, 201);
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: 'database_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  let data;
  try { data = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const id = String(data?.id || '');
  if (!id) return json({ error: 'comment_required' }, 400);
  const comment = await env.DB.prepare('SELECT id,post_id,author_id FROM community_comments WHERE id=? LIMIT 1').bind(id).first();
  if (!comment) return json({ error: 'comment_not_found' }, 404);
  if (comment.author_id !== String(user.id) && !isOfficialUser(user, env)) return json({ error: 'forbidden' }, 403);
  await env.DB.prepare('DELETE FROM community_comments WHERE id=?').bind(id).run();
  return json({ ok: true, post_id: comment.post_id });
}
