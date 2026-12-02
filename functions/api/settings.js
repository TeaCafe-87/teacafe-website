import { json, sameOrigin, userOrError } from '../_lib/community.js';

// The settings a visitor may save, and their allowed values (dist/assets/js/site-settings.js).
export const SETTINGS = {
  theme: (v) => ['auto', 'day', 'night'].includes(v),
  musicOn: (v) => v === 'true' || v === 'false',
  musicVol: (v) => /^\d{1,3}$/.test(v) && Number(v) <= 100,
  textSize: (v) => ['normal', '125', '150', '200'].includes(v),
  fontStyle: (v) => v === 'normal' || v === 'pixel',
  intro: (v) => v === 'true' || v === 'false',
};

export function cleanSettings(input) {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [key, ok] of Object.entries(SETTINGS)) {
    if (typeof input[key] === 'string' && ok(input[key])) out[key] = input[key];
  }
  return out;
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'storage_not_configured' }, 503);
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'login_required' }, 401);
  try {
    const row = await env.DB.prepare('SELECT settings FROM user_settings WHERE user_id = ?').bind(String(user.id)).first();
    return json({ settings: row ? cleanSettings(JSON.parse(row.settings)) : null });
  } catch {
    return json({ error: 'storage_not_configured' }, 503);   // table not migrated yet
  }
}

export async function onRequestPut({ request, env }) {
  if (!env.DB) return json({ error: 'storage_not_configured' }, 503);
  if (!sameOrigin(request)) return json({ error: 'invalid_origin' }, 403);
  const user = await userOrError(request, env);
  if (!user) return json({ error: 'login_required' }, 401);
  let input;
  try { input = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const settings = cleanSettings(input?.settings);
  try {
    await env.DB.prepare(`INSERT INTO user_settings (user_id, settings, updated_at) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings, updated_at=excluded.updated_at`)
      .bind(String(user.id), JSON.stringify(settings), new Date().toISOString()).run();
  } catch {
    return json({ error: 'storage_not_configured' }, 503);
  }
  return json({ ok: true, settings });
}
