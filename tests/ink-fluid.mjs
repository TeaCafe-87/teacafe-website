// Contract checks for the cursor smoke (ink-fluid.js).
// Pixel behaviour is verified in a browser; this guards the wiring and the safety fallbacks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
const js = read('assets/js/ink-fluid.js'), html = read('index.html'), css = read('assets/css/home-journey.css');
// Stable-fluids pipeline: advection, swirl, pressure projection, then the smoke and its colours.
for (const pass of ['scene', 'advect', 'force', 'curl', 'swirl', 'divergence', 'pressure', 'project', 'smoke', 'show']) assert.match(js, new RegExp(`${pass}: \``), `missing ${pass} pass`);
const pass = (name) => js.match(new RegExp(`    ${name}: \`([^\`]*)\``))[1];
assert.match(pass('smoke'), /uOn \* smoothstep\(uWidth, uWidth \* \.25, seg\(\)\)/, 'smoke comes from the stretch the mouse travelled');
assert.ok(!/length\(texture\(uVel/.test(pass('smoke')) && !/uScene|uVideo/.test(pass('smoke')), 'not from the flow around it, and it stores no colour');
assert.match(pass('show'), /texture\(uScene, p\)/, 'colours are read from the picture on screen now');
assert.match(pass('show'), /\* a, a\); \}/, 'everything but the smoke stays transparent');
assert.match(pass('smoke'), /k\.a - uDt \/ uHold/); assert.match(pass('smoke'), /exp\(-uDt \* uThin\)/); assert.match(pass('advect'), /exp\(-uDt \/ uDrag\)/);
assert.match(js, /STEP = 11;/); assert.match(js, /IDLE = 9000;/); assert.match(js, /now - lastInput > IDLE\) \{ stop\(\)/);
assert.match(js, /getCoalescedEvents/);
// Mouse only, and off at once when motion is turned off (and back on without a reload).
assert.ok(!/touch(start|move|end)/.test(js), 'no touch events');
assert.match(js, /if \(!mouse\.matches\) return null/); assert.match(js, /e\.pointerType !== 'mouse'/);
assert.match(js, /attributeFilter: \['data-motion'\]/); assert.match(js, /if \(reduced\(\)\) stop\(\)/);
// One list of places that make no smoke, for every page.
for (const off of ['a', 'button', 'input', 'dialog', 'p', 'li', '.topbar', '.pop-panel', '.site-footer']) assert.ok(js.match(/EXCLUDE = '([^']+)'/)[1].split(', ').includes(off), `no smoke over ${off}`);
assert.ok(!/exclude:/.test(read('assets/js/scroll-scene.js') + read('assets/js/home-journey.js') + read('assets/js/rules-screen.js')));
// The picture is the film plus the live overlay, so the waterfall and birds are carried too.
assert.match(js, /uOverlay/);
assert.match(js, /upload\(tex\.overlay, live, true\)/, 'the overlay is premultiplied');
// Never blocks scrolling or input; degrades to nothing without WebGL2 / float targets / with reduced motion.
assert.ok(!/preventDefault/.test(js), 'the fluid must not hijack native scrolling');
assert.match(js, /\{ passive: true \}/);
assert.match(js, /getContext\('webgl2'/);
assert.match(js, /EXT_color_buffer_float/);
assert.match(js, /prefers-reduced-motion: reduce/);
// Idle hand-off: the canvas only shows while stirred.
assert.match(js, /is-stirred/);
assert.match(css, /\.ink-fluid\s*\{\s*opacity:\s*0/);
assert.match(css, /\.ink-fluid\.is-stirred\s*\{\s*opacity:\s*1/);
// Load order: overlay and fluid before the driver that attaches them.
const order = ['journey-live.js', 'ink-fluid.js', 'home-journey.js'].map((f) => html.indexOf(f));
assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2]);
// Rules page: the smoke lies between the lake and the petals.
const rules = read('rules.html'), layers = ['data-rules-lake', 'data-rules-smoke', 'data-rules-petals', 'ink-fluid.js', 'rules-screen.js'].map((f) => rules.indexOf(f));
assert.ok(layers.every((v, i) => v > 0 && (!i || v > layers[i - 1])));
assert.match(read('assets/js/rules-screen.js'), /active: \(\) => G && phase === 'read'/);
// Day and night fade: the home film under its last picture, day-only scenes by their filter.
assert.match(read('assets/js/home-journey.js'), /held: \(\) => \(holding\(\) \? held : null\)/);
assert.match(css, /\.journey-held\.is-leaving \{ opacity: 0; transition: opacity \.8s/);
assert.match(read('assets/css/scroll-scene.css'), /:is\(\.scroll-scene-poster, \.scroll-scene-fluid\) \{ transition: filter \.8s ease; \}\nhtml\[data-theme-fade\] \.scroll-scene-media \{ transition: opacity \.5s ease, filter \.8s ease; \}/, 'the three layers fade in step');
// On scroll-scene pages the smoke lies over the film, so night must dim it with the film.
assert.match(read('assets/css/scroll-scene.css'), /theme-night[^{]*\.scroll-scene-media[^{]*\.scroll-scene-fluid[^{]*\{ filter: brightness/, 'night dims the ink layer too');
assert.ok(!html.includes('hero-ink'), 'the old hero-ink effect is replaced by the fluid');
// app.js adds its own canvas only after parsing, or pages with a painting would run two.
assert.match(read('assets/js/app.js'), /addEventListener\("DOMContentLoaded", \(\) => \{\n[^\n]*ink-fluid\.js[^\n]*return;/);
console.log('Cursor smoke pipeline, sources, fallbacks and load order passed.');
