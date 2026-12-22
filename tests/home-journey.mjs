// Contract checks for the home scroll-journey: a fixed background video whose
// playback position follows scroll progress, with poster/reduced-motion
// fallbacks.  Frame-level behaviour is verified in a real browser; this guards
// the wiring against regressions.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';
const read = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
const html = read('index.html'), js = read('assets/js/home-journey.js'), css = read('assets/css/home-journey.css');

// Markup: journey block wraps the scenes, the backdrop is decorative, the
// video is muted/playsinline with a real poster image.
assert.match(html, /class="journey" data-journey/);
assert.match(html, /<video[^>]*data-journey-video[^>]*muted[^>]*playsinline/);
// The home poster has no default src: the theme is known first, so night never flashes day.
assert.match(html, /<img alt="" class="journey-poster" decoding="async"\/>/);
// Opening gate: decided before first paint, home holds a loader until the film is ready.
const gate = read('assets/js/intro-gate.js');
assert.ok(html.indexOf('intro-gate.js') < html.indexOf('class="site-intro"'), 'the gate runs before the intro paints');
assert.match(gate, /intro-wait/);
assert.match(gate, /theme-night/);
assert.match(js, /teaIntro\.go\(\)/);
assert.match(read('assets/css/site.css'), /body:not\(\.intro-play\) \.site-intro, body:not\(\.intro-play\) \.site-intro \* \{ animation: none !important; \}/);
assert.match(read('assets/css/site.css'), /tea-intro-ring-erase 1\.5s linear \.30s/, 'the ring erases over the side lines\' exact window');
for (const page of ['rules', 'news', 'wiki', 'forum', 'gallery', 'supporters', 'careers', 'market', 'index']) {
  assert.ok(read(`${page}.html`).includes('/assets/js/intro-gate.js'), `${page}: intro gate`);
}
// Gate behaviour, run against a stub page: once per tab, never after a shared deep link, night on every page.
const VERSION = gate.match(/VERSION = '([^']+)'/)[1];
function runGate({ hash = '', session = {}, local = {}, page = 'news-page' }) {
  const classes = new Set([page]);
  const store = (o) => ({ getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); } });
  const ctx = {
    document: { body: { classList: { contains: (c) => classes.has(c), add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } },
      documentElement: { dataset: {}, style: { setProperty() {} } }, addEventListener() {}, querySelector: () => null },
    location: { hash }, matchMedia: () => ({ matches: false }), setTimeout() {}, Intl, Number, String, Math,
    localStorage: store(local), sessionStorage: store(session),
  };
  ctx.window = ctx;
  vm.runInNewContext(gate, ctx);
  return { classes, session };
}
assert.ok(runGate({}).classes.has('intro-play'), 'first page of a tab plays the opening');
assert.ok(runGate({ session: { 'teacafe-intro-session-version': VERSION } }).classes.has('intro-skip'), 'once per tab');
const shared = runGate({ hash: '#join', page: 'ink-home' });
assert.ok(shared.classes.has('intro-skip'), 'a shared #link skips the opening');
assert.equal(shared.session['teacafe-intro-session-version'], VERSION, 'and the rest of that tab stays skipped');
assert.ok(runGate({ local: { 'teacafe-theme': 'night' } }).classes.has('theme-night'), 'night applies beyond the home page');
// Player scroll, live status fallbacks, footer seal back to top.
assert.match(html, /data-player-scroll data-state="loading"/);
assert.match(read('assets/js/app.js'), /data-to-top/);
const status = readFileSync(new URL('../functions/api/server/status.js', import.meta.url), 'utf8');
assert.match(status, /MINECRAFT_STATUS_ADDRESS/);
assert.match(status, /fromMcstatus, fromMcsrvstat/);
// Home picks the v2 four-act film (day/night, desktop/portrait) and drives the live overlay + ink fluid.
assert.match(html, /data-journey data-film-set/);
assert.match(html, /<canvas class="journey-overlay" data-journey-live>/);
assert.match(html, /<canvas class="ink-fluid" data-ink-fluid>/);
for (const act of ['data-p="0.31,0.41"', 'data-p="0.58,0.67"', 'data-p="0.9,1"']) assert.ok(html.includes(act), `act anchor ${act} missing`);
assert.match(js, /journey-night-/);
assert.match(js, /Asia\/Taipei/);
assert.match(js, /teacafe-theme/);
// Content pages sit on a plain placeholder backdrop (day/night colour) until each gets its own ink
// background; the Wiki has its Blender flight, the rules page its folding screen (rules-02).
for (const page of ['news', 'forum', 'gallery', 'supporters', 'market']) {
  const doc = read(`${page}.html`);
  assert.match(doc, /<main class="page[^"]*" data-journey>\n?<div class="page-backdrop" aria-hidden="true"><\/div>/, `${page}: placeholder backdrop`);
  assert.ok(!doc.includes('journey.mp4') && !doc.includes('/assets/js/home-journey.js'), `${page}: no shared film`);
}
{
  // Careers: seven acts over one scene (title, picker, one act per career/stall).
  const careers = read('careers.html');
  assert.match(careers, /data-scroll-scene="\/data\/scenes\/careers-01\.json" data-scene-stops="0\.14,0\.3,0\.46,0\.62,0\.78,0\.94"/, 'careers: own scene');
  assert.ok(!careers.includes('/assets/js/home-journey.js'), 'careers: no shared film under its scene');
  assert.ok(!careers.includes('data-scene-blank'), 'careers: the stall film replaced the white placeholder');
  const manifest = JSON.parse(read('data/scenes/careers-01.json'));
  for (const v of ['desktop', 'mobile']) {
    const src = manifest.sources[v];
    for (const f of [src.video, src.poster]) assert.ok(existsSync(new URL(`../dist${f}`, import.meta.url)), `careers: ${v} ${f} exists`);
    assert.ok(careers.includes(src.poster), `careers: ${v} poster in the markup`);
  }
  const acts = ['title', 'picker', 'culinary', 'artist', 'scribe', 'inventor', 'apothecary'];
  assert.deepEqual(manifest.beats.map((b) => b.id), acts, 'careers: seven acts in order');
  for (const id of acts) assert.ok(careers.includes(`data-beat="${id}"`), `careers: act ${id}`);
  assert.equal((careers.match(/data-career-go=/g) || []).length, 5, 'careers: picker reaches all five');
}
{
  const wiki = read('wiki.html');
  assert.match(wiki, /<section class="scroll-scene" data-scroll-scene="\/data\/scenes\/wiki-01\.json"/, 'wiki: own scene');
  for (const js of ['ink-fluid.js', 'scene-live.js', 'scroll-scene.js', 'scroll-motion.js', 'intro-gate.js']) assert.ok(wiki.includes(`/assets/js/${js}`), `wiki: ${js}`);
  assert.ok(!wiki.includes('/assets/js/home-journey.js') && !wiki.includes('journey.mp4'), 'wiki: no shared film under its scene');
  assert.match(wiki, /data-scene-world/);
  assert.match(wiki, /data-scene-fluid/);
}
assert.match(html, /class="journey-backdrop" aria-hidden="true"/);
assert.ok(html.includes('/assets/js/home-journey.js') && html.includes('/assets/css/home-journey.css'));
// Every journey scene stays inside the journey block so scroll progress maps to film time.
const journeyPart = html.slice(html.indexOf('data-journey'), html.indexOf('data-featured-section'));
for (const id of ['home', 'server-info', 'about', 'features', 'play', 'join', 'join-cta']) {
  assert.ok(journeyPart.includes(`id="${id}"`), `scene #${id} left the journey block`);
}

// The film is scrubbed, never played: playback position follows scroll in both
// directions and holds when scrolling stops.
assert.match(js, /video\.pause\(\)/);
assert.ok(!/video\.play\(\)/.test(js), 'the journey video must never autoplay');
assert.match(js, /currentTime/);
assert.match(js, /getBoundingClientRect/);
// Reduced motion / load errors fall back to the still painting.
assert.match(js, /prefers-reduced-motion:\s*reduce/);
assert.match(js, /dataset\.motion === 'reduced'/);
assert.match(js, /addEventListener\('error'/);
assert.match(css, /\.journey-still \.journey-video, [^{]*\{\s*display:\s*none/);

// Backdrop: fixed full-viewport cover behind the content, hidden once the
// archive has scrolled over it.
assert.match(css, /\.journey-backdrop\s*\{[^}]*position:\s*fixed/);
assert.match(css, /\.journey-poster, \.journey-video, \.journey-overlay, \.ink-fluid\s*\{[^}]*object-fit:\s*cover/);
assert.match(css, /\.journey-done \.journey-backdrop\s*\{[^}]*visibility:\s*hidden/);

// The film itself ships with the page and stays light enough for a background.
const film = statSync(new URL('../dist/assets/video/journey.mp4', import.meta.url));
assert.ok(film.size > 500_000, 'journey.mp4 looks truncated');
assert.ok(film.size < 9_000_000, `journey.mp4 is ${film.size} bytes; keep the background film under ~9 MB`);

console.log('Home journey wiring, scrub contract, fallbacks and film size passed.');
