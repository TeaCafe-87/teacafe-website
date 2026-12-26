import { MAX_TOTAL_BYTES, MAX_MEDIA_FILES, MEDIA_TYPES, hasValidSignature, json, userOrError, publicPost, publicMedia, mediaOf, authorFields, isOfficialUser, writer, forumTopic, forumTopicNames } from '../../_lib/community.js';
import { verifyTurnstile } from '../../_lib/turnstile.js';
import { featureEnabled } from '../site-features.js';

const PAGE = 20;
const COLUMNS = `p.*, (SELECT COUNT(*) FROM community_likes l WHERE l.post_id=p.id) like_count,
  (SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id) comment_count,
  (SELECT COUNT(*) FROM community_shares s WHERE s.post_id=p.id) share_count,
  EXISTS(SELECT 1 FROM community_likes l WHERE l.post_id=p.id AND l.author_id=?) liked`;
const LIVE = `FROM community_posts p WHERE p.kind=? AND p.status='published' AND NOT (p.author_id='teacafe-system' AND p.id LIKE 'discussion-%')`;

// Last month in Taiwan, as [start, end).
export function lastMonth(now = Date.now()) {
  const taipei = new Date(now + 8 * 3600000);
  const start = back => new Date(Date.UTC(taipei.getUTCFullYear(), taipei.getUTCMonth() - back, 1) - 8 * 3600000).toISOString();
  return [start(1), start(0)];
}

// hot: likes plus twice the comments of the last seven days. monthly: most liked last month, one work per author.
function ranked(env, sort, viewer, kind) {
  if (sort === 'hot') {
    const week = new Date(Date.now() - 7 * 86400000).toISOString();
    return env.DB.prepare(`SELECT * FROM (SELECT ${COLUMNS},
        (SELECT COUNT(*) FROM community_likes l WHERE l.post_id=p.id AND l.created_at>=?)
        + 2 * (SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id AND c.created_at>=?) score ${LIVE})
      WHERE score>0 ORDER BY score DESC, created_at DESC, id LIMIT ${PAGE}`).bind(viewer, week, week, kind);
  }
  return env.DB.prepare(`SELECT * FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY author_id ORDER BY score DESC, created_at, id) place
      FROM (SELECT ${COLUMNS}, (SELECT COUNT(*) FROM community_likes l WHERE l.post_id=p.id AND l.created_at>=? AND l.created_at<?) score ${LIVE}) WHERE score>0)
    WHERE place=1 ORDER BY score DESC, created_at, id LIMIT 6`).bind(viewer, ...lastMonth(), kind);
}

export async function onRequestGet({ request, env }) {
  const closed = { configured: false, posts: [], next_cursor: null };
  if (!env.DB) return json(closed);
  const query = new URL(request.url).searchParams;
  const kind = query.get('kind');
  const sort = query.get('sort');
  if (!['gallery', 'forum'].includes(kind)) return json({ error: 'invalid_kind' }, 400);
  if (sort && !['hot', 'monthly'].includes(sort)) return json({ error: 'invalid_sort' }, 400);
  const user = await userOrError(request, env);
  const viewer = user ? String(user.id) : '';
  try {
    const rows = (await (sort ? ranked(env, sort, viewer, kind) : latest(env, query, viewer, kind)).all()).results || [];
    const visible = rows.slice(0, PAGE);
    const media = await mediaOf(env, visible.map(row => row.id));
    const last = visible.at(-1);
    return json({
      configured: true, posts: visible.map(row => publicPost(row, media[row.id])),
      next_cursor: rows.length > PAGE ? `${last.created_at}|${last.id}` : null
    });
  } catch (error) {
    // Bound, but the migrations have not run: the page is not open yet, which is not a failure.
    if (/no such (table|column)/i.test(String(error?.message))) return json(closed);
    return json({ error: 'storage_failed' }, 503);
  }
}

function latest(env, query, viewer, kind) {
  const clauses = [];
  const values = [viewer, kind];
  const cursor = query.get('cursor');
  if (cursor) {
    const split = cursor.lastIndexOf('|');
    if (split > 0 && split < cursor.length - 1) {
      const createdAt = cursor.slice(0, split);
      clauses.push('(p.created_at < ? OR (p.created_at = ? AND p.id < ?))');
      values.push(createdAt, createdAt, cursor.slice(split + 1));
    } else { clauses.push('p.created_at < ?'); values.push(cursor); }
  }
  const id = query.get('id');
  if (id) { clauses.push('p.id = ?'); values.push(id); }
  const topic = kind === 'forum' && forumTopic(query.get('category'));
  if (topic) {
    const names = forumTopicNames(topic);
    clauses.push(`p.category IN (${names.map(() => '?').join(',')})`);
    values.push(...names);
  }
  const search = (query.get('q') || '').trim().slice(0, 80);
  if (search) {
    const pattern = `%${search.replace(/[!%_]/g, '!$&')}%`;
    clauses.push("(p.title LIKE ? ESCAPE '!' OR p.body LIKE ? ESCAPE '!')");
    values.push(pattern, pattern);
  }
  return env.DB.prepare(`SELECT ${COLUMNS} ${[LIVE, ...clauses].join(' AND ')} ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE + 1}`).bind(...values);
}

// Thumbnails come from the uploader's browser: [thumb-<n>, width-<n>, height-<n>] for the n-th file. They are
// optional, so an unusable one is left out and the original is shown instead.
const THUMB_TYPES = ['image/webp', 'image/jpeg'];
async function thumbOf(form, index) {
  const file = form.get(`thumb-${index}`);
  const side = name => { const value = Number(form.get(`${name}-${index}`)); return Number.isInteger(value) && value > 0 && value <= 20000 ? value : null; };
  const usable = file instanceof File && file.size > 0 && file.size <= 1024 * 1024 && THUMB_TYPES.includes(file.type) && await hasValidSignature(file);
  return { file: usable ? file : null, width: side('width'), height: side('height') };
}

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.GALLERY_MEDIA) return json({ error: 'storage_not_configured' }, 503);
  const { user, error: refused } = await writer(request, env);
  if (refused) return refused;
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_TOTAL_BYTES + 10 * 1024 * 1024) return json({ error: 'files_too_large', max_bytes: MAX_TOTAL_BYTES }, 413);
  let form;
  try { form = await request.formData(); } catch { return json({ error: 'invalid_form' }, 400); }
  if (!await verifyTurnstile(request, env, form.get('cf-turnstile-response'))) return json({ error: 'human_verification_required' }, 403);
  const kind = String(form.get('kind') || '');
  if (['forum', 'gallery'].includes(kind) && !isOfficialUser(user, env) && !await featureEnabled(env, kind)) {
    return json({ error: 'feature_paused' }, 503);
  }
  if (!['gallery', 'forum'].includes(kind)) return json({ error: 'invalid_kind' }, 400);
  const title = String(form.get('title') || '').trim();
  const body = String(form.get('body') || '').trim();
  const category = kind === 'forum' ? String(form.get('category') || 'general').trim() : 'gallery';
  const official = isOfficialUser(user, env);
  if (category === 'official' && (!official || kind !== 'forum')) return json({ error: 'official_only' }, 403);
  if (!title || title.length > 100 || body.length > 5000 || (kind === 'forum' && !forumTopic(category))) return json({ error: 'invalid_post' }, 400);
  const attachments = form.getAll('media').filter(value => value instanceof File);
  if (attachments.length > MAX_MEDIA_FILES) return json({ error: 'too_many_files', max_files: MAX_MEDIA_FILES }, 413);
  if (attachments.some(file => file.size === 0 && file.name)) return json({ error: 'empty_media' }, 400);
  const files = attachments.filter(file => file.size > 0);
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > MAX_TOTAL_BYTES) return json({ error: 'files_too_large', max_bytes: MAX_TOTAL_BYTES }, 413);
  if (files.some(file => !MEDIA_TYPES.has(file.type))) return json({ error: 'unsupported_media_type' }, 415);
  if (!(await Promise.all(files.map(hasValidSignature))).every(Boolean)) return json({ error: 'invalid_media_content' }, 415);
  if (kind === 'gallery' && !files.length) return json({ error: 'media_required' }, 400);
  const recent = await env.DB.prepare("SELECT created_at FROM community_posts WHERE author_id=? AND created_at > ? ORDER BY created_at DESC LIMIT 1").bind(String(user.id), new Date(Date.now() - 30000).toISOString()).first();
  if (recent) return json({ error: 'post_rate_limited' }, 429);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const postStatus = official && category === 'official' ? 'published' : 'pending';
  const stored = [];
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const mediaId = crypto.randomUUID();
      const key = `community/${id}/${mediaId}.${MEDIA_TYPES.get(file.type)}`;
      await env.GALLERY_MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type }, customMetadata: { postId: id } });
      const item = { id: mediaId, object_key: key, mime_type: file.type, byte_size: file.size, thumb_key: null, width: null, height: null };
      stored.push(item);
      const thumb = await thumbOf(form, i);
      Object.assign(item, { width: thumb.width, height: thumb.height });
      if (thumb.file) {
        item.thumb_key = `community/${id}/${mediaId}-thumb.${MEDIA_TYPES.get(thumb.file.type)}`;
        await env.GALLERY_MEDIA.put(item.thumb_key, thumb.file.stream(), { httpMetadata: { contentType: thumb.file.type }, customMetadata: { postId: id } });
      }
    }
    const author = authorFields(user);
    const statements = [env.DB.prepare(`INSERT INTO community_posts (id,kind,category,title,body,author_id,author_username,author_name,author_avatar_url,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, kind, category, title, body, ...author, postStatus, now, now)];
    stored.forEach((item, position) => {
      statements.push(env.DB.prepare('INSERT INTO community_media (id,post_id,object_key,mime_type,byte_size,position,created_at,thumb_key,width,height) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .bind(item.id, id, item.object_key, item.mime_type, item.byte_size, position, now, item.thumb_key, item.width, item.height));
    });
    await env.DB.batch(statements);
  } catch (error) {
    await Promise.all(stored.flatMap(item => [item.object_key, item.thumb_key]).filter(Boolean).map(key => env.GALLERY_MEDIA.delete(key).catch(() => {})));
    return json({ error: 'storage_failed' }, 500);
  }
  return json({ ok: true, status: postStatus, post: publicPost({ id, kind, category, title, body, author_id: String(user.id), author_username: user.username, author_name: user.global_name, author_avatar_url: user.avatar_url, created_at: now }, stored.map(publicMedia)) }, 201);
}
