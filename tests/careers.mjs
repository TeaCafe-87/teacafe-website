// Careers page: the markup, the drawings and the blueprints agree with each other.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
const html = read('careers.html'), js = read('assets/js/careers.js'), build = read('assets/js/structures.js');
const careers = ['culinary', 'artist', 'scribe', 'inventor', 'apothecary'];

const leaves = [...html.matchAll(/<section class="leaf" id="career-(\w+)">([\s\S]*?)<\/section>/g)];
assert.deepEqual(leaves.map((m) => m[1]), careers, 'five leaves in order');
for (const [, id, leaf] of leaves) {
  assert.equal((leaf.match(/<li><b>/g) || []).length, 4, `${id}: four first steps`);
  assert.equal((leaf.match(/class="leaf-pane[ "]/g) || []).length, 3, `${id}: three panes`);
  assert.equal((leaf.match(/data-pane="/g) || []).length, 3, `${id}: a tab for each pane`);
  assert.equal((html.match(new RegExp(`href="#career-${id}"`, 'g')) || []).length, 2, `${id}: reached from the title and the bar`);
}
assert.equal((js.match(/\{ wash: \[/g) || []).length, careers.length, 'one drawing per career');
for (const id of ['careers', 'start', 'builder', 'growth', 'faq']) assert.ok(html.includes(`id="${id}"`), `#${id}`);
for (const [, file] of html.matchAll(/(?:src|href)="(\/assets\/[^"?]+)/g)) assert.ok(existsSync(new URL(`../dist${file}`, import.meta.url)), `${file} exists`);
const order = ['ink-fluid.js', 'journey-nav.js', 'block-models.js', 'structures.js', 'careers.js'].map((f) => html.indexOf(f));
assert.ok(order.every((v, i) => v > 0 && (!i || v > order[i - 1])), 'load order');

// A tap on a career brakes: it slips past and springs back. The wheel and swipes keep the shared glide.
assert.match(js, /startsWith\('#career-'\)\) brakeTo\(y\); else travel\(y\)/);
assert.match(read('assets/css/careers.css'), /\.picks \.ink-link::before/, 'the drawings are part of the links');

// Every block of every machine has a name, a model and its textures.
const models = JSON.parse(read('assets/js/block-models.js').replace(/^window\.TEA_BLOCK_MODELS=/, '').replace(/;\s*$/, ''));
const cut = build.slice(build.indexOf('const materials'), build.indexOf('const host'));
const { structures, material, materials, blockModelKey } = new Function(`${cut}; return { structures, material, materials, blockModelKey };`)();
assert.equal(structures.length, 8, 'eight machines');
for (const [name, type, column] of structures) {
  const blocks = [];
  if (column) column.forEach((m, y) => blocks.push({ x: 0, y, z: 0, m }));
  else for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) for (const x of [-1, 0, 1]) { const m = material(type, z, y, x); if (m) blocks.push({ x, y, z, m }); }
  assert.ok(blocks.length >= 2, `${name}: has blocks`);
  for (const b of blocks) {
    const model = models[blockModelKey(b)];
    assert.ok(materials[b.m] && model, `${name}: ${b.m} can be named and drawn`);
    for (const e of model.elements) for (const f of Object.values(e.faces)) assert.ok(existsSync(new URL(`../dist/assets/careers/textures/${f.texture.replaceAll('/', '_')}.png`, import.meta.url)), f.texture);
  }
}
for (const [, i] of html.matchAll(/data-build="(\d+)"/g)) assert.ok(structures[i], `data-build ${i}`);
console.log('Careers handscroll and blueprints passed.');
