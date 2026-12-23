// Contract checks for the rules page (docs/scenes/rules-02/README.md). The motion itself is checked in a browser.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
const url = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(url(p), 'utf8');
const html = read('dist/rules.html'), css = read('dist/assets/css/rules-screen.css'), js = read('dist/assets/js/rules-screen.js');

// The twelve rules, verbatim from the README appendix, in the shape site-copy-core.js keys on.
const appendix = read('docs/scenes/rules-02/README.md').split('## 附錄')[1];
const expected = [...appendix.matchAll(/^\| (\d+) \| (.+?) \| (.+?) \|$/gm)].map((m) => m.slice(1, 4));
const items = [...html.matchAll(/<li id="rule-(\d+)"><b>(.*?)<\/b><span>(.*?)<\/span><\/li>/g)].map((m) => m.slice(1, 4));
assert.equal(expected.length, 12);
assert.deepEqual(items, expected, 'rules.html carries the twelve rules unchanged');

// Text edited in the admin still lands (page class, heading selector); extra paragraphs no longer do.
assert.match(html, /<body class="rules-page">/);
assert.match(html, /class="page-title-inner[^"]*"><h1/);
assert.ok(!/id="(automation|new-residents)"/.test(html), 'only the twelve rules');
assert.match(read('dist/assets/js/site-copy-public.js'), /if \(page !== 'wiki'\) return;/);
for (const file of ['dist/assets/js/admin-site-sections.js', 'functions/api/site-sections.js', 'functions/api/admin/site-sections.js']) assert.ok(!/rules: /.test(read(file)), `${file}: paragraphs are for the Wiki`);
for (const file of ['app.js', 'rules-screen.js', 'site-copy-core.js', 'site-copy-public.js']) assert.ok(html.includes(`/assets/js/${file}`), file);

// Pictures: a day and a night version of each, together well under the 2 MB page budget, and a known doorway.
let bytes = 0;
for (const theme of ['day', 'night']) { // the painting on the folding screen: loaded by script, a twelfth on each leaf
  assert.ok(css.includes(`/assets/scenes/rules-02/screen-${theme}.webp`), `screen-${theme}`);
  bytes += statSync(url(`dist/assets/scenes/rules-02/screen-${theme}.webp`)).size;
}
assert.ok(!/sessionStorage/.test(js), 'every visit starts at the doorway');
assert.match(js, /unsquash\(at\(x, n \/ 24\), at\(y, n \/ 24\)\)/, 'the painting keeps its shape while the leaves open');
assert.match(css, /word-break: keep-all;/); assert.ok(!/\.rule-list br \{ display: none/.test(css), 'columns end where the text says so');
for (const name of ['lake', 'room', 'room-portrait']) for (const theme of ['day', 'night']) {
  const path = `/assets/scenes/rules-02/${name}-${theme}.webp`;
  assert.ok(html.includes(`data-${theme}="${path}"`), path);
  bytes += statSync(url(`dist${path}`)).size;
}
assert.ok(bytes < 1.6e6, `pictures weigh ${bytes} bytes`);
for (const room of ['room', 'room-portrait']) {
  const [, size, door] = html.match(new RegExp(`data-room="${room}" data-size="([\\d,]+)" data-door="([\\d.,]+)"`));
  const [x0, y0, x1, y1] = door.split(',').map(Number);
  assert.equal(size.split(',').length, 2);
  assert.ok(x0 > 0 && x0 < .5 && x1 > .5 && x1 < 1 && y0 > 0 && y0 < y1 && y1 < .9, `${room}: doorway ${door}`);
}

// The old film page is gone, and nothing still asks for it.
for (const gone of ['dist/assets/scenes/rules-01', 'dist/data/scenes/rules-01.json', 'dist/assets/js/rules-live.js', 'dist/assets/js/rules-scene.js', 'dist/assets/css/rules-scene.css']) assert.ok(!existsSync(url(gone)), gone);
assert.ok(!/rules-01|<video|scroll-scene|rules-(live|scene)/.test(html + css + js));

// Three ways to start, reduced motion, and a fade that covers the site's colour tokens.
assert.match(js, /IDLE = 3000/); assert.match(js, /'wheel', hold/); assert.match(js, /'touchmove', hold/);
assert.match(js, /prefers-reduced-motion/); assert.match(css, /prefers-reduced-motion: reduce/);
for (const token of ['leaf', 'wood', 'fold']) assert.ok(css.includes(`@property --rs-${token} `), token);
assert.ok(!css.includes('@property --tc-') && css.includes('var(--tc-fade)'), 'the shared colours fade from base.css');
// English inside the vertical text stands upright like the Chinese, and narrow windows get more rows.
assert.match(css, /writing-mode: vertical-rl; text-orientation: upright;/);
assert.match(js, /\[WIDE, ROWS, /);
console.log('rules screen ok');
