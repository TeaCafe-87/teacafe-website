// Contract checks for the rules page ink scroll (rules-01). Behaviour in a browser (the dwell over the
// held film, lantern glow, seal, theme switch) was verified with the static preview; see the PR.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
const html = read('rules.html');
const manifest = JSON.parse(read('data/scenes/rules-01.json'));
const engine = read('assets/js/scroll-scene.js');
const scene = read('assets/js/rules-scene.js');
const css = read('assets/css/rules-scene.css');
const live = read('assets/js/rules-live.js');
const journey = read('assets/js/scene-journey.js');

// The page is one scroll scene with stops at the station midpoints; the gate gets no stop.
assert.match(html, /<section class="scroll-scene rules-scene" data-scroll-scene="\/data\/scenes\/rules-01\.json" data-scene-stops="0\.315,0\.77,1"/);
for (const js of ['scroll-scene.js', 'journey-nav.js', 'scene-journey.js', 'ink-fluid.js', 'rules-live.js', 'rules-scene.js', 'site-copy-core.js', 'site-copy-public.js']) {
  assert.ok(html.includes(`/assets/js/${js}`), `rules: ${js}`);
}
assert.ok(!html.includes('/assets/js/home-journey.js') && !html.includes('journey.mp4'), 'rules: no shared v1 film');
assert.ok(!/id="intro"|id="features"/.test(html), 'server intro and features moved off the rules page');
assert.match(html, /<noscript><style>[^<]*\.scroll-scene\{height:auto\}/, 'no-JS: stacked page');

// Day and night x desktop and portrait, and one camera per layout (night is aligned to day).
for (const v of ['desktop', 'mobile']) {
  const layout = v === 'mobile' ? 'portrait' : 'desktop';
  assert.equal(manifest.sources[v].video, `/assets/scenes/rules-01/rules-day-${layout}.mp4`);
  assert.equal(manifest.sources.night[v].video, `/assets/scenes/rules-01/rules-night-${layout}.mp4`);
  assert.equal(manifest.rulesCamera[v], `/assets/scenes/rules-01/rules-day-${layout}.camera.json`);
}
assert.match(engine, /sources\.night/);
assert.match(engine, /addEventListener\('teacafe-theme', this\.sync\)/);
assert.match(engine, /Asia\/Taipei/);
assert.match(engine, /`\$\{theme\}:\$\{variant\}:\$\{kind\}`/, 'a theme switch remounts the film');

// The twelve rules, verbatim from the handoff appendix, as <li><b>title</b><span>text</span></li>.
const handoff = readFileSync(new URL('../docs/scenes/rules-01/HANDOFF.md', import.meta.url), 'utf8');
const appendix = handoff.slice(handoff.indexOf('## 附錄'));
const expected = [...appendix.matchAll(/^\| (\d+) \| (.+?) \| (.+?) \|$/gm)].map((m) => [m[2].trim(), m[3].trim()]);
assert.equal(expected.length, 12, 'handoff lists twelve rules');
const items = [...html.matchAll(/<li id="rule-(\d+)"><b>(.*?)<\/b><span>(.*?)<\/span><\/li>/g)];
assert.deepEqual(items.map((m) => [m[2], m[3]]), expected, 'rules.html carries the appendix rules unchanged');
assert.deepEqual(items.map((m) => Number(m[1])), [...Array(12)].map((_, i) => i + 1), 'each rule is anchor #rule-1 .. #rule-12');
const tablet = html.slice(html.indexOf('<div class="rule-section rules-tablet" id="basic">'), html.indexOf('</ol>'));
assert.equal((tablet.match(/<li /g) || []).length, 12, 'the twelve rules are on the tablet (#basic .rule-list)');

// Camera: 480 frames; the lanterns are layer A in their station, the steles layer B in theirs.
for (const layout of ['desktop', 'portrait']) {
  const cam = JSON.parse(read(`assets/scenes/rules-01/rules-day-${layout}.camera.json`));
  assert.equal(cam.camera.length, 480);
  assert.equal(cam.steles.length, 12);
  assert.equal(cam.camera[Math.round(0.315 * 479)][3], 'A');
  assert.equal(cam.camera[Math.round(0.77 * 479)][3], 'B');
  // The handoff projection puts every stele on the picture at the garden stop (portrait crops a little).
  const f = Math.round(0.77 * 479), [cx, cy, w] = cam.camera[f], [W, H] = cam.size;
  for (const s of cam.steles) {
    const x = (s.u - cx) / w * W + W / 2, y = (s.vTop - cy) * cam.paintingAspect / w * W + H / 2;
    assert.ok(x > 0 && x < W && y > 0 && y < H, `${layout}: stele at ${x.toFixed(0)},${y.toFixed(0)} is off the frame`);
  }
}
assert.match(scene, /\(u - c\[0\]\) \/ c\[2\] \* W \+ W \/ 2/);
assert.match(scene, /\(v - c\[1\]\) \* cam\.paintingAspect \/ c\[2\] \* W \+ H \/ 2/);
assert.match(scene, /requestVideoFrameCallback/);

// Ritual state stays in the browser, always behind try/catch.
assert.match(scene, /teacafe-rules-sealed/);
assert.ok(!scene.includes('teacafe-rules-rubbed'), 'no rubbing record any more');
assert.ok(!/fetch\([^)]*(sealed|rubbed)/.test(scene), 'the seal is not sent anywhere');
assert.match(scene, /try \{ return localStorage\.getItem\(key\); \} catch/);

// Nothing is hidden behind an interaction: no hint line, lantern buttons, stele hotspots or rubbing.
assert.ok(!html.includes('rules-rubbing.js') && !html.includes('<dialog'), 'no rubbing script, no dialogs');
assert.ok(!existsSync(new URL('../dist/assets/js/rules-rubbing.js', import.meta.url)), 'rubbing script deleted');
assert.ok(!/rules-wayfinding|data-rules-hint/.test(html + css), 'no hint line');
assert.ok(!/rules-lantern|rules-stele|rules-hint-(lamp|sweep)|data-hot/.test(html + css + scene), 'no lantern or stele hotspots');
const machine = html.slice(html.indexOf('id="automation"'), html.indexOf('id="basic"'));
assert.match(machine, /<h2 class="scene-heading">機器守則<\/h2>/);
assert.match(machine, /<div class="rule-alert"><b>本服已停止複製特性<\/b>/);
assert.equal((machine.match(/<li>/g) || []).length, 8, 'the eight things to avoid stay');
assert.ok(!html.includes('data-rules-stop'), 'no chapter buttons');
assert.match(css, /prefers-reduced-motion: reduce/);
assert.match(css, /\.rules-seal:not\(\[aria-pressed="true"\]/);
assert.match(live, /lanternGlow/, 'the lanterns light with the scroll');
// Page order = reading order (static, no JS, screen readers): title, machine rules, tablet, summit.
const order = ['class="scene-title-vertical rules-title"', 'id="automation"', 'id="basic"', 'id="new-residents"'].map((k) => html.indexOf(k));
assert.ok(order.every((v, k) => v > 0 && (k === 0 || v > order[k - 1])), 'chapters in reading order');

// Tablet art: three WebP pieces, desktop and phone sizes.
for (const part of ['top', 'mid', 'base']) for (const size of ['', '-1200']) {
  assert.ok(existsSync(new URL(`../dist/assets/scenes/rules-01/tablet/rules-tablet-${part}${size}.webp`, import.meta.url)), `tablet ${part}${size}`);
}

// Dwell: the tablet scrolls past the held film; phones and narrow screens also hold at the lanterns.
const dwell = [].concat(manifest.dwell);
assert.deepEqual(dwell.map((d) => [d.at, d.element]), [[0.315, '.rules-machine-copy'], [0.77, '#basic']]);
assert.ok(dwell[0].media && !dwell[1].media);
// toProgress / toScroll from the engine, run on their own: inverses, and unchanged without a dwell.
const box = { window: {}, document: { documentElement: { dataset: {} }, querySelectorAll: () => [] }, matchMedia: () => ({ matches: false, addEventListener() {} }),
  navigator: {}, location: { search: '' }, addEventListener() {}, URLSearchParams, Intl, Math, Number, Boolean };
vm.runInNewContext(engine, box);
const { toProgress, toScroll } = box.window.TeaScrollScene;
const T = 9000, list = [{ s0: 1500, D: 900 }, { s0: 3800, D: 2400 }];
for (let y = 0; y <= T; y += 50) assert.equal(toProgress(y, T), y / T, 'no dwell: plain y / T');
for (let p = 0; p <= 1; p += 0.01) {
  assert.ok(Math.abs(toScroll(p, T) - p * T) < 1e-9);
  assert.ok(Math.abs(toProgress(toScroll(p, T, list), T, list) - p) < 1e-9, `inverse at ${p}`);
}
const T0 = T - 3300;
assert.equal(toProgress(1500 + 450, T, list), 1500 / T0, 'held inside the first dwell');
assert.equal(toProgress(3800 + 900 + 1000, T, list), 3800 / T0, 'held inside the second dwell');
assert.equal(toScroll(3800 / T0, T, list), 3800 + 900, 'the progress of a dwell maps to its start');
assert.match(journey, /dwellRanges\?\.\(\)/,'the journey scrolls natively inside a dwell');
console.log('rules scene ok');
