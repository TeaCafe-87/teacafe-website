// Forum and gallery: migration 0011, who may write, comment limits, reports, thumbnails, topics and rankings.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet as feed, onRequestPost as createPost, lastMonth } from '../functions/api/community/posts.js';
import { onRequestPost as comment } from '../functions/api/community/comments.js';
import { onRequestPost as like } from '../functions/api/community/likes.js';
import { onRequestGet as reportList, onRequestPost as report } from '../functions/api/community/reports.js';
import { onRequestPost as moderate } from '../functions/api/community/moderation.js';
import { onRequestGet as media } from '../functions/api/community/media/[id].js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestGet as login } from '../functions/api/auth/login.js';
import { onRequestGet as callback } from '../functions/api/auth/callback.js';
import { onRequestGet as postRoute } from '../functions/forum/[id].js';

const db = new DatabaseSync(':memory:');
const migrate = file => db.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'));
['0001_community', '0002_content', '0004_admin', '0008_community_reactions', '0009_featured_and_flags'].forEach(migrate);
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
const objects = new Map();
const env = { DB, SESSION_SECRET: 'test', GALLERY_MEDIA: {
  put: async (key, stream) => { objects.set(key, await new Response(stream).arrayBuffer()); },
  get: async key => objects.has(key) ? { body: objects.get(key) } : null,
  delete: async key => objects.delete(key)
} };
const origin = 'https://teacafe.xyz';
const list = async (query, more = env) => (await feed({ request: new Request(`${origin}/api/community/posts?${query}`), env: more })).json();

// Before 0011 the page is "not open yet"; the migration keeps every row and lifts the list of feature names.
db.exec("INSERT INTO site_features VALUES ('forum',0,'整理中','2026','admin')");
db.exec("INSERT INTO community_posts (id,kind,category,title,author_id,author_username,created_at,updated_at) VALUES ('old','forum','homes','舊貼文','a','a','2026-01-01T00:00:00.000Z','2026')");
assert.equal((await list('kind=forum')).configured, false);
migrate('0011_forum_gallery');
migrate('0012_resident');
assert.deepEqual({ ...db.prepare('SELECT * FROM site_features').get() }, { feature: 'forum', enabled: 0, note: '整理中', updated_at: '2026', updated_by: 'admin' });
db.exec("INSERT INTO site_features VALUES ('support',0,NULL,'2026','admin'); DELETE FROM site_features");
assert.equal((await list('kind=forum')).posts.length, 1);
assert.equal((await feed({ request: new Request(origin + '/api/community/posts?kind=forum'), env: { DB: { prepare() { throw new Error('D1 is down'); } } } })).status, 503);

const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
async function cookie(id) {
  const payload = b64url(enc.encode(JSON.stringify({ id, username: id, exp: Math.floor(Date.now() / 1000) + 3600 })));
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `teacafe_session=${payload}.${b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload))))}`;
}
const ago = days => new Date(Date.now() - days * 86400000).toISOString();
const member = (id, firstLogin, joined = null) => db.prepare('INSERT INTO site_members (discord_id,username,first_login_at,last_login_at,guild_joined_at) VALUES (?,?,?,?,?)').run(id, id, firstLogin, firstLogin, joined);
const send = async (handler, id, body, more = env) => {
  const response = await handler({ request: new Request(origin + '/api', { method: 'POST', headers: { Origin: origin, ...(id ? { Cookie: await cookie(id) } : {}) }, body: body instanceof FormData ? body : JSON.stringify(body) }), env: more });
  return { status: response.status, ...(await response.json()) };
};
const admin = '891516136464723998';
for (const id of ['r1', 'r2', 'r3', 'r4']) member(id, ago(10), ago(10));
member('new1', ago(1), ago(1)); member('new2', ago(1), ago(1)); member('outsider', ago(10));

// Old topic names and old links land in the five topics.
assert.equal((await list('kind=forum&category=homes')).posts[0].category, 'guide');
assert.equal((await list('kind=forum&category=guide')).posts.length, 1);
assert.equal((await list('kind=forum&category=trade')).posts.length, 0);

// With DISCORD_GUILD_ID only members write; officials always may. Without it, signing in is enough.
const guild = { ...env, DISCORD_GUILD_ID: '42' };
assert.equal((await send(like, 'outsider', { postId: 'old', liked: true }, guild)).error, 'membership_required');
assert.equal((await send(comment, 'outsider', { postId: 'old', body: 'hi' }, guild)).error, 'membership_required');
assert.equal((await send(report, 'outsider', { postId: 'old', reason: 'x' }, guild)).error, 'membership_required');
assert.equal((await send(like, 'r1', { postId: 'old', liked: true }, guild)).status, 200);
assert.equal((await send(like, 'outsider', { postId: 'old', liked: true })).status, 200);
assert.equal((await send(like, admin, { postId: 'old', liked: true }, guild)).status, 200);
assert.equal((await send(like, '', { postId: 'old', liked: true })).status, 401);
const isMember = async (id, more) => (await (await me({ request: new Request(origin, { headers: { Cookie: await cookie(id) } }), env: more })).json()).is_member;
assert.deepEqual([await isMember('outsider', guild), await isMember('r1', guild), await isMember('outsider', env)], [false, true, true]);

// Login asks Discord for the membership only when the server is configured, and keeps the last answer when Discord fails.
const oauth = { ...env, DISCORD_CLIENT_ID: 'id', DISCORD_CLIENT_SECRET: 's', DISCORD_REDIRECT_URI: origin + '/api/auth/callback' };
const scope = async more => new URL((await login({ request: new Request(origin + '/api/auth/login'), env: more })).headers.get('Location')).searchParams.get('scope');
assert.equal(await scope(oauth), 'identify');
assert.equal(await scope({ ...oauth, DISCORD_GUILD_ID: '42' }), 'identify guilds.members.read');
const realFetch = globalThis.fetch;
const signIn = async guildResponse => {
  globalThis.fetch = async url => String(url).includes('/guilds/42/') ? guildResponse : Response.json(String(url).includes('token') ? { access_token: 't' } : { id: 'fresh', username: 'fresh' });
  const response = await callback({ request: new Request(origin + '/api/auth/callback?code=c&state=s', { headers: { Cookie: 'teacafe_oauth_state=s' } }), env: { ...oauth, DISCORD_GUILD_ID: '42' } });
  assert.ok(response.headers.get('Set-Cookie').includes('teacafe_session='));
  return db.prepare("SELECT guild_joined_at joined FROM site_members WHERE discord_id='fresh'").get().joined;
};
try {
  assert.equal(await signIn(Response.json({ joined_at: '2026-10-01T08:00:00.123000+00:00' })), '2026-10-01T08:00:00.123Z');
  assert.equal(await signIn(new Response('', { status: 500 })), '2026-10-01T08:00:00.123Z');
  assert.equal(await signIn(new Response('', { status: 404 })), null);
} finally { globalThis.fetch = realFetch; }

// Comments: one per 30 seconds, 20 an hour, no repeats, one link at most, no links in the first three days.
const say = (id, body) => send(comment, id, { postId: 'old', body });
const backdate = seconds => db.prepare('UPDATE community_comments SET created_at=?').run(new Date(Date.now() - seconds * 1000).toISOString());
assert.equal((await say('new1', '看 https://a.tw')).error, 'links_not_yet');
assert.equal((await say('new1', '沒有連結')).status, 201);
assert.equal((await say('r1', '看https://a.tw和https://b.tw')).error, 'too_many_links');
assert.equal((await say('r1', '邀請 https://discord.gg/abc')).status, 201, 'one address is one link');
assert.equal((await say('r1', '第二則')).error, 'comment_rate_limited');
backdate(40);
assert.equal((await say('r1', '邀請 https://discord.gg/abc')).error, 'duplicate_comment');
for (let i = 0; i < 19; i++) { assert.equal((await say('r1', `第 ${i} 則`)).status, 201); backdate(40); }
assert.equal((await say('r1', '第二十一則')).error, 'comment_hourly_limit');
db.exec('DELETE FROM community_comments; DELETE FROM community_likes');

// Three reports from settled members hide a post. Newcomers' reports are listed but do not count.
const statusOf = id => db.prepare('SELECT status FROM community_posts WHERE id=?').get(id).status;
const complain = (id, reason = '廣告') => send(report, id, { postId: 'old', reason });
assert.equal((await complain('r1', ' ')).error, 'reason_required');
assert.equal((await complain('a')).error, 'own_post');
for (const id of ['new1', 'new2', 'r1', 'r2']) assert.equal((await complain(id)).status, 201);
assert.equal((await complain('r1')).error, 'already_reported');
assert.equal(statusOf('old'), 'published');
assert.equal((await complain('r3')).status, 201);
assert.equal(statusOf('old'), 'hidden');
const queue = async id => (await reportList({ request: new Request(origin, { headers: { Cookie: await cookie(id) } }), env })).json();
assert.equal((await queue('r1')).error, 'official_only');
assert.deepEqual((await queue(admin)).posts.map(post => [post.id, post.held, post.reports.length]), [['old', true, 5]]);
assert.equal((await send(report, 'r1', { postId: 'old', decision: 'restore' })).error, 'official_only');
assert.equal((await send(report, admin, { postId: 'old', decision: 'restore' })).status, 200);
assert.equal(statusOf('old'), 'published');
assert.equal((await queue(admin)).posts.length, 0);
assert.equal((await complain('r4')).status, 201);
assert.equal(statusOf('old'), 'published', 'settled reports do not count again');
assert.equal((await send(report, admin, { postId: 'old', decision: 'hide' })).error, 'reason_required');
assert.equal((await send(report, admin, { postId: 'old', decision: 'hide', reason: '確認是廣告' })).status, 200);
assert.equal(db.prepare("SELECT reject_reason r FROM community_posts WHERE id='old'").get().r, '確認是廣告');

// Uploads: the thumbnail and size are kept; a broken thumbnail is left out and the post still goes in.
const image = (type = 'image/png') => new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])], 'a', { type });
const webp = new File([enc.encode('RIFF0000WEBPVP8 ')], 't', { type: 'image/webp' });
const form = new FormData();
for (const [key, value] of [['kind', 'gallery'], ['title', '湖邊'], ['thumb-0', webp], ['width-0', '1600'], ['height-0', '900'], ['thumb-1', image('image/webp')], ['width-1', 'x']]) form.append(key, value);
form.append('media', image()); form.append('media', image());
const sent = await send(createPost, 'r1', form);
assert.equal(sent.status, 'pending');
const [withThumb, without] = sent.post.media;
assert.deepEqual([withThumb.width, withThumb.height, withThumb.thumb_url], [1600, 900, `${withThumb.url}?thumb=1`]);
assert.deepEqual([without.width, without.thumb_url], [null, null]);
const fetchMedia = async (url, id) => media({ params: { id: withThumb.id }, request: new Request(origin + url, { headers: id ? { Cookie: await cookie(id) } : {} }), env });
assert.equal((await fetchMedia(withThumb.thumb_url)).status, 404, 'a pending post is not public, nor is its thumbnail');
assert.equal((await fetchMedia(withThumb.thumb_url, admin)).headers.get('Content-Type'), 'image/webp');
const reject = extra => send(moderate, admin, { postId: sent.post.id, decision: 'reject', ...extra });
assert.equal((await reject()).error, 'reason_required');
assert.equal((await reject({ reason: '照片模糊' })).status, 'hidden');
const talk = new FormData();
for (const [key, value] of [['kind', 'forum'], ['category', 'party'], ['title', 'x']]) talk.append(key, value);
assert.equal((await send(createPost, 'r2', talk)).error, 'invalid_post');

// Rankings.
assert.deepEqual(lastMonth(Date.parse('2026-01-31T16:30:00Z')), ['2025-12-31T16:00:00.000Z', '2026-01-31T16:00:00.000Z'], 'the month turns at midnight in Taiwan');
assert.deepEqual(lastMonth(Date.parse('2026-01-31T15:30:00Z')), ['2025-11-30T16:00:00.000Z', '2025-12-31T16:00:00.000Z']);
const art = (id, author) => db.prepare("INSERT INTO community_posts (id,kind,category,title,author_id,author_username,created_at,updated_at) VALUES (?,'gallery','gallery',?,?,?,?,'2026')").run(id, id, author, author, ago(60));
const liked = (id, count, at) => { for (let i = 0; i < count; i++) db.prepare('INSERT INTO community_likes VALUES (?,?,?)').run(id, `${id}-${at}-${i}`, at); };
const inLastMonth = new Date(Date.parse(lastMonth()[0]) + 86400000).toISOString();
for (let i = 1; i <= 8; i++) { art(`w${i}`, `author${i}`); liked(`w${i}`, i, inLastMonth); }
art('second', 'author8'); liked('second', 7, inLastMonth);
assert.deepEqual((await list('kind=gallery&sort=monthly')).posts.map(post => post.id), ['w8', 'w7', 'w6', 'w5', 'w4', 'w3'], 'six works, one per author');
db.exec('DELETE FROM community_likes');
liked('w1', 3, ago(1)); liked('w2', 9, ago(8));
for (let i = 0; i < 2; i++) db.prepare("INSERT INTO community_comments (id,post_id,author_id,author_username,body,created_at) VALUES (?,'w3','x','x','x',?)").run(`c${i}`, ago(2));
assert.deepEqual((await list('kind=gallery&sort=hot')).posts.map(post => post.id), ['w3', 'w1'], 'two comments beat three likes; older likes do not count');
assert.equal((await list('kind=gallery&sort=best')).error, 'invalid_sort');

// /forum/<id> serves the page itself; the script never writes markup from what players typed.
let asked;
await postRoute({ request: new Request(origin + '/forum/abc'), env: { ASSETS: { fetch: url => { asked = String(url); return new Response('page'); } } } });
assert.equal(asked, origin + '/forum');
assert.ok(!readFileSync(new URL('../dist/assets/js/community.js', import.meta.url), 'utf8').includes('innerHTML'));
// Each page has a day and a night picture at its foot, and both are in the site.
for (const [page, picture] of [['forum', 'community-01/pavilion'], ['gallery', 'community-01/corridor'], ['resident', 'resident-01/cottage']]) for (const time of ['day', 'night']) {
  const file = `/assets/scenes/${picture}-${time}.webp`;
  assert.ok(readFileSync(new URL(`../dist/${page}.html`, import.meta.url), 'utf8').includes(file));
  assert.ok(existsSync(new URL('../dist' + file, import.meta.url)));
}
console.log('forum and gallery: PASS');
