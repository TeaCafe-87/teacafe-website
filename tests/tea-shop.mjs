// Tea shop page: every element the two scripts write to exists, and the scene's pictures are there.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(`../dist/${path}`, import.meta.url), 'utf8');
const html = read('market.html'), market = read('assets/js/market.js'), shop = read('assets/js/tea-shop.js'), css = read('assets/css/tea-shop.css');
const count = (text) => html.split(text).length - 1;

for (const [, id] of market.matchAll(/\bel\('(\w+)'\)/g)) assert.equal(count(`id="${id}"`), 1, `#${id}`);
for (const [, hook] of shop.matchAll(/find\('(\w+)'\)/g)) assert.equal(count(`data-shop-${hook}`), 1, `data-shop-${hook}`);
for (const [, frame] of html.matchAll(/data-frame="(\w+)"/g)) assert.ok(market.includes(`'${frame}':`), `chart period ${frame}`);
for (const [, url] of css.matchAll(/url\("([^"]+)"\)/g)) assert.ok(existsSync(new URL(`../dist${url}`, import.meta.url)), url);
// Prices are never written into the page by hand.
assert.match(html, /id="price">—</);
// The doors must open even when a picture fails, and stay out of the way with reduced motion.
assert.match(shop, /\}, finish\);/);
assert.match(shop, /prefers-reduced-motion: reduce/);

// Chart window: zooming keeps the anchored candle still, and no drag leaves the data.
const ctx = { window: {} };
vm.runInNewContext(read('assets/js/market-chart.js'), ctx);
const { clampView, zoomView } = ctx.window.TeaChart;
const place = (view, at) => 288 - view.back - view.count * (1 - at);
const from = { count: 80, back: 40 }, near = zoomView(from, 288, .5, .25);
assert.equal(near.count, 40);
assert.ok(Math.abs(place(near, .25) - place(from, .25)) < 1e-9, 'the candle under the pointer stays put');
assert.deepEqual({ ...zoomView(from, 288, 100, .5) }, { count: 288, back: 0 });
assert.deepEqual({ ...clampView({ count: 80, back: 999 }, 288) }, { count: 80, back: 208 });
assert.deepEqual({ ...clampView({ count: 80, back: 5 }, 3) }, { count: 3, back: 0 });
console.log('tea-shop: ok');
