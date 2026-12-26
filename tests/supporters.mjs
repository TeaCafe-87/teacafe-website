// Thank-you page: the parts the script depends on, and what the API answers. How it looks is checked in a real browser.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { onRequestGet } from '../functions/api/supporters.js';
const file = (p) => new URL(`../dist/${p}`, import.meta.url);
const read = (p) => readFileSync(file(p), 'utf8');
const html = read('supporters.html'), js = read('assets/js/supporters.js');

for (const [, hook] of js.matchAll(/querySelector\('\[(data-[\w-]+)\]'\)/g)) assert.ok(html.includes(hook), `supporters.html lost ${hook}`);
for (const [, path] of html.matchAll(/data-(?:day|night)="\/([^"]+)"/g)) assert.ok(existsSync(file(path)), path);
// Without names there is only the tree, the title and one line: no empty plaques or list in the page itself.
assert.doesNotMatch(html, /thanks-plaques|thanks-row/);
assert.match(html, /data-thanks-all[^>]* hidden/);
// Names and notes come from people: they are only ever set as text.
assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML\([^)]*\$\{/);

// No database: not open yet. A database that fails: an error, so the page offers a retry.
assert.equal((await (await onRequestGet({ env: {} })).json()).configured, false);
assert.equal((await onRequestGet({ env: { DB: { prepare() { throw new Error('down'); } } } })).status, 503);
console.log('supporters page: ok');
