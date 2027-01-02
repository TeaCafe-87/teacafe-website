// Contract checks for the encyclopedia: the opening book (wiki-opening.js) and the reading page (wiki-reader.js).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';
const url = (p) => new URL(`../dist/${p}`, import.meta.url), read = (p) => readFileSync(url(p), 'utf8');
const html = read('wiki.html'), js = read('assets/js/wiki-reader.js'), css = read('assets/css/wiki-reader.css'), opening = read('assets/js/wiki-opening.js');

// One copy of the text, in the page itself.
const chapters = ['start', 'travel', 'progress', 'economy', 'activities', 'extras'];
assert.deepEqual([...html.matchAll(/<li><a class="ink-link" href="#([a-z]+)">/g)].map((m) => m[1]), chapters, 'contents list every chapter in order');
assert.deepEqual([...html.matchAll(/<h2 id="([a-z]+)"/g)].map((m) => m[1]), chapters, 'every chapter has its text');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(ids).size, ids.length, 'ids are unique');
for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), `#${id} has a target`);
for (const id of ['teleport', 'home', 'beans', 'fishing', 'beacon']) assert.ok(ids.includes(id), `entry #${id} keeps its address`);
assert.equal((html.match(/<h1/g) || []).length, 1);
assert.ok(!/暫定文案|待補充|Lorem ipsum/i.test(html), 'no placeholder copy shipped');
assert.ok(!html.includes('wiki-links'), 'the contents list only the encyclopedia');

// The 3D flight is gone, and nothing still asks for it.
for (const gone of ['scroll-scene', 'scene-live', 'scene-journey', 'ink-fluid', 'wiki-dock', '/scenes/wiki-0']) assert.ok(!html.includes(gone), `wiki.html: ${gone} removed`);
for (const id of ['wiki-01', 'wiki-02', 'wiki-03']) assert.ok(!existsSync(url(`assets/scenes/${id}`)), `${id} assets removed`);

// Opening: hidden without JavaScript; its script runs before the reading page is parsed, so that page never flashes.
assert.match(html, /<div class="wiki-opening" data-wiki-opening hidden>/);
const order = ['data-wiki-opening', '/assets/js/wiki-opening.js', 'id="wiki-reader"'].map((s) => html.indexOf(s));
assert.ok(order.every((v, i) => v > 0 && (!i || v > order[i - 1])), 'markup, opening script, reading page');
assert.match(html, /class="wiki-skip[^>]*>[^]*?略過動畫/);
for (const [file, max] of [['closed.webp', 300e3], ['flip.mp4', 2.5e6], ['paper.webp', 100e3]]) {
  assert.ok(statSync(url(`assets/scenes/wiki-book/${file}`)).size < max, `${file} stays light`);
  assert.ok((html + css + opening).includes(`/assets/scenes/wiki-book/${file}`), `${file} is used`);
}
// It stays out of the way: a link to an entry, reduced motion, Save-Data.
const starts = (hash, reduce, saveData) => {
  const stage = { hidden: true, querySelector: () => ({}) };
  const context = { document: { documentElement: { dataset: {}, classList: { add() {} } }, querySelector: () => stage }, location: { hash, pathname: '/wiki' }, matchMedia: () => ({ matches: reduce }), navigator: { connection: { saveData } } };
  try { vm.runInNewContext(opening, context); } catch { /* the rest needs a browser */ }
  return !stage.hidden;
};
assert.ok(starts('', false, false), 'the book shows on a plain visit');
assert.ok(!starts('#teleport', false, false) && !starts('', true, false) && !starts('', false, true), 'and is skipped for links, reduced motion and Save-Data');
assert.match(css, /\.theme-night \.wiki-opening/, 'the opening has a night version');

// Reader: live texts are searchable, API text is never written as HTML, and app.js still loads them.
for (const kind of ['.wiki-entry', '.wiki-live-entry', '.site-custom-section', '.wiki-faq details']) assert.ok(js.includes(kind), `search covers ${kind}`);
assert.ok(!/innerHTML|insertAdjacentHTML/.test(js + opening));
assert.match(read('assets/js/app.js'), /\/api\/wiki\/entries/); assert.match(html, /data-wiki-updates/);
assert.ok(html.indexOf('/assets/js/wiki-reader.js') < html.indexOf('/assets/js/site-copy-public.js'), 'chapters exist before admin sections look for them');
assert.match(css, /\.wiki-figure img, \.wiki-gallery img \{[^}]*height: auto/, 'images keep their proportions');
// The film's length and the moment the camera moves in belong together (build.py prints it).
const at = Number(opening.match(/ZOOM_AT = ([\d.]+)/)[1]);
const film = readFileSync(url('assets/scenes/wiki-book/flip.mp4')), mvhd = film.indexOf('mvhd');
const seconds = film.readUInt32BE(mvhd + 20) / film.readUInt32BE(mvhd + 16);
assert.ok(seconds - at > .7 && seconds - at < 1, `the pages settle flat after ZOOM_AT (${at} of ${seconds} s)`);
// Two leaves: the text scrolls inside the book, and reaching its end does not run on into the footer.
assert.match(css, /\.wiki-book\.is-ready \.content-panel \{[^}]*overflow-y: auto/);
assert.match(js, /if \(!through && e\.cancelable\) e\.preventDefault\(\)/);
assert.match(js, /if \(reduced\(\) \|\|[^\n]*change\(\); return;/, 'no turning leaf with reduced motion');

// Every chapter and entry has its own address, with its own title for previews.
assert.match(js, /document\.title = `\$\{own\.has\(id\)[^\n]*｜TeaCafe 茶咖暖居`/, 'the tab title follows the entry');
const { onRequestGet: entryPage } = await import('../functions/wiki/[entry].js');
const ask = (entry, page = html) => entryPage({ params: { entry }, request: new Request(`https://teacafe.xyz/wiki/${entry}`), env: { ASSETS: { fetch: async () => new Response(page, { headers: { 'Content-Type': 'text/html', ETag: 'x' } }) } }, next: () => 'next' });
const entries = [...html.matchAll(/<h([23]) id="([^"]+)">([^<]+)/g)].map(([, level, id, title]) => ({ level, id, title }));
assert.ok(!/<h3>/.test(html.slice(html.indexOf('id="start"'), html.indexOf('class="wiki-faq"'))), 'no entry without an address');
const sitemap = read('sitemap.xml');
assert.deepEqual([...sitemap.matchAll(/\/wiki\/([a-z-]+)</g)].map((m) => m[1]).filter((id) => id !== 'commands'), entries.map((e) => e.id), 'the sitemap lists every entry');
const seen = new Set();
for (const { level, id, title } of entries) {
  const response = await ask(id), body = await response.text(), head = body.slice(0, body.indexOf('</head>'));
  assert.equal(response.headers.get('etag'), null);
  assert.ok(head.includes(`<title>${title}｜TeaCafe 茶咖暖居</title>`) && head.includes(`<link href="https://teacafe.xyz/wiki/${id}" rel="canonical"/>`), id);
  for (const tag of [`content="${title}｜TeaCafe 茶咖暖居" property="og:title"`, `content="${title}｜TeaCafe 茶咖暖居" name="twitter:title"`, `content="https://teacafe.xyz/wiki/${id}" property="og:url"`]) assert.ok(head.includes(tag), `${id}: ${tag}`);
  const words = [...head.matchAll(/content="([^"]*)" (?:name|property)="(?:og:|twitter:)?description"/g)].map((m) => m[1]);
  assert.ok(words.length === 3 && new Set(words).size === 1 && words[0].length > 10 && words[0].length < 100 && !/[<>]/.test(words[0]), `${id}: ${words}`);
  if (level === '3') seen.add(words[0]);
  assert.equal(body.slice(body.indexOf('</head>')), html.slice(html.indexOf('</head>')), 'the text itself is untouched');
}
assert.equal(seen.size, entries.filter((e) => e.level === '3').length, 'no two entries share their description');
for (const other of ['commands', 'nothing-here', 'wiki-reader', '.*', '%3Cscript%3E']) assert.equal(await ask(other), 'next');
console.log('Wiki: contents, addresses, opening, assets, search sources passed.');
