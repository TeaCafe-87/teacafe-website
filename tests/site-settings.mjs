// One settings store for every page, ready for Cloudflare D1 (functions/api/settings.js).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { cleanSettings } from '../functions/api/settings.js';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// The server keeps only known keys with allowed values (trust boundary).
assert.deepEqual(cleanSettings({ theme: 'night', musicVol: '40', textSize: '150', fontStyle: 'pixel', musicOn: 'false', intro: 'true' }),
  { theme: 'night', musicVol: '40', textSize: '150', fontStyle: 'pixel', musicOn: 'false', intro: 'true' });
assert.deepEqual(cleanSettings({ theme: 'dusk', musicVol: '101', textSize: 150, evil: 'x' }), {});
assert.deepEqual(cleanSettings(null), {});
assert.deepEqual(cleanSettings(['night']), {});
assert.match(read('dist/assets/js/site-settings.js'), /Asia\/Taipei/);
assert.match(read('migrations/0010_user_settings.sql'), /CREATE TABLE IF NOT EXISTS user_settings/);

// Every page with app.js loads site-settings.js first; nothing else reads the old keys directly.
for (const f of readdirSync(new URL('../dist/', import.meta.url)).filter((f) => f.endsWith('.html'))) {
  const html = read(`dist/${f}`);
  if (!html.includes('/assets/js/app.js')) continue;
  const at = html.indexOf('/assets/js/site-settings.js');
  assert.ok(at > 0 && at < html.indexOf('/assets/js/intro-gate.js'), `${f}: site-settings.js before intro-gate.js`);
}
for (const js of ['app.js', 'intro-gate.js', 'scroll-scene.js', 'home-journey.js']) {
  assert.doesNotMatch(read(`dist/assets/js/${js}`), /localStorage\.(get|set)Item\(["'`]teacafe-(theme|music-on|music-vol|text-size|font-style|intro-enabled)/, js);
}
assert.match(read('dist/assets/js/app.js'), /if \(authState\.authenticated\) TeaSettings\.sync\(\)/);
console.log('site settings ok');
