import { json, userOrError, isOfficialUser, mediaHeaders, streamObject } from '../../../_lib/community.js';

export async function onRequestGet({ params, request, env }) {
  if (!env.DB || !env.GALLERY_MEDIA) return json({ error: 'storage_not_configured' }, 503);
  const row = await env.DB.prepare("SELECT m.object_key,m.mime_type,m.byte_size,m.thumb_key,p.status,p.author_id FROM community_media m JOIN community_posts p ON p.id=m.post_id WHERE m.id=?").bind(params.id).first();
  if (!row) return json({ error: 'media_not_found' }, 404);
  if (row.status !== 'published') {
    const user = await userOrError(request, env);
    if (!isOfficialUser(user, env) && String(user?.id) !== row.author_id) return json({ error: 'media_not_found' }, 404);
  }
  const cache = row.status === 'published' ? 'public, max-age=3600' : 'private, no-store';
  if (row.thumb_key && new URL(request.url).searchParams.has('thumb')) {
    const thumb = await env.GALLERY_MEDIA.get(row.thumb_key);
    if (!thumb) return json({ error: 'media_not_found' }, 404);
    return new Response(thumb.body, { headers: mediaHeaders(row.thumb_key.endsWith('.webp') ? 'image/webp' : 'image/jpeg', cache) });
  }
  return streamObject(request, env, row, cache);
}
