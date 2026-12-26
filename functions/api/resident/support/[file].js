import { isOfficialUser, json, streamObject, userOrError } from '../../../_lib/community.js';

// A ticket's file: only for the member who opened the ticket, and officials.
export async function onRequestGet({ params, request, env }) {
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  if (!env.DB || !env.GALLERY_MEDIA) return json({ error: 'storage_not_configured' }, 503);
  const row = await env.DB.prepare(`SELECT f.object_key,f.mime_type,f.byte_size,t.member_id FROM ticket_files f
    JOIN ticket_messages m ON m.id=f.message_id JOIN tickets t ON t.id=m.ticket_id WHERE f.id=? AND f.object_key IS NOT NULL`).bind(params.file).first();
  if (!row || (row.member_id !== String(user.id) && !isOfficialUser(user, env))) return json({ error: 'media_not_found' }, 404);
  return streamObject(request, env, row, 'private, no-store');
}
