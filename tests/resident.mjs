// Resident centre: only the owner reads and changes their posts and notices; decisions and comments leave a notice.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as posts from '../functions/api/resident/posts.js';
import * as notices from '../functions/api/resident/notifications.js';
import { onRequestGet as profile, onRequestPost as saveProfile } from '../functions/api/resident/profile.js';
import { onRequestPost as moderate } from '../functions/api/community/moderation.js';
import { onRequestPost as comment } from '../functions/api/community/comments.js';
import { onRequestGet as media } from '../functions/api/community/media/[id].js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestGet as page } from '../functions/resident/[page].js';
import { onRequestGet as home } from '../functions/resident/index.js';

const db = new DatabaseSync(':memory:');
const migrate = file => db.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'));
['0001_community', '0002_content', '0004_admin', '0008_community_reactions', '0009_featured_and_flags', '0010_news', '0011_forum_gallery'].forEach(migrate);
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    const bind = values => ({
      first: async () => statement.get(...values) || null,
      all: async () => ({ results: statement.all(...values) }),
      run: async () => ({ meta: { changes: statement.run(...values).changes } })
    });
    return { ...bind([]), bind: (...values) => bind(values) };
  },
  batch: async statements => { const results = []; for (const statement of statements) results.push(await statement.run()); return results; }
};
const objects = new Set(['a', 'a-thumb', 'b']);
const env = { DB, SESSION_SECRET: 'test', GALLERY_MEDIA: { get: async () => ({ body: 'x' }), delete: async keys => keys.forEach(key => objects.delete(key)) } };
const origin = 'https://teacafe.xyz';
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
async function cookie(id) {
  const payload = b64url(enc.encode(JSON.stringify({ id, username: id, exp: Math.floor(Date.now() / 1000) + 3600 })));
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `teacafe_session=${payload}.${b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload))))}`;
}
const call = async (handler, id, { method = 'GET', body, query = '', from = origin, more = env } = {}) => {
  const headers = { ...(method === 'GET' ? {} : { Origin: from }), ...(id ? { Cookie: await cookie(id) } : {}) };
  const response = await handler({ request: new Request(`${origin}/api?${query}`, { method, headers, body: body && JSON.stringify(body) }), env: more });
  return { status: response.status, ...(await response.json()) };
};
const post = (handler, id, body, extra) => call(handler, id, { method: 'POST', body, ...extra });
const admin = '891516136464723998';
const [P1, P2, P3] = ['1', '2', '3'].map(n => `${n.repeat(8)}-0000-4000-8000-000000000000`);
const add = (id, author, status = 'pending', at = '2026-12-01') => db.prepare("INSERT INTO community_posts (id,kind,category,title,author_id,author_username,status,created_at,updated_at) VALUES (?,'gallery','gallery',?,?,?,?,?,'2026')").run(id, `題 ${id[0]}`, author, author, status, at);
add(P1, 'ann'); add(P2, 'bob');
const file = db.prepare("INSERT INTO community_media (id,post_id,object_key,mime_type,byte_size,position,created_at,thumb_key) VALUES (?,?,?,'image/png',1,0,'2026',?)");
file.run('m1', P1, 'a', 'a-thumb'); file.run('m2', P2, 'b', null);

// Before 0012: signing in and moderating work, notices are "not open yet".
assert.equal((await call(me, 'ann')).unread, 0);
assert.equal((await call(notices.onRequestGet, 'ann')).configured, false);
const quiet = console.error; console.error = () => {};
assert.equal((await post(moderate, admin, { postId: P2, decision: 'approve' })).status, 'published');
console.error = quiet;
migrate('0012_resident');

// Signed out, nothing is readable or writable.
for (const handler of [posts.onRequestGet, notices.onRequestGet, profile]) assert.equal((await call(handler)).status, 401);
for (const [handler, method] of [[posts.onRequestPost, 'POST'], [posts.onRequestDelete, 'DELETE'], [notices.onRequestPost, 'POST']]) {
  assert.equal((await call(handler, '', { method, body: { id: P1, title: 'x', all: true } })).status, 401);
  assert.equal((await call(handler, 'ann', { method, body: { id: P1, title: 'x', all: true }, from: 'https://evil.example' })).error, 'invalid_origin');
}

// A rejection reaches the author with its reason; the author still sees the picture, others do not.
await post(moderate, admin, { postId: P1, decision: 'reject', reason: '照片模糊' });
const mine = async (id, query) => (await call(posts.onRequestGet, id, { query })).posts;
assert.deepEqual((await mine('ann')).map(item => [item.id, item.status, item.reject_reason, item.media.length]), [[P1, 'rejected', '照片模糊', 1]]);
assert.deepEqual([(await mine('ann', 'status=rejected')).length, (await mine('ann', 'status=pending')).length, (await mine('bob', 'status=published')).length], [1, 0, 1]);
assert.equal((await call(posts.onRequestGet, 'ann', { query: 'status=any' })).error, 'invalid_status');
const picture = async id => (await media({ params: { id: 'm1' }, request: new Request(origin, { headers: { Cookie: await cookie(id) } }), env })).status;
assert.deepEqual([await picture('ann'), await picture('bob')], [200, 404]);
const list = async id => (await call(notices.onRequestGet, id)).notifications;
let [notice] = await list('ann');
assert.deepEqual([notice.type, notice.title, notice.detail, notice.href], ['rejected', '題 1', '照片模糊', `/resident/content?status=rejected#${P1}`]);
assert.equal((await call(me, 'ann')).unread, 1);
assert.equal((await call(me, 'bob')).unread, 0);

// Only the author sends it back, only once, and with words.
const resend = (id, more) => post(posts.onRequestPost, id, { id: P1, title: '湖邊', body: '改好了', ...more });
assert.equal((await resend('bob')).error, 'post_not_found');
assert.equal((await resend('ann', { title: ' ' })).error, 'invalid_post');
db.exec("INSERT INTO site_features VALUES ('gallery',0,NULL,'2026','admin')");
assert.equal((await resend('ann')).error, 'feature_paused');
db.exec('DELETE FROM site_features');
assert.equal((await resend('ann')).status, 'pending');
assert.equal((await resend('ann')).error, 'post_not_rejected');
assert.deepEqual({ ...db.prepare('SELECT title,status,reject_reason FROM community_posts WHERE id=?').get(P1) }, { title: '湖邊', status: 'pending', reject_reason: null });
// A post hidden by reports cannot be freed by its author.
db.prepare("UPDATE community_posts SET status='hidden',held_at='2026' WHERE id=?").run(P1);
assert.equal((await mine('ann'))[0].status, 'pending');
assert.equal((await resend('ann')).error, 'post_not_rejected');

// Reading: one, someone else's, all. Comments on the same post share one unread notice; one's own comment leaves none.
await post(notices.onRequestPost, 'bob', { id: notice.id });
assert.equal((await call(me, 'ann')).unread, 1, 'nobody else can mark it');
assert.equal((await post(notices.onRequestPost, 'ann', { id: notice.id })).unread, 0);
assert.equal((await post(notices.onRequestPost, 'ann', {})).error, 'invalid_request');
for (const [who, body] of [['ann', '好看'], ['cat', '讚'], ['bob', '謝謝']]) assert.equal((await post(comment, who, { postId: P2, body })).status, 201);
assert.deepEqual((await list('bob')).map(item => [item.type, item.count, item.href]), [['comment', 2, `/gallery/${P2}`]]);
assert.equal((await post(notices.onRequestPost, 'bob', { all: true })).unread, 0);
await post(moderate, admin, { postId: P2, decision: 'approve', revise: true });
assert.equal((await list('bob')).length, 1, 'approving what is already public says nothing');

// Ninety days.
db.prepare("INSERT INTO notifications (id,member_id,type,title,href,created_at) VALUES ('old','bob','approved','x','/x','2026-01-01T00:00:00.000Z')").run();
assert.equal((await call(me, 'bob')).unread, 0);
assert.equal((await list('bob')).length, 1);
assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE id='old'").get().n, 0);

// Deleting takes the files, comments and notices along, and nobody else's.
const remove = (id, target, more = env) => call(posts.onRequestDelete, id, { method: 'DELETE', body: { id: target }, more });
assert.equal((await remove('ann', P2)).error, 'post_not_found');
assert.equal((await remove('bob', P2, { ...env, GALLERY_MEDIA: { delete: async () => { throw new Error('R2'); } } })).error, 'storage_failed');
assert.equal((await mine('bob')).length, 1, 'still there to try again');
assert.equal((await remove('bob', P2)).status, 200);
assert.deepEqual([...objects], ['a', 'a-thumb']);
for (const table of ['community_media', 'community_comments']) assert.equal(db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE post_id=?`).get(P2).n, 0);
assert.equal((await list('bob')).length, 0);

// Pages of twenty, without gaps when several posts share a time.
for (let i = 0; i < 21; i++) add(`${String(i).padStart(2, '0')}${P3.slice(2)}`, 'dan', 'published', '2026-12-02');
const first = await call(posts.onRequestGet, 'dan');
const second = await call(posts.onRequestGet, 'dan', { query: new URLSearchParams({ cursor: first.next_cursor }) });
assert.deepEqual([first.posts.length, second.posts.length, second.next_cursor], [20, 1, null]);
assert.equal(new Set([...first.posts, ...second.posts].map(item => item.id)).size, 21);

// The profile says only what the site knows.
db.prepare("INSERT INTO site_members (discord_id,username,first_login_at,last_login_at,guild_joined_at) VALUES ('ann','ann','2026-12-01','2026-12-01','2026-11-01')").run();
assert.deepEqual(await call(profile, 'ann'), { status: 200, configured: true, first_login_at: '2026-12-01', is_member: null, joined_at: null, minecraft: null, claimed_name: null });
assert.deepEqual(await call(profile, 'bob', { more: { ...env, DISCORD_GUILD_ID: '1' } }), { status: 200, configured: true, first_login_at: null, is_member: false, joined_at: null, minecraft: null, claimed_name: null });
assert.equal((await call(profile, 'ann', { more: { ...env, DISCORD_GUILD_ID: '1' } })).joined_at, '2026-11-01');

// A typed Minecraft name: kept apart from verified links, never unique, only the member's own.
const claim = (id, minecraft_name, extra) => post(saveProfile, id, { minecraft_name }, extra);
const claimed = async id => (await call(profile, id)).claimed_name;
assert.equal((await claim('ann', 'Tea_Cat')).error, 'migration_required');
migrate('0015_minecraft_id');
assert.equal(await claimed('ann'), '');
assert.equal((await claim('', 'Tea_Cat')).status, 401);
assert.equal((await claim('ann', 'Tea_Cat', { from: 'https://evil.example' })).error, 'invalid_origin');
for (const bad of ['ab', 'a'.repeat(17), 'Tea Cat', '茶咖貓', '<b>tea', null, 123, ['Tea_Cat']]) assert.equal((await claim('ann', bad)).error, 'invalid_minecraft_name');
assert.equal((await claim('ann', ' Tea_Cat ')).claimed_name, 'Tea_Cat');
assert.equal((await claim('bob', 'Tea_Cat')).status, 200, 'nobody can hold a name by typing it first');
assert.equal((await claim('ann', 'Tea_Dog')).status, 200);
assert.deepEqual([await claimed('ann'), await claimed('bob')], ['Tea_Dog', 'Tea_Cat']);
assert.equal(db.prepare('SELECT COUNT(*) n FROM player_links').get().n, 0, 'a typed name is never a verified link');
assert.equal((await claim('ann', '')).status, 200);
assert.deepEqual([await claimed('ann'), await claimed('bob')], ['', 'Tea_Cat']);
db.exec("INSERT INTO player_links VALUES ('bob','uuid-1','Tea','2026','2026')");
assert.equal((await claim('bob', 'Other')).error, 'already_linked');
assert.deepEqual([(await call(profile, 'bob')).minecraft.name, await claimed('bob')], ['Tea', null]);

// One page behind every address, kept from search engines, that never writes markup from what players typed.
let asked;
await page({ request: new Request(origin + '/resident/content?status=pending'), env: { ASSETS: { fetch: url => { asked = String(url); } } } });
assert.equal(asked, origin + '/resident');
assert.equal((await home({ request: new Request(origin + '/resident') })).headers.get('Location'), origin + '/resident/profile');
const read = path => readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8');
assert.match(read('resident.html'), /<meta content="noindex" name="robots"\/>/);
assert.ok(!read('sitemap.xml').includes('/resident'));
assert.ok(!read('assets/js/resident.js').includes('innerHTML'));
console.log('resident: PASS');
