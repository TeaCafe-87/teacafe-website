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
for (const href of ['/careers', '/market', '/forum', '/rules']) assert.match(html, new RegExp(`<nav class="wiki-links"[\\s\\S]*href="${href}"`));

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
  const context = { document: { documentElement: { dataset: {}, classList: { add() {} } }, querySelector: () => stage }, location: { hash }, matchMedia: () => ({ matches: reduce }), navigator: { connection: { saveData } } };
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
console.log('Wiki: contents, addresses, opening, assets, search sources passed.');
