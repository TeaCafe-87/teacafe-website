import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet as authMe } from '../functions/api/auth/me.js';
import { onRequestPost as share } from '../functions/api/community/shares.js';
import { onRequestGet as posts, onRequestPost as createPost } from '../functions/api/community/posts.js';
import { onRequestGet as contentList, onRequestPost as contentSave } from '../functions/api/admin/content.js';
import { onRequestGet as publicNews } from '../functions/api/news.js';
import { onRequestGet as publicWiki } from '../functions/api/wiki/entries.js';
import { onRequestGet as publicPass } from '../functions/api/pass/summary.js';
import { onRequestGet as serverStatus } from '../functions/api/server/status.js';

const db = new DatabaseSync(':memory:');
for (const filename of ['0001_community.sql', '0002_content.sql', '0004_admin.sql', '0005_supporters.sql', '0010_news.sql', '0009_featured_and_flags.sql', '0011_forum_gallery.sql']) {
  db.exec(readFileSync(new URL(`../migrations/${filename}`, import.meta.url), 'utf8'));
}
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
const env = {
  DB,
  SESSION_SECRET: 'test-session-secret',
  GALLERY_MEDIA: {
    async put(key, stream) { objects.set(key, await new Response(stream).arrayBuffer()); },
    async delete(key) { objects.delete(key); }
  }
};
const origin = 'https://teacafe.xyz';
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
async function cookie(id) {
  const payload = b64url(enc.encode(JSON.stringify({ id, username: `user-${id}`, exp: Math.floor(Date.now() / 1000) + 3600 })));
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `teacafe_session=${payload}.${b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload))))}`;
}
function request(path, session = '', method = 'GET', body) {
  return new Request(origin + path, { method, headers: { ...(session ? { Cookie: session } : {}), ...(method === 'POST' ? { Origin: origin } : {}) }, body });
}
const admin = await cookie('891516136464723998');
const player = await cookie('123456789012345678');

// A malformed signature must never turn /api/auth/me into a server error.
const malformed = await authMe({ request: request('/api/auth/me', 'teacafe_session=abc.!!!'), env });
assert.equal(malformed.status, 200);
assert.equal((await malformed.json()).authenticated, false);

// Shares are counted once per signed-in user and post in 24 hours.
db.prepare(`INSERT INTO community_posts(id,kind,category,title,body,author_id,author_username,status,created_at,updated_at)
  VALUES(?,?,?,?,?,?,?,?,?,?)`).run('published-1', 'forum', 'general', '分享測試', '內容', 'author', 'author', 'published', '2026-10-18T00:00:00Z', '2026-10-18T00:00:00Z');
const shareBody = () => JSON.stringify({ postId: 'published-1' });
assert.equal((await share({ request: request('/api/community/shares', '', 'POST', shareBody()), env })).status, 401);
assert.equal((await share({ request: request('/api/community/shares', player, 'POST', shareBody()), env })).status, 200);
assert.equal((await share({ request: request('/api/community/shares', player, 'POST', shareBody()), env })).status, 429);
assert.equal(db.prepare('SELECT COUNT(*) AS total FROM community_shares').get().total, 1);

// A large count of tiny files is rejected before any R2 write.
const upload = new FormData();
upload.set('kind', 'gallery'); upload.set('title', '許多附件'); upload.set('body', '測試');
for (let index = 0; index < 31; index++) {
  upload.append('media', new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])], `${index}.png`, { type: 'image/png' }));
}
const tooMany = await createPost({ request: request('/api/community/posts', player, 'POST', upload), env });
assert.equal(tooMany.status, 413);
assert.equal((await tooMany.json()).error, 'too_many_files');
assert.equal(objects.size, 0);

// Search reaches older posts, and cursor paging does not skip equal timestamps.
const insert = db.prepare(`INSERT INTO community_posts(id,kind,category,title,body,author_id,author_username,status,created_at,updated_at)
  VALUES(?,?,?,?,?,?,?,?,?,?)`);
for (let index = 0; index < 25; index++) insert.run(`search-${String(index).padStart(2, '0')}`, 'forum', 'general', `Needle ${index}`, 'Find me', 'author', 'author', 'published', '2026-10-17T00:00:00Z', '2026-10-17T00:00:00Z');
const first = await (await posts({ request: request('/api/community/posts?kind=forum&q=needle'), env })).json();
assert.equal(first.posts.length, 20);
assert.ok(first.next_cursor);
const second = await (await posts({ request: request(`/api/community/posts?kind=forum&q=needle&cursor=${encodeURIComponent(first.next_cursor)}`), env })).json();
assert.equal(second.posts.length, 5);
assert.equal(new Set([...first.posts, ...second.posts].map(post => post.id)).size, 25);

// A shared link finds its post by ID, however old; posts that are not public stay hidden.
const byId = async (id, kind = 'forum') => (await (await posts({ request: request(`/api/community/posts?kind=${kind}&id=${id}`), env })).json()).posts.map(post => post.id);
insert.run('waiting', 'forum', 'general', '待審', '', 'author', 'author', 'pending', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
assert.ok(!first.posts.some(post => post.id === 'search-00'));
assert.deepEqual(await byId('search-00'), ['search-00']);
assert.deepEqual(await byId('waiting'), []);
assert.deepEqual(await byId('search-00', 'gallery'), []);

// Only official accounts can edit D1 content; published records appear publicly.
const save = (type, item, session = admin) => contentSave({ request: request('/api/admin/content', session, 'POST', JSON.stringify({ type, item })), env });
assert.equal((await save('news', { title: '禁止', body: '不應發布', status: 'published' }, player)).status, 403);
assert.equal((await save('news', { category: 'maintenance', title: '維護公告', body: '今晚維護', status: 'published', published_at: '2026-10-18T10:00:00Z' })).status, 200);
assert.equal((await (await publicNews({ request: request('/api/news'), env })).json()).items[0].title, '維護公告');
assert.equal((await save('wiki', { slug: 'new-guide', section: 'start', title: '新手提示', body: '完整說明', summary: '摘要', status: 'published' })).status, 200);
assert.equal((await (await publicWiki({ env })).json()).entries[0].body, '完整說明');
assert.equal((await save('pass', { title: '第一季', xp_per_level: 1000, max_level: 30, active: '1' })).status, 200);
assert.equal((await (await publicPass({ env })).json()).season.title, '第一季');
assert.equal((await (await contentList({ request: request('/api/admin/content?type=news', player), env })).status), 403);

// The server lookup uses the Minecraft address displayed on the homepage.
const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;
let statusLookup = '';
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
globalThis.fetch = async url => { statusLookup = String(url); return Response.json({ online: false }); };
try {
  await serverStatus({ request: request('/api/server/status'), env, waitUntil() {} });
  assert.ok(statusLookup.includes('teacafe.xyz'));
} finally {
  globalThis.fetch = originalFetch;
  globalThis.caches = originalCaches;
}

const redirects = readFileSync(new URL('../dist/_redirects', import.meta.url), 'utf8');
for (const route of ['admin', 'supporters', 'careers', 'market']) assert.ok(!redirects.includes(`/${route} /${route}.html 200`));
// Clean URLs: Pages serves /page from page.html and redirects /page.html itself, so no page, script
// or sitemap links to a .html address (journey-preview is a noindex tool page).
for (const file of ['sitemap.xml', ...readdirSync(new URL('../dist/', import.meta.url)).filter((f) => f.endsWith('.html')), ...readdirSync(new URL('../dist/assets/js/', import.meta.url)).map((f) => `assets/js/${f}`)]) {
  const text = readFileSync(new URL(`../dist/${file}`, import.meta.url), 'utf8');
  const links = text.match(/(?:href=["'`]|teacafe\.xyz|fetch\(`)\/[a-z-]+\.html/g)?.filter((link) => !link.includes('journey-preview')) || [];
  assert.deepEqual(links, [], `${file} links to .html addresses`);
}
assert.match(redirects, /^\/board \/forum 301$/m);
const musicScript = readFileSync(new URL('../dist/assets/js/app.js', import.meta.url), 'utf8');
// Background music is 山居吟 (Art-Of-Ink's track); one on/off state, no separate mute.
assert.ok(musicScript.includes('new Audio("/audio/" + encodeURIComponent("山居吟.mp3"))'));
assert.ok(statSync(new URL('../dist/audio/山居吟.mp3', import.meta.url)).size > 100000);
assert.ok(!/music-mute|musicMuted/.test(musicScript), 'settings must not offer a mute option');
assert.match(musicScript, /id="theme-seg"/);
assert.match(musicScript, /textContent = "26\.3"/);
assert.ok(!musicScript.includes('musicTracks'));
// Layers: only the intro and toasts sit above the topbar, so no page can cover its menus.
// Anything else must stay below 100 or use the --z-* tokens from base.css.
for (const file of readdirSync(new URL('../dist/assets/css/', import.meta.url)).filter((f) => f.endsWith('.css'))) {
  const css = readFileSync(new URL(`../dist/assets/css/${file}`, import.meta.url), 'utf8');
  const high = [...css.matchAll(/z-index:\s*(\d+)/g)].filter((m) => Number(m[1]) >= 100).map((m) => m[0]);
  assert.deepEqual(high, [], `${file} puts something above the topbar; use var(--z-overlay) or lower`);
}
// Topbar menus list pages only; in-page sections (a job, the Wiki search) are reached on the page.
assert.ok(!/\["[^"]+", "\/(?:careers|wiki)#/.test(musicScript), 'the topbar must not link to in-page sections');
// The topbar tucks by itself after a pause, also at the page top; a click or tap on it must not pin it there.
assert.match(musicScript, /tuckTimer = setTimeout\(\(\) => \{ if \(engaged\(\)\) tuckSoon\(\); else topbar\.classList\.add\('topbar-hidden'\)/);
assert.match(musicScript, /if \(revealed\(\)\) tuckSoon\(\);/);
assert.ok(!/engaged = \(\) => [^\n]*:(?:hover|focus-within)/.test(musicScript), 'hover and focus left by a click must not hold the topbar');
const journeyNav = readFileSync(new URL('../dist/assets/js/journey-nav.js', import.meta.url), 'utf8');
assert.match(journeyNav, /const show = engaged \|\| performance\.now\(\) < peekUntil;/, 'the first screen must not pin the topbar either');
// The two stylesheets every page loads only style what some page still has. Names put together by a script: is-…, has-…, sk-….
const siteCss = readFileSync(new URL('../dist/assets/css/site.css', import.meta.url), 'utf8');
const baseCss = readFileSync(new URL('../dist/assets/css/base.css', import.meta.url), 'utf8');
const markup = ['', 'wiki/', 'assets/js/'].flatMap((dir) => readdirSync(new URL(`../dist/${dir}`, import.meta.url)).filter((f) => /\.(html|js)$/.test(f)).map((f) => readFileSync(new URL(`../dist/${dir}${f}`, import.meta.url), 'utf8'))).join('\n');
const named = new Set(markup.match(/[\w-]+/g));
const selectors = (baseCss + siteCss).replace(/\/\*[^]*?\*\//g, '').match(/[^{};]+(?=\{)/g).join(' ');
const unused = [...new Set([...selectors.matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1]))].filter((name) => !named.has(name) && !/^(is|has|sk)-/.test(name));
assert.deepEqual(unused, [], 'base.css and site.css style classes that no page uses');
assert.ok(!/scroll-snap-type:\s*y/.test(siteCss + baseCss), 'vertical scroll-snap pulls short pages back from their footer');
console.log('Page routing, sharing, uploads, search, content management, and session checks passed.');

// Pages that wait for data show grey shapes, never a bare "loading" line, and the forum, gallery and news keep their height meanwhile.
for (const page of ['forum', 'gallery', 'news', 'supporters', 'market']) {
  const html = readFileSync(new URL(`../dist/${page}.html`, import.meta.url), 'utf8');
  assert.match(html, /class="(?:[\w-]+ )?sk"/, `${page}.html lost its loading shapes`);
  assert.doesNotMatch(html, /(?:讀取|載入)中…/, `${page}.html shows a bare loading line`);
}
