import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('dist/legal.html');

// Nothing left to fill in, and nothing from the draft's owner notes or the unopened store.
assert.ok(!/[【】○]|待補|站長備忘|支持方案|退款/.test(html.slice(html.indexOf('<main'))));
for (const id of ['terms', 'privacy', 'cookies']) assert.ok(html.includes(`href="#${id}"`) && html.includes(`id="${id}"`), id);
assert.match(read('dist/sitemap.xml'), /<loc>https:\/\/teacafe\.xyz\/legal<\/loc>/);

// The cookie list names every cookie the site sets (tc_gate is the temporary password gate).
const sources = ['login', 'callback', 'logout'].map((name) => read(`functions/api/auth/${name}.js`)).join('\n');
const names = new Set(sources.match(/\bteacafe_\w+/g));
assert.ok(names.size >= 3);
for (const name of names) assert.ok(html.includes(`<dt>${name}</dt>`), `${name} is missing from the cookie policy`);

// The contact address is the footer's: change it in app.js and legal.html together.
const email = read('dist/assets/js/app.js').match(/SUPPORT_EMAIL = "([^"]+)"/)[1];
const shown = html.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g);
assert.ok(shown.length >= 3 && shown.every((address) => address === email), 'legal.html shows the footer address');

// Links to a document that is still hidden must reach the browser, or hashchange never shows it.
assert.match(read('dist/assets/js/motion.js'), /!target \|\| target\.closest\('\[hidden\]'\)\) return;\s+event\.preventDefault/);

console.log('legal: PASS');
