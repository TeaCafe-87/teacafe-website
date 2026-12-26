import { isOfficialUser, json, mediaOf, publicPost, sameOrigin, userOrError, writer } from '../../_lib/community.js';
import { featureEnabled } from '../site-features.js';

const PAGE = 20;
// A post hidden by reports waits for an official, like a new one.
const STATUS = {
  pending: "(p.status='pending' OR (p.status='hidden' AND p.held_at IS NOT NULL))",
  published: "p.status='published'",
  rejected: "p.status='hidden' AND p.held_at IS NULL"
};
const statusOf = row => row.status === 'published' ? 'published' : row.status === 'pending' || row.held_at ? 'pending' : 'rejected';

export async function onRequestGet({ request, env }) {
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  if (!env.DB) return json({ configured: false, posts: [], next_cursor: null });
  const query = new URL(request.url).searchParams;
  const status = query.get('status');
  if (status && !Object.hasOwn(STATUS, status)) return json({ error: 'invalid_status' }, 400);
  const [at, after] = (query.get('cursor') || '').split('|');
  const clauses = ['p.author_id=?', ...(status ? [STATUS[status]] : []), ...(after ? ['(p.created_at<? OR (p.created_at=? AND p.id<?))'] : [])];
  try {
    const rows = (await env.DB.prepare(`SELECT p.*, (SELECT COUNT(*) FROM community_likes l WHERE l.post_id=p.id) like_count,
      (SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id) comment_count
      FROM community_posts p WHERE ${clauses.join(' AND ')} ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE + 1}`)
      .bind(String(user.id), ...(after ? [at, at, after] : [])).all()).results || [];
    const shown = rows.slice(0, PAGE);
    const media = await mediaOf(env, shown.map(row => row.id));
    const last = shown.at(-1);
    return json({
      configured: true,
      posts: shown.map(row => ({ ...publicPost(row, media[row.id]), status: statusOf(row), reject_reason: statusOf(row) === 'rejected' ? row.reject_reason : null })),
      next_cursor: rows.length > PAGE ? `${last.created_at}|${last.id}` : null
    });
  } catch { return json({ error: 'storage_failed' }, 503); }
}

const input = async request => { try { return await request.json(); } catch { return {}; } };

// { id, title, body }: the author sends a rejected post back for review.
export async function onRequestPost({ request, env }) {
  const { user, error } = await writer(request, env);
  if (error) return error;
  const data = await input(request);
  const id = String(data?.id || ''), title = String(data?.title || '').trim(), body = String(data?.body || '').trim();
  if (!title || title.length > 100 || body.length > 5000) return json({ error: 'invalid_post' }, 400);
  const post = await env.DB.prepare('SELECT kind FROM community_posts WHERE id=? AND author_id=?').bind(id, String(user.id)).first();
  if (!post) return json({ error: 'post_not_found' }, 404);
  if (!isOfficialUser(user, env) && !await featureEnabled(env, post.kind)) return json({ error: 'feature_paused' }, 503);
  const result = await env.DB.prepare(`UPDATE community_posts AS p SET title=?,body=?,status='pending',reject_reason=NULL,updated_at=? WHERE p.id=? AND p.author_id=? AND ${STATUS.rejected}`)
    .bind(title, body, new Date().toISOString(), id, String(user.id)).run();
  return result.meta?.changes ? json({ ok: true, status: 'pending' }) : json({ error: 'post_not_rejected' }, 409);
}

// { id }: the author deletes a post in any state, with its files, comments and notices.
export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: 'database_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  const id = String((await input(request))?.id || '');
  const member = String(user.id);
  if (!await env.DB.prepare('SELECT id FROM community_posts WHERE id=? AND author_id=?').bind(id, member).first()) return json({ error: 'post_not_found' }, 404);
  try {
    const files = (await env.DB.prepare('SELECT object_key,thumb_key FROM community_media WHERE post_id=?').bind(id).all()).results || [];
    const keys = files.flatMap(file => [file.object_key, file.thumb_key]).filter(Boolean);
    // Files first: if storage fails the post is still listed, and deleting it can be tried again.
    if (keys.length) await env.GALLERY_MEDIA.delete(keys);
    await env.DB.prepare('DELETE FROM community_posts WHERE id=? AND author_id=?').bind(id, member).run(); // the rest cascades
  } catch { return json({ error: 'storage_failed' }, 503); }
  await env.DB.prepare('DELETE FROM notifications WHERE member_id=? AND instr(href,?)>0').bind(member, id).run().catch(() => {});
  return json({ ok: true });
}
