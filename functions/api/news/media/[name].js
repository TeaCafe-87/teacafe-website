import { json } from '../../../_lib/community.js';
import { NEWS_IMAGE_NAME } from '../../news.js';

export async function onRequestGet({ params, env }) {
  if (!env.GALLERY_MEDIA) return json({ error: 'storage_not_configured' }, 503);
  const object = NEWS_IMAGE_NAME.test(params.name) ? await env.GALLERY_MEDIA.get(`news/${params.name}`) : null;
  if (!object) return json({ error: 'media_not_found' }, 404);
  return new Response(object.body, { headers: {
    'Content-Type': object.httpMetadata.contentType,
    'Content-Length': String(object.size),
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'public, max-age=31536000, immutable' // a name is never reused
  } });
}
