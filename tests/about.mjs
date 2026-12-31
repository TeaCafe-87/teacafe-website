// About page: the parts the script depends on, and that the page still says everything without it.
// How the camera and the timeline move is checked in a real browser.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const file = (p) => new URL(`../dist/${p}`, import.meta.url);
const read = (p) => readFileSync(file(p), 'utf8');
const html = read('about.html'), js = read('assets/js/about.js'), css = read('assets/css/about.css');

// The words are in the page itself, one h1, and nothing starts hidden.
assert.equal(html.match(/<h1/g).length, 1);
for (const words of ['關於我們', '夢想的起點', '敬請期待', '團隊', '歡迎加入茶咖暖居']) assert.ok(html.includes(words), words);
assert.doesNotMatch(css, /^\.(about-copy|time-track|team|mate)\b[^{]*\{[^}]*(display: none|opacity: 0)/m);

// Every hook the script looks up exists, and every stop on the timeline can be reached with Tab.
for (const [, hook] of js.matchAll(/querySelector\('\[(data-[\w-]+)\]'\)/g)) assert.ok(html.includes(hook), `about.html lost ${hook}`);
const stops = html.match(/<ol class="time-track"[\s\S]*?<\/ol>/)[0].match(/<li[^>]*>/g);
for (const li of stops) assert.match(li, /tabindex="0"|class="is-ahead"/);
assert.match(stops.at(-1), /is-ahead/, 'the line ends open');

// Pictures and skins that are named are really there; a skin is a 64x64 PNG.
for (const [, path] of html.matchAll(/data-(?:day|night)="\/([^"]+)"/g)) assert.ok(existsSync(file(path)), path);
for (const [, path] of html.matchAll(/data-skin="\/([^"]+)"/g)) {
  const png = readFileSync(file(path));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [64, 64], path);
}

// One gesture per section comes from the shared module, which has to load first.
assert.ok(html.indexOf('journey-nav.js') > 0 && html.indexOf('journey-nav.js') < html.indexOf('/js/about.js'));
assert.match(js, /TeaJourneyNav/);

// Every painting the camera is sent to is in the page.
for (const name of new Set([...js.matchAll(/\['(\w+)', \.\d/g)].map((m) => m[1]))) assert.ok(html.includes(`data-plate="${name}"`), `no painting called ${name}`);

// Less motion gets plain sections, and the page can be found.
assert.match(js, /prefers-reduced-motion: reduce/);
assert.match(js, /dataset\.motion === 'reduced'/);
assert.match(read('assets/js/app.js'), /\["關於我們",\s*"\/about"\]/);
assert.match(read('sitemap.xml'), /<loc>https:\/\/teacafe\.xyz\/about<\/loc>/);
console.log('about page: ok');
