// Home page sections: structure, live-data wiring, scene stepping, titles and the seal pass.
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, statSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
const html = read('index.html'), css = read('assets/css/home-sections.css');
const js = read('assets/js/home-sections.js'), app = read('assets/js/app.js');
const journey = read('assets/js/home-journey.js'), hero = read('assets/css/home-ink.css'), ui = read('assets/css/site.css');

// The home page is the journey: hero plus six scenes. News, gallery and FAQ live on their own pages.
for (const id of ['home', 'server-info', 'about', 'features', 'play', 'join', 'join-cta']) {
  assert.ok(html.includes(`id="${id}"`), `index.html is missing section #${id}`);
}
for (const id of ['news', 'gallery', 'faq']) assert.ok(!html.includes(`id="${id}"`), `#${id} no longer belongs on the home page`);
assert.ok(!html.includes('data-news-list') && !html.includes('data-home-gallery'));

// Live server status hooks app.js fills.
for (const hook of ['data-server-status', 'data-server-players', 'data-server-version', 'data-server-uptime', 'data-server-address', 'data-online-player-heads']) {
  assert.ok(html.includes(hook), `index.html lost the ${hook} hook`);
}
assert.ok(!/\d+\s*\/\s*60|線上人數[^<]*\d/.test(html.replace(/-- \/ --/g, '')), 'no invented player counts in the markup');

// Announcements belong to /news alone (news.js), not app.js or the home page, and never fall back to sample news.
assert.ok(!app.includes('loadNews') && read('news.html').includes('/assets/js/news.js'));

// Hero: title only, trimmed tagline, no scroll cue, no kicker; the copy action is the seal pass.
assert.match(html, /<h1 class="ink-title">茶咖暖居<\/h1>/);
assert.match(html, /<p class="ink-sub">一個以休閒、生存、寵物、農作、釣魚與社交為主的(<wbr>)?原味生存伺服器<\/p>/);
assert.ok(!html.includes('ink-scroll-cue') && !html.includes('ink-kicker') && !html.includes('複製 IP'));
assert.equal((html.match(/class="ink-pass" type="button" data-copy="SERVER_IP" data-stamp/g) || []).length, 2);
assert.match(js, /\[data-stamp\]/);
assert.match(hero, /\.ink-title \{[^}]*white-space: nowrap/);
assert.match(hero, /\.ink-seal \{[^}]*left: [^}]*white-space: nowrap/, 'the seal stays one column and grows away from the title');
// The seal is stamped only after the address was really copied, and every address follows the status API.
assert.match(app, /await navigator\.clipboard\.writeText\(value\);[\s\S]{0,120}dispatchEvent\(new Event\("teacafe-copied"\)\)/);
assert.match(js, /pass\.addEventListener\('teacafe-copied'/);
assert.ok(!/pass\.addEventListener\('click'/.test(js));
assert.equal((html.match(/data-server-address/g) || []).length, 4);
assert.match(app, /online \? "玩家名單暫無法取得"/);

// 此刻在山中 shows heads only, never player names.
assert.ok(!/player\.name/.test(app), 'no player names on the page');

// Featured wall: same-origin media only, text set as text (never innerHTML).
assert.match(js, /const MEDIA_PREFIX = '\/api\/community\/media\/'/);
assert.ok(js.indexOf('const MEDIA_PREFIX') < js.indexOf('startsWith(MEDIA_PREFIX)'), 'declare the media prefix before the featured wall uses it');
assert.match(js, /intersectionRect\.height >= innerHeight \/ 2/, 'a player scroll taller than the screen still unrolls');
assert.ok(!/innerHTML/.test(js), 'home-sections.js must not use innerHTML on API data');

// One scroll gesture = the next scene; text fields and dialogs keep their own scrolling.
// The gestures live in journey-nav.js, shared with the scroll-scene pages (scene-journey.js).
const nav = read('assets/js/journey-nav.js');
assert.match(nav, /addEventListener\('wheel'[\s\S]*?preventDefault[\s\S]*?\{ passive: false \}/);
assert.match(nav, /addEventListener\('keydown'/);
assert.match(nav, /dialog\[open\]/);
assert.match(journey, /window\.TeaJourneyNav\(\{/, 'home steps through journey-nav.js');
// Only a change of 卷 glides: text taller than the screen scrolls freely between its first and last line.
assert.match(journey, /free\(dir\) \{/, 'home marks tall scenes as free scrolling');
{
  const listeners = {}, frames = [];
  let now = 1000;
  const ctx = {
    scrollY: 900, innerHeight: 800, Math, Element: class {}, setTimeout() {}, clearTimeout() {},
    matchMedia: () => ({ matches: false }), performance: { now: () => now },
    document: { documentElement: { dataset: {}, scrollHeight: 9000, addEventListener() {} }, body: { classList: { contains: () => false } }, querySelector: () => null, addEventListener() {} },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    requestAnimationFrame: (fn) => frames.push(fn), cancelAnimationFrame: () => { frames.length = 0; },
    scrollTo: ({ top }) => { ctx.scrollY = top; },
  };
  ctx.window = ctx;
  vm.runInNewContext(nav, ctx);
  const run = () => { let i = 0; while (frames.length && i++ < 2000) { now += 16; frames.shift()(now); } };
  const wheel = (deltaY) => { listeners.wheel({ deltaY, deltaMode: 0, preventDefault() {} }); run(); };
  // One tall section from 900 to 1200, the next stop at 3000.
  ctx.TeaJourneyNav({ stops: () => [0, 900, 1200, 3000], free: (dir) => { const y = ctx.scrollY, to = dir > 0 ? 1200 : 900; return y >= 898 && y <= 1202 && (to - y) * dir > 2 ? to : null; } });
  wheel(100); assert.equal(ctx.scrollY, 1000, 'inside the text a notch is a notch');
  wheel(1500); assert.equal(ctx.scrollY, 1200, 'a hard push stops at the last line');
  wheel(100); assert.equal(ctx.scrollY, 1200, 'the push that reached the edge does not turn the page');
  now += 400; wheel(100); assert.equal(ctx.scrollY, 3000, 'a new gesture does');
  now += 400; wheel(-100); assert.equal(ctx.scrollY, 1200, 'coming back lands on the last line');
}
assert.match(journey, /if \(!filmSet \|\| !window\.TeaJourneyNav\) return;/, 'stepping is home-only');
assert.ok(read('index.html').indexOf('journey-nav.js') < read('index.html').indexOf('home-journey.js'), 'journey-nav.js loads before home-journey.js');

// Titles: brush calligraphy font, shipped renamed under the OFL, and not selectable by accident.
// ?v= is the font's own hash, so a rebuilt font can never ship behind a cached old one.
const fontHash = createHash('sha256').update(readFileSync(new URL('../dist/assets/fonts/teacafe-shufa.woff2', import.meta.url))).digest('hex').slice(0, 8);
assert.ok(ui.includes(`@font-face { font-family: "TeaCafe Shufa"; src: url(/assets/fonts/teacafe-shufa.woff2?v=${fontHash})`), `site.css must load teacafe-shufa.woff2?v=${fontHash}`);
assert.ok(statSync(new URL('../dist/assets/fonts/teacafe-shufa.woff2', import.meta.url)).size < 200_000);
assert.match(read('assets/fonts/LICENSE-teacafe-shufa.txt'), /Reserved Font Name Bakudai/);
assert.match(ui, /user-select: none/);
assert.match(ui, /word-break: keep-all/);

// The frame: one menu sheet and three small panels, one open at a time (behaviour lives in app.js, look in site.css).
const siteCss = read('assets/css/site.css'), baseCss = read('assets/css/base.css');
const siteNav = new Function(`${app.match(/const SITE_NAV = \[[\s\S]*?\n\];/)[0]} return SITE_NAV;`)();
assert.deepEqual(siteNav.map(([name]) => name), ['探索暖居', '遊戲百科', '玩家社群', '居民中心'], 'a category without finished pages is not listed');
for (const [name, links] of siteNav) assert.ok(links.length <= 8, `${name}: the menu has room for two columns of four`);
for (const [, links] of siteNav) for (const [label, href, ...rest] of links) {
  assert.equal(rest.length, 0, `${label}: pages only, no flags`);
  assert.ok(statSync(new URL(`../dist${href === '/' ? '/index' : href.replace(/^(\/resident)\/.*/, '$1')}.html`, import.meta.url)).isFile(), `${label} has no page`);
}
for (const [name, links] of siteNav) assert.ok(links.length <= 5, `${name}: one level column of pages`);
assert.match(app, /openOnHover\(button, box\)/, 'a mouse opens the topbar panels by pointing');
assert.ok(!app.includes('即將開放'), 'unfinished pages are not announced');
for (const id of ['site-nav', 'volume-panel', 'settings-panel', 'account-panel']) assert.ok(app.includes(`"${id}"`), id);
const settingsPanel = app.slice(app.indexOf('id="settings-panel"'), app.indexOf('tool("我的"'));
for (const id of ['theme-seg', 'motion-seg', 'intro-seg', 'text-size-seg', 'font-style-seg']) assert.ok(settingsPanel.includes(`id="${id}"`), id);
assert.ok(!/音量|背景音樂/.test(settingsPanel), 'sound is only in the volume panel');
assert.match(app, /if \(openBox\) \{[\s\S]*?setFrame\(null\);[\s\S]*?openByScript\(\$\("#settings-panel"\)\)/, 'Esc closes what is open before it opens the settings');
for (const file of ['journey-nav', 'rules-screen', 'wiki-reader']) assert.ok(read(`assets/js/${file}.js`).includes('[data-frame-open]'), `${file}.js stays still behind an open menu`);
assert.match(read('assets/js/intro-gate.js'), /teacafe-motion[\s\S]*dataset\.motion = 'reduced'[\s\S]*var reduced/, 'motion is applied before the first paint');
assert.equal(app.match(/SUPPORT_EMAIL = "/g).length, 1, 'the public address is defined once');
assert.ok(!/#settings(?!-)|nav-drawer-open|\.nav-scrim|\.topnav|\.mc-nav/.test(siteCss + baseCss), 'the old menu styles are gone');
assert.equal((siteCss + baseCss).match(/@keyframes tea-nav-reveal/g).length, 1);
for (const token of ['ink', 'body', 'paper', 'line', 'accent']) assert.ok(baseCss.includes(`@property --tc-${token} `), `${token} fades between day and night`);

// Reveal animation is opt-out under reduced motion.
assert.match(js, /prefers-reduced-motion: reduce/);
assert.match(js, /reveal-off/);
assert.match(css, /\.section-head \{ display: block/);
console.log('Home sections, scene stepping, titles, seal pass and wiring passed.');
