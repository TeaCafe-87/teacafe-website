// Tea shop page: every element the two scripts write to exists, and the scene's pictures are there.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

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
console.log('tea-shop: ok');
