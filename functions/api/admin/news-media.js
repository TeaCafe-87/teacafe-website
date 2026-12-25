import { MEDIA_TYPES, hasValidSignature, isOfficialUser, json, sameOrigin, userOrError } from '../../_lib/community.js';

const MAX_BYTES = 5 * 1024 * 1024;

// Stores one announcement image and returns the name that goes in the body (see NEWS_IMAGE_NAME).
// shortcut: an image removed from a draft stays in R2; add a sweep if unused files ever add up.
export async function onRequestPost({ request, env }) {
  if (!env.GALLERY_MEDIA) return json({ error: 'storage_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  if (!isOfficialUser(await userOrError(request, env), env)) return json({ error: 'official_only' }, 403);
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BYTES + 64 * 1024) return json({ error: 'file_too_large' }, 413);
  let form;
  try { form = await request.formData(); } catch { return json({ error: 'invalid_form' }, 400); }
  const file = form.get('image');
  const [width, height] = [Number(form.get('width')), Number(form.get('height'))];
  if (!(file instanceof File) || !file.size || ![width, height].every(n => Number.isInteger(n) && n > 0 && n < 100000)) return json({ error: 'invalid_image' }, 400);
  if (file.size > MAX_BYTES) return json({ error: 'file_too_large' }, 413);
  if (!file.type.startsWith('image/') || !MEDIA_TYPES.has(file.type) || !await hasValidSignature(file)) return json({ error: 'unsupported_media_type' }, 415);
  const name = `${crypto.randomUUID()}-${width}x${height}.${MEDIA_TYPES.get(file.type)}`;
  try {
    await env.GALLERY_MEDIA.put(`news/${name}`, file.stream(), { httpMetadata: { contentType: file.type } });
  } catch { return json({ error: 'storage_failed' }, 503); }
  return json({ ok: true, name }, 201);
}
