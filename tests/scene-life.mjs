// The pictures at the foot of the pages: every one exists for day and night, has its places, and stays a plain picture without the script.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const read = path => readFileSync(new URL(`../dist/${path}`, import.meta.url), 'utf8');
const js = read('assets/js/scene-life.js');
const PLACES = new Function(`${js.match(/const PLACES = \{[\s\S]*?\n  \};/)[0]} return PLACES;`)();
const limit = name => Number(js.match(new RegExp(`${name} = (\\d+)`))[1]);
const seen = new Set();
for (const page of readdirSync(new URL('../dist/', import.meta.url)).filter(name => name.endsWith('.html'))) {
  const html = read(page), scenes = [...html.matchAll(/<div class="[\w-]+" data-life="(\w+)"([\s\S]*?)<\/div>/g)];
  assert.equal(scenes.length > 0, html.includes('scene-life.js'), `${page}: picture and script come together`);
  for (const [, name, body] of scenes) {
    seen.add(name);
    const place = PLACES[name], images = [...body.matchAll(/src="([^"]+)" width="(\d+)" height="(\d+)"/g)];
    assert.ok(place, `${name} has places`);
    assert.match(body, /aria-hidden="true"/);
    assert.deepEqual(images.map(([, src]) => src.match(/-(day|night)\.webp$/)[1]), ['day', 'night']);
    for (const [, src, width, height] of images) {
      assert.ok(existsSync(new URL(`../dist${src}`, import.meta.url)), `${src} exists`);
      const H = 1600 * height / width;
      for (const [x, y] of [...(place.hang || []), ...(place.cloth || []), ...(place.grow || []), ...(place.lamps || [])]) assert.ok(x >= 0 && x <= 1600 && y >= 0 && y <= H, `${name}: ${x},${y} is in the picture`);
    }
    assert.ok((place.hang || []).length + (place.cloth || []).length + (place.grow || []).length <= limit('SWAYS'), `${name}: room for every sway`);
    assert.ok((place.lamps || []).length <= limit('LAMPS'), `${name}: room for every lamp`);
    for (const outline of [...(place.still || []), ...(place.water ? [place.water] : [])]) assert.ok(outline.length >= 6 && outline.length % 2 === 0, `${name}: outlines are x, y pairs`);
  }
}
assert.deepEqual([...seen].sort(), Object.keys(PLACES).sort());
// Touch never takes the scroll away, and motion turned off leaves the picture alone.
assert.ok(!/preventDefault|setPointerCapture/.test(js));
assert.match(js, /if \(dead \|\| raf \|\| reduced\(\)/);
assert.match(js, /attributeFilter: \['data-motion'\]/);
console.log('scene-life ok');
