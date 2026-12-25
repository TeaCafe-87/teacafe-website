import { json, userOrError, sameOrigin, isOfficialUser, publicPost, mediaOf, decidePost } from '../../_lib/community.js';

async function officialOrError(request, env) {
  const user = await userOrError(request, env);
  return isOfficialUser(user, env) ? user : null;
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'storage_not_configured' }, 503);
  const official = await officialOrError(request, env);
  if (!official) return json({ error: 'official_only' }, 403);
  const view = new URL(request.url).searchParams.get('view');
  const rows = view === 'decided'
    ? (await env.DB.prepare("SELECT * FROM community_posts WHERE status IN ('published','hidden') AND author_id <> 'teacafe-system' ORDER BY updated_at DESC LIMIT 50").all()).results || []
    : (await env.DB.prepare("SELECT * FROM community_posts WHERE status='pending' ORDER BY created_at ASC LIMIT 100").all()).results || [];
  const media = await mediaOf(env, rows.map(row => row.id));
  return json({ posts: rows.map(row => ({ ...publicPost(row, media[row.id]), status: row.status, reject_reason: row.reject_reason })), has_more: rows.length === 100 });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'storage_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  const official = await officialOrError(request, env);
  if (!official) return json({ error: 'official_only' }, 403);
  let input;
  try { input = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const id = String(input?.postId || '');
  const decision = input?.decision;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !['approve', 'reject'].includes(decision)) return json({ error: 'invalid_decision' }, 400);
  const reason = String(input?.reason || '').trim();
  if (decision === 'reject' && (!reason || reason.length > 200)) return json({ error: 'reason_required' }, 400);
  const status = decision === 'approve' ? 'published' : 'hidden';
  // revise=true lets an official change their mind about an already-decided post.
  const guard = input?.revise === true ? "status IN ('pending','published','hidden')" : "status='pending'";
  if (!await decidePost(env, id, status, reason, `${guard} AND author_id <> 'teacafe-system'`)) return json({ error: 'post_not_pending' }, 409);
  return json({ ok: true, status });
}
