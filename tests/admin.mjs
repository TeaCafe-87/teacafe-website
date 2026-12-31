// Admin page: the menu lists the sections in page order under the same names, scripts find their hooks, and nothing typed becomes markup.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8');
const html = read('admin.html');
const text = value => value.replace(/<[^>]+>/g, '').trim();

const menu = html.slice(html.indexOf('id="adm-menu"'), html.indexOf('</nav>', html.indexOf('id="adm-menu"')));
const links = [...menu.matchAll(/<a [^>]*href="#([\w-]+)"[^>]*>.*?<span class="ink-mark">(.*?)<\/span>/g)].map(m => [m[1], text(m[2])]);
const sections = [...html.matchAll(/<section [^>]*data-section="([\w-]+)"[^>]*>[\s\S]*?<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(m => [m[1], text(m[2])]);
assert.ok(sections.length > 1);
assert.deepEqual(links, sections);

// The site's own dialog replaces the browser's, and rows are built with text nodes.
for (const file of readdirSync(new URL('../dist/assets/js/', import.meta.url)).filter(name => /^admin.*\.js$/.test(name))) {
  const source = read('assets/js/' + file);
  assert.ok(!/\b(?:prompt|confirm|alert)\(/.test(source), `${file}: native dialog`);
  assert.ok(!/innerHTML|insertAdjacentHTML/.test(source), `${file}: markup from text`);
  assert.ok(html.includes(`/assets/js/${file}?v=`), `${file}: not loaded`);
}
console.log('admin: PASS');
