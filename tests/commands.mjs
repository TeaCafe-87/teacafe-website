// Contract checks for the command guide (/wiki/commands).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
const html = read('wiki/commands.html'), js = read('assets/js/commands.js'), wiki = read('wiki.html');
const { categories, commands } = JSON.parse(read('data/commands.json'));

// The data: every command is complete, in a listed category, and has an address of its own.
const unique = (list, what) => assert.equal(new Set(list).size, list.length, `${what} are unique`);
unique(categories.map((c) => c.id), 'categories');
unique(commands.map((c) => c.id), 'addresses');
unique(commands.map((c) => c.command), 'commands');
const FIELDS = ['id', 'command', 'category', 'summary', 'who', 'args', 'examples', 'cost', 'cooldown', 'aliases', 'shortcut', 'note', 'keywords', 'wiki'];
for (const item of commands) {
  assert.match(item.id, /^[a-z0-9-]+$/);
  assert.match(item.command, /^\/\S/);
  assert.ok(item.summary, `${item.command} says what it does`);
  assert.ok(categories.some((c) => c.id === item.category), `${item.command} has a category`);
  for (const [key, value] of Object.entries(item)) {
    assert.ok(FIELDS.includes(key), `${item.command}: ${key} is not a field`);
    assert.ok(value.length || value.href, `${item.command}: leave ${key} out instead of empty`);
  }
  if (item.wiki) assert.ok(wiki.includes(`id="${item.wiki.href.replace('/wiki#', '')}"`), `${item.command}: ${item.wiki.href} exists`);
}
// Every command the encyclopedia mentions is listed.
for (const [, command] of wiki.matchAll(/<code>(\/[^<]+)<\/code>/g)) assert.ok(commands.some((c) => c.command === command), `${command} is in the guide`);

// The page: the data is drawn as text, one version everywhere, and it can be found.
assert.ok(!/innerHTML|insertAdjacentHTML/.test(js));
assert.equal(new Set((html + js).match(/commands\.json\?v=\d+/g)).size, 1);
assert.equal((html.match(/<h1/g) || []).length, 1);
assert.ok(!/href="(?!https?:|\/|#)/.test(html), 'addresses work one folder down');
assert.match(read('assets/js/app.js'), /closest\("button\[data-copy\]"\)/, 'buttons drawn later copy too');
// Not announced until the full list is in (docs/commands.md): menu, sitemap and search engines open together.
const announced = [read('assets/js/app.js').includes('"/wiki/commands"'), read('sitemap.xml').includes('/wiki/commands<'), !html.includes('content="noindex"')];
assert.equal(new Set(announced).size, 1, `menu, sitemap, indexing: ${announced}`);
console.log('Command guide: data, addresses, links and page passed.');
