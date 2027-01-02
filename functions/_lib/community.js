import { pageOf } from './head.js';
import { notify } from './notify.js';
import { getSessionUser } from './session.js';

export const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
export const MAX_MEDIA_FILES = 30;
export const MEDIA_TYPES = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'],
  ['image/gif', 'gif'], ['video/mp4', 'mp4'], ['video/webm', 'webm']
]);

export async function hasValidSignature(file) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const ascii = (start, length) => String.fromCharCode(...bytes.slice(start, start + length));
  switch (file.type) {
    case 'image/jpeg': return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'image/png': return bytes[0] === 0x89 && ascii(1, 3) === 'PNG';
    case 'image/gif': return ascii(0, 4) === 'GIF8';
    case 'image/webp': return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP';
    case 'video/mp4': return ascii(4, 4) === 'ftyp';
    case 'video/webm': return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    default: return false;
  }
}

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

// The five forum topics, each with the older names stored in the database or used in old links.
const FORUM_TOPICS = {
  general: ['general', 'official'], help: ['help'], guide: ['guide', 'professions', 'homes', 'pets', 'pass'],
  trade: ['trade', 'economy'], suggestions: ['suggestions']
};
export const forumTopic = name => Object.keys(FORUM_TOPICS).find(topic => FORUM_TOPICS[topic].includes(name)) || null;
export const forumTopicNames = topic => FORUM_TOPICS[topic];

export async function userOrError(request, env) {
  const user = await getSessionUser(request, env);
  return user || null;
}

export function isOfficialUser(user, env) {
  if (!user?.id) return false;
  const reviewers = ['891516136464723998', '969660268265226251', ...String(env.OFFICIAL_DISCORD_IDS || '').split(',')];
  return reviewers.some(id => id.trim() === String(user.id));
}

export function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin;
}

// Who may write: anyone signed in, or only members of the Discord server once DISCORD_GUILD_ID is set.
// `since` starts the three-day wait for links and for reports that count.
export async function membership(env, user) {
  const row = await env.DB.prepare(`SELECT ${env.DISCORD_GUILD_ID ? 'guild_joined_at' : 'first_login_at'} since FROM site_members WHERE discord_id=?`).bind(String(user.id)).first();
  const official = isOfficialUser(user, env);
  return { member: official || !env.DISCORD_GUILD_ID || Boolean(row?.since), settled: official || Boolean(row?.since && row.since <= settledBefore()) };
}
export const settledBefore = () => new Date(Date.now() - 3 * 86400000).toISOString();

// The checks every write shares. Returns { user, settled } or { error: Response }.
export async function writer(request, env) {
  if (!env.DB) return { error: json({ error: 'database_not_configured' }, 503) };
  if (!sameOrigin(request)) return { error: json({ error: 'invalid_origin' }, 403) };
  const user = await getSessionUser(request, env);
  if (!user) return { error: json({ error: 'authentication_required' }, 401) };
  const { member, settled } = await membership(env, user);
  if (!member) return { error: json({ error: 'membership_required' }, 403) };
  return { user, settled };
}

// An official's decision on a post also closes its reports, and its author is told.
export async function decidePost(env, id, status, reason, guard) {
  const now = new Date().toISOString();
  const post = await env.DB.prepare('SELECT kind,title,author_id,status FROM community_posts WHERE id=?').bind(id).first();
  const [result] = await env.DB.batch([
    env.DB.prepare(`UPDATE community_posts SET status=?,reject_reason=?,held_at=NULL,updated_at=? WHERE id=? AND ${guard}`).bind(status, status === 'hidden' ? reason : null, now, id),
    env.DB.prepare(`UPDATE community_reports SET resolved_at=? WHERE post_id=? AND resolved_at IS NULL
      AND EXISTS (SELECT 1 FROM community_posts WHERE id=? AND status=? AND updated_at=?)`).bind(now, id, id, status, now)
  ]);
  if (!result.meta?.changes) return false;
  const about = { member: post.author_id, title: post.title };
  if (status === 'hidden') await notify(env, { ...about, type: 'rejected', detail: reason, href: `/resident/content?status=rejected#${id}` });
  else if (post.status !== 'published') await notify(env, { ...about, type: 'approved', href: `/${post.kind}/${id}` });
  return true;
}

// { post id: its media in order }. Without a thumbnail (older files) thumb_url is null.
export async function mediaOf(env, ids) {
  const byPost = Object.fromEntries(ids.map(id => [id, []]));
  if (!ids.length) return byPost;
  const rows = (await env.DB.prepare(`SELECT id,post_id,mime_type,byte_size,thumb_key,width,height FROM community_media WHERE post_id IN (${ids.map(() => '?').join(',')}) ORDER BY position`).bind(...ids).all()).results || [];
  for (const row of rows) byPost[row.post_id].push(publicMedia(row));
  return byPost;
}
export function publicMedia(row) {
  const url = `/api/community/media/${encodeURIComponent(row.id)}`;
  return { id: row.id, type: row.mime_type, size: row.byte_size, url, thumb_url: row.thumb_key ? `${url}?thumb=1` : null, width: row.width || null, height: row.height || null };
}

export function publicPost(row, media = []) {
  return {
    id: row.id, kind: row.kind, category: row.kind === 'forum' ? forumTopic(row.category) || 'general' : row.category,
    is_official: row.kind === 'forum' && row.category === 'official',
    title: row.title, body: row.body,
    author_id: row.author_id, author_username: row.author_username,
    author_name: row.author_name || row.author_username,
    author_avatar_url: row.author_avatar_url,
    created_at: row.created_at,
    like_count: Number(row.like_count || 0),
    comment_count: Number(row.comment_count || 0),
    share_count: Number(row.share_count || 0),
    liked: Boolean(row.liked),
    media
  };
}

// /forum/<id> and /gallery/<id>: that list's page with the post's own head.
export const postPage = (kind, context) => pageOf(kind, context, async () => {
  const { env, params: { id } } = context;
  const post = await env.DB.prepare("SELECT title,body FROM community_posts WHERE id=? AND kind=? AND status='published'").bind(id, kind).first();
  if (!post) return null;
  const [cover] = (await mediaOf(env, [id]))[id];
  return { title: post.title, text: post.body || '', path: `/${kind}/${encodeURIComponent(id)}`, image: cover && (cover.thumb_url || (cover.type.startsWith('image/') ? cover.url : null)) };
});

export async function findPublishedPost(env, id) {
  return env.DB.prepare("SELECT id FROM community_posts WHERE id = ? AND status = 'published' LIMIT 1").bind(id).first();
}

export function authorFields(user) {
  return [String(user.id), String(user.username || 'Discord User'), user.global_name ? String(user.global_name) : null, user.avatar_url ? String(user.avatar_url) : null];
}

export const mediaHeaders = (type, cache) => new Headers({ 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': cache });

// One uploaded file from R2, whole or the range a video player asks for. The caller has checked who may see it.
export async function streamObject(request, env, row, cache) {
  const headers = mediaHeaders(row.mime_type, cache);
  const rangeHeader = request.headers.get('Range');
  let options = {};
  if (rangeHeader) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
    if (!match) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${row.byte_size}` } });
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : row.byte_size - 1;
    if (start >= row.byte_size || end < start || end >= row.byte_size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${row.byte_size}` } });
    options = { range: { offset: start, length: end - start + 1 } };
  }
  const object = await env.GALLERY_MEDIA.get(row.object_key, options);
  if (!object) return json({ error: 'media_not_found' }, 404);
  headers.set('Accept-Ranges', 'bytes');
  if (rangeHeader) {
    const offset = object.range?.offset || 0;
    const length = object.range?.length || row.byte_size;
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${row.byte_size}`);
    headers.set('Content-Length', String(length));
  } else headers.set('Content-Length', String(row.byte_size));
  return new Response(object.body, { status: rangeHeader ? 206 : 200, headers });
}
