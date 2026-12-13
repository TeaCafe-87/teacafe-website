import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet as adminList, onRequestPost as adminSave } from '../functions/api/admin/content.js';
import { onRequestGet as publicNews } from '../functions/api/news.js';
import { onRequestGet as newsRoute } from '../functions/news/[id].js';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../migrations/0010_news.sql', import.meta.url), 'utf8'));
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    const bind = values => ({
      first: async () => statement.get(...values) || null,
      all: async () => ({ results: statement.all(...values) }),
      run: async () => ({ meta: { changes: statement.run(...values).changes } })
    });
    return { ...bind([]), bind: (...values) => bind(values) };
  }
};
const env = { DB, SESSION_SECRET: 'test-session-secret' };
const origin = 'https://teacafe.xyz';
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
async function cookie(id) {
  const payload = b64url(enc.encode(JSON.stringify({ id, username: `user-${id}`, exp: Math.floor(Date.now() / 1000) + 3600 })));
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `teacafe_session=${payload}.${b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload))))}`;
}
const admin = await cookie('891516136464723998');
const player = await cookie('123456789012345678');
const save = (item, session = admin) => adminSave({ request: new Request(origin + '/api/admin/content', {
  method: 'POST', headers: { Cookie: session, Origin: origin }, body: JSON.stringify({ type: 'news', item })
}), env });
const list = async () => (await (await publicNews({ request: new Request(origin + '/api/news'), env })).json()).items;
const one = id => publicNews({ request: new Request(origin + '/api/news?id=' + encodeURIComponent(id)), env });
const past = '2026-01-01T00:00:00.000Z';
const future = new Date(Date.now() + 86400000).toISOString();

// Without the table the page shows its empty state instead of a 500.
const bare = await publicNews({ request: new Request(origin + '/api/news'), env: { DB: { prepare() { throw new Error('no such table'); } } } });
assert.equal(bare.status, 200);
assert.equal((await bare.json()).configured, false);

// Only officials write; the category must be one of the six.
assert.equal((await save({ category: 'event', title: 'x', body: 'y', status: 'published' }, player)).status, 403);
assert.equal((await save({ category: 'party', title: 'x', body: 'y', status: 'published' })).status, 400);
assert.equal((await save({ title: 'x', body: 'y', status: 'published' })).status, 400);

const first = await (await save({ category: 'event', title: '週末活動', body: '第一段\n\n第二段', status: 'published', published_at: past })).json();
assert.ok(first.ok && first.id);
await save({ category: 'devlog', title: '草稿', body: '還沒好', status: 'draft', published_at: past });
await save({ category: 'devlog', title: '隱藏', body: '下架了', status: 'hidden', published_at: past });
const scheduled = await (await save({ category: 'update', title: '明天的更新', body: '排程', status: 'published', published_at: future })).json();

// Public: only published, already-live items; drafts, hidden and scheduled ones stay out.
assert.deepEqual((await list()).map(item => item.title), ['週末活動']);
assert.equal((await one(scheduled.id)).status, 404);
const single = await (await one(first.id)).json();
assert.equal(single.item.category, 'event');
assert.equal(single.item.body, '第一段\n\n第二段');
assert.equal((await one('missing')).status, 404);

// Editing keeps the id and updates in place.
await save({ id: first.id, category: 'important', title: '週末活動（改）', body: '更新', status: 'published', published_at: past });
assert.equal((await list())[0].title, '週末活動（改）');
assert.equal((await list())[0].category, 'important');

// Admin list shows everything plus whether Discord sync is possible.
const adminData = await (await adminList({ request: new Request(origin + '/api/admin/content?type=news', { headers: { Cookie: admin } }), env })).json();
assert.equal(adminData.items.length, 4);
assert.equal(adminData.discord_ready, false);

// Discord sync: only when asked, only for live published items, and mentions never ping.
const sent = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return new Response(null, { status: 204 }); };
try {
  assert.equal((await (await save({ category: 'event', title: '不同步', body: 'b', status: 'published', published_at: past })).json()).discord, undefined);
  assert.equal((await (await save({ category: 'event', title: '沒設定', body: 'b', status: 'published', published_at: past, sync_discord: true })).json()).discord, 'not_configured');
  env.DISCORD_NEWS_WEBHOOK = 'https://discord.com/api/webhooks/1/test';
  assert.equal((await (await save({ category: 'event', title: '草稿不發', body: 'b', status: 'draft', published_at: past, sync_discord: true })).json()).discord, undefined);
  assert.equal((await (await save({ category: 'update', title: '排程不發', body: 'b', status: 'published', published_at: future, sync_discord: true })).json()).discord, 'scheduled');
  assert.equal(sent.length, 0);
  const synced = await (await save({ category: 'maintenance', title: '今晚維護', body: '@everyone ' + '長'.repeat(300), status: 'published', published_at: past, sync_discord: true })).json();
  assert.equal(synced.discord, 'sent');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, env.DISCORD_NEWS_WEBHOOK);
  assert.deepEqual(sent[0].body.allowed_mentions, { parse: [] });
  const embed = sent[0].body.embeds[0];
  assert.equal(embed.title, '【維護通知】今晚維護');
  assert.equal(embed.url, `${origin}/news/${synced.id}`);
  assert.ok(embed.description.length <= 201);
  assert.ok(db.prepare('SELECT discord_synced_at FROM news_items WHERE id=?').get(synced.id).discord_synced_at);

  globalThis.fetch = async () => new Response('bad', { status: 400 });
  const failed = await (await save({ category: 'event', title: '發送失敗', body: 'b', status: 'published', published_at: past, sync_discord: true })).json();
  assert.equal(failed.discord, 'failed');
  assert.equal(db.prepare('SELECT discord_synced_at FROM news_items WHERE id=?').get(failed.id).discord_synced_at, null, 'a failed sync is not marked as synced');
  assert.ok((await list()).some(item => item.title === '發送失敗'), 'the announcement is saved even when Discord fails');
} finally {
  globalThis.fetch = realFetch;
}

// /news/<id> serves the news page itself.
let asked;
await newsRoute({ request: new Request(origin + '/news/abc'), env: { ASSETS: { fetch: url => { asked = String(url); return new Response('page'); } } } });
assert.equal(asked, origin + '/news');

// The page: its own script, no Discord-only fallback data, no HTML injection from announcement text.
const page = readFileSync(new URL('../dist/news.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../dist/assets/js/news.js', import.meta.url), 'utf8');
assert.ok(page.includes('data-news') && page.includes('/assets/js/news.js'));
assert.ok(!script.includes('innerHTML'), 'announcement text is rendered as text only');

console.log('news: PASS');
