// A single post or announcement has its own title, words, address and picture in the head, always escaped.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestGet as news } from '../functions/news/[id].js';
import { onRequestGet as forum } from '../functions/forum/[id].js';
import { onRequestGet as gallery } from '../functions/gallery/[id].js';

const ASSETS = { fetch: async url => new Response(readFileSync(new URL(`../dist${url.pathname}.html`, import.meta.url), 'utf8'), { headers: { 'Content-Type': 'text/html', ETag: 'x' } }) };
const db = (row, media = []) => ({ prepare: () => ({ bind: () => ({ first: async () => row, all: async () => ({ results: media }) }) }) });
const open = async (route, kind, DB) => { const response = await route({ request: new Request(`https://teacafe.xyz/${kind}/a1`), params: { id: 'a1' }, env: { ASSETS, DB } }); return { response, html: await response.text() }; };
const head = (html, name) => html.match(new RegExp(`content="([^"]*)" (?:name|property)="${name}"`))?.[1] ?? html.match(new RegExp(`(?:name|property)="${name}" content="([^"]*)"`))?.[1];

const row = { title: '木屋 "$&" </title><script>', body: '第一行\n![圖](00000000-0000-0000-0000-000000000000-16x9.png)\n' + '字'.repeat(200) };
for (const [route, kind, media, image] of [
  [news, 'news', [], '/api/news/media/00000000-0000-0000-0000-000000000000-16x9.png'],
  [forum, 'forum', [], '/image/brand/teacafe-og.jpg'],
  [gallery, 'gallery', [{ id: 'm1', post_id: 'a1', mime_type: 'image/png', thumb_key: 't' }], '/api/community/media/m1?thumb=1'],
  [gallery, 'gallery', [{ id: 'm1', post_id: 'a1', mime_type: 'video/mp4' }], '/image/brand/teacafe-og.jpg']
]) {
  const { response, html } = await open(route, kind, db(row, media));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('ETag'), null, 'the list page\'s ETag is not reused');
  assert.ok(html.includes('<title>木屋 &quot;$&amp;&quot; &lt;/title&gt;&lt;script&gt;｜TeaCafe 茶咖暖居</title>'), 'the title is escaped');
  assert.ok(!html.includes('</title><script>｜'), 'a title cannot add markup');
  for (const name of ['og:url']) assert.equal(head(html, name), `https://teacafe.xyz/${kind}/a1`);
  assert.ok(html.includes(`<link href="https://teacafe.xyz/${kind}/a1" rel="canonical"`));
  for (const name of ['og:image', 'twitter:image']) assert.equal(head(html, name), 'https://teacafe.xyz' + image, `${kind} ${name}`);
  assert.ok(head(html, 'description').endsWith('…') && [...head(html, 'description')].length <= 90);
}
assert.equal((await open(forum, 'forum', db(null))).response.status, 404, 'a missing or unpublished post is not a page');
const broken = { prepare() { throw new Error('down'); } };
for (const DB of [undefined, broken]) assert.equal((await open(forum, 'forum', DB)).response.status, 200, 'without a database the page still opens');

// Times: how long ago within a week, then the date; receipts always show the date.
const ui = readFileSync(new URL('../dist/assets/js/ui.js', import.meta.url), 'utf8');
const source = ui.slice(ui.indexOf('const ago ='), ui.indexOf('const say ='));
const dateOf = new Function('el', source + 'return dateOf')((tag, name, text) => ({ text }));
const back = minutes => ({ created_at: new Date(Date.now() - minutes * 60000).toISOString() });
for (const [minutes, text] of [[-5, '剛剛'], [0.5, '剛剛'], [5, '5 分鐘前'], [185, '3 小時前'], [1441, '1 天前']]) assert.equal(dateOf(back(minutes)).text, text);
assert.match(dateOf(back(8 * 1440)).text, /^\d{4}\.\d\d\.\d\d$/);
assert.match(dateOf(back(5), true).text, /^\d{4}\.\d\d\.\d\d$/);
console.log('item pages: ok');
