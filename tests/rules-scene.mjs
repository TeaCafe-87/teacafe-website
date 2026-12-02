// Contract checks for the rules page ink scroll (rules-01). Behaviour in a browser (hotspots on the
// painted objects, rubbing, seal, theme switch) was verified with the static preview; see the PR.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
const html = read('rules.html');
const manifest = JSON.parse(read('data/scenes/rules-01.json'));
const engine = read('assets/js/scroll-scene.js');
const scene = read('assets/js/rules-scene.js');
const rubbing = read('assets/js/rules-rubbing.js');
const css = read('assets/css/rules-scene.css');

// The page is one scroll scene with stops at the station midpoints; the gate gets no stop.
assert.match(html, /<section class="scroll-scene rules-scene" data-scroll-scene="\/data\/scenes\/rules-01\.json" data-scene-stops="0\.315,0\.77,1"/);
for (const js of ['scroll-scene.js', 'journey-nav.js', 'scene-journey.js', 'ink-fluid.js', 'rules-live.js', 'rules-rubbing.js', 'rules-scene.js', 'site-copy-core.js', 'site-copy-public.js']) {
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
const items = [...html.matchAll(/<li><b>(.*?)<\/b><span>(.*?)<\/span><\/li>/g)].map((m) => [m[1], m[2]]);
assert.deepEqual(items, expected, 'rules.html carries the appendix rules unchanged');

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
assert.match(scene, /layer === 'B' && p >= STELE_P\[0\]/, 'steles only once the camera is through the gate');

// Ritual state stays in the browser, always behind try/catch.
assert.match(scene, /teacafe-rules-sealed/);
assert.match(scene, /teacafe-rules-rubbed/);
assert.ok(!/fetch\([^)]*(sealed|rubbed)/.test(scene), 'the seal is not sent anywhere');
assert.match(scene, /try \{ return localStorage\.getItem\(key\); \} catch/);

// Rubbing: modal dialog (page inert), nav paused, #rule-n shareable, keyboard walk.
assert.match(rubbing, /showModal\(\)/);
assert.match(rubbing, /data-journey-paused/);
assert.match(rubbing, /#rule-\$\{index \+ 1\}/);
assert.match(rubbing, /ArrowLeft/);
assert.match(css, /prefers-reduced-motion: reduce/);
assert.match(css, /\.rules-scene\.is-static \.rules-lantern-panel \{ position: static; display: block;/, 'static page shows both lantern texts');
// Hints: one line of text at the bottom, no chapter buttons, no gold ring round the lanterns.
assert.match(html, /<p class="rules-wayfinding" data-rules-hint hidden>/);
assert.ok(!html.includes('data-rules-stop'), 'no chapter buttons');
assert.doesNotMatch(css, /\.rules-lantern::after|wayfinding-stops/);
assert.match(css, /\[data-hot~="lanterns"\] \.rules-lantern:not/);
assert.match(css, /\[data-hot~="steles"\] \.rules-steles li:not\(\.is-rubbed/);
assert.match(css, /\.rules-seal:not\(\[aria-pressed="true"\]/);
console.log('rules scene ok');
