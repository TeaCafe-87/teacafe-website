import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequest } from '../functions/_middleware.js';

const next = () => new Response('site');
const call = (path, init) => onRequest({ request: new Request('https://teacafe.test' + path, init), next });
const post = body => call('/__gate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });

const gate = await call('/rules');
assert.equal(gate.status, 401, 'pages are gated without the cookie');
const page = await gate.text();
assert.match(page, /輸入六位數密碼/);
assert.doesNotMatch(page, /970221/, 'the gate page must not contain the password');
assert.equal((await call('/api/news')).status, 401, 'the API is gated too');

assert.equal((await post(JSON.stringify({ code: '0221' }))).status, 401);
assert.equal((await post(JSON.stringify({ code: 970221 }))).status, 401);
assert.equal((await post('not json')).status, 401);

const ok = await post(JSON.stringify({ code: '970221' }));
assert.equal(ok.status, 204);
const cookie = ok.headers.get('Set-Cookie');
assert.match(cookie, /HttpOnly/);
assert.match(cookie, /Secure/);
assert.doesNotMatch(cookie, /Max-Age|Expires/, 'session cookie: the password is asked again after the browser closes');
const pair = cookie.split(';')[0];
assert.equal(await (await call('/rules', { headers: { Cookie: 'theme=night; ' + pair } })).text(), 'site');
assert.equal((await call('/rules', { headers: { Cookie: 'tc_gate=0221' } })).status, 401);

assert.equal(await (await call('/api/bridge/sync', { method: 'POST' })).text(), 'site', 'the plugin signs its requests instead');
assert.equal((await call('/api/bridge/sync/x')).status, 401);

const routes = JSON.parse(readFileSync(new URL('../dist/_routes.json', import.meta.url), 'utf8'));
assert.ok(routes.include.includes('/*'), 'the middleware must run on every page');

// Without this the zone lets browsers keep scripts for 4 hours, and a deploy mixes old scripts with new styles.
const headers = readFileSync(new URL('../dist/_headers', import.meta.url), 'utf8');
for (const dir of ['js', 'css']) assert.match(headers, new RegExp(`^/assets/${dir}/\\*\\r?\\n  Cache-Control: private, no-cache`, 'm'), `${dir} is revalidated on every load`);

console.log('site-gate: PASS');
