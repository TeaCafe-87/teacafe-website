// Game info: only a signed, fresh, first-time request from the plugin is stored, and only the player reads it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost as sync } from '../functions/api/bridge/sync.js';
import { onRequestGet as game } from '../functions/api/resident/game.js';
import { signedReport } from '../tools/fake-bridge.mjs';

const db = new DatabaseSync(':memory:');
const migrate = file => db.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'));
migrate('0002_content');
const DB = {
  prepare: sql => {
    const bind = values => ({ first: async () => db.prepare(sql).get(...values) || null, run: async () => db.prepare(sql).run(...values) });
    return { ...bind([]), bind: (...values) => bind(values) };
  },
  batch: async statements => { // all or nothing, as on D1
    db.exec('BEGIN');
    try { for (const statement of statements) await statement.run(); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
};
const SECRET = 'a-secret-only-for-this-test';
const env = { DB, SESSION_SECRET: 'test', BRIDGE_SECRET: SECRET };
const origin = 'https://teacafe.xyz';
const b64url = bytes => Buffer.from(bytes).toString('base64url');
async function read(id) {
  const payload = b64url(JSON.stringify({ id, exp: Math.floor(Date.now() / 1000) + 3600 }));
  const key = await crypto.subtle.importKey('raw', Buffer.from('test'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = b64url(await crypto.subtle.sign('HMAC', key, Buffer.from(payload)));
  const response = await game({ request: new Request(origin, { headers: id ? { Cookie: `teacafe_session=${payload}.${signature}` } : {} }), env });
  return { status: response.status, ...(await response.json()) };
}
const post = async (report, more = env) => {
  const response = await sync({ request: new Request(origin + '/api/bridge/sync', report), env: more });
  return { status: response.status, ...(await response.json()) };
};
const now = Math.floor(Date.now() / 1000);
const [ANN, BOB] = ['a', 'b'].map(letter => `${letter.repeat(8)}-0000-4000-8000-${letter.repeat(12)}`);
const full = { uuid: ANN, beans: 12.5, playtime_minutes: 90, pass: { season: '春', level: 3, xp: 10, xp_needed: 100 } };
const report = (players, time = now) => signedReport(SECRET, players, time);

// Without the secret or the tables: refused, and the page says it is not open.
assert.equal((await post(report([]), { ...env, BRIDGE_SECRET: '' })).error, 'bridge_not_configured');
assert.equal((await post(report([]))).error, 'migration_required');
assert.deepEqual(await read('ann'), { status: 200, configured: false });
migrate('0016_bridge');
assert.deepEqual(await read('ann'), { status: 200, configured: false });
assert.equal((await read('')).status, 401);

// Forged, altered, late, early, repeated.
const stored = () => db.prepare('SELECT COUNT(*) n FROM bridge_requests').get().n;
assert.equal((await post(signedReport('another secret', [full]))).error, 'invalid_signature');
assert.equal((await post({ method: 'POST', body: '{"players":[]}' })).error, 'invalid_signature');
const altered = report([full]);
assert.equal((await post({ ...altered, body: altered.body.replace('12.5', '99.5') })).error, 'invalid_signature');
assert.equal((await post({ ...altered, headers: { ...altered.headers, 'X-Bridge-Time': String(now + 1) } })).error, 'invalid_signature');
assert.equal((await post({ ...altered, headers: { ...altered.headers, 'X-Bridge-Signature': altered.headers['X-Bridge-Signature'].toUpperCase() } })).error, 'invalid_signature');
for (const time of [now - 400, now + 400]) assert.equal((await post(report([full], time))).error, 'expired');
assert.equal(stored(), 0);

// A mistake anywhere stores nothing.
for (const bad of [null, {}, { uuid: 'x' }, { uuid: ANN, beans: -1 }, { uuid: ANN, beans: '5' }, { uuid: ANN, playtime_minutes: 1.5 }, { uuid: ANN, pass: null },
  { uuid: ANN, pass: { season: '', level: 1, xp: 0, xp_needed: 1 } }, { uuid: ANN, pass: { season: '春', level: 1, xp: 0 } }]) {
  assert.deepEqual(await post(report([full, bad])), { status: 400, error: 'invalid_player', index: 1 });
}
assert.equal((await post(report({}))).error, 'invalid_players');
assert.equal((await post(report(Array(201).fill(full)))).error, 'invalid_players');
assert.equal((await post(report([{ ...full, note: 'x'.repeat(300000) }]))).error, 'too_large');
assert.equal(stored(), 0);

// Only players with a verified link are kept; capitals in either place match. A typed name (0015) is no link.
db.exec(`INSERT INTO player_links VALUES ('ann','${ANN.toUpperCase()}','Ann','2026','2026')`);
const first = report([{ ...full, uuid: ANN.toUpperCase(), extra: 'left out' }, { uuid: BOB, beans: 1 }], now - 20);
assert.equal((await post(first)).ok, true);
assert.equal((await post(first)).error, 'already_received');
assert.deepEqual(db.prepare('SELECT minecraft_uuid FROM player_stats').all().map(row => row.minecraft_uuid), [ANN]);
const mine = await read('ann');
assert.deepEqual([mine.minecraft.name, mine.stats], ['Ann', { beans: 12.5, playtime_minutes: 90, pass: full.pass }]);
assert.equal(mine.synced_at, new Date((now - 20) * 1000).toISOString());
assert.deepEqual([(await read('bob')).minecraft, (await read('bob')).stats], [null, null], 'nobody sees what is not theirs');

// An older report that arrives late changes nothing; a report without players still counts as contact.
await post(report([{ uuid: ANN, beans: 1 }], now - 60));
assert.equal((await read('ann')).stats.beans, 12.5);
await post(report([{ uuid: ANN, beans: 0 }], now - 10));
assert.deepEqual((await read('ann')).stats, { beans: 0 });
await post(report([]));
assert.equal((await read('ann')).synced_at, new Date(now * 1000).toISOString());

// Old signatures go, and the newest stays however long the plugin has been silent.
db.exec('DELETE FROM bridge_requests');
db.exec("INSERT INTO bridge_requests VALUES ('old',1000000000)");
assert.equal((await read('ann')).synced_at, '2001-09-09T01:46:40.000Z');
await post(report([], now - 1));
assert.equal(stored(), 1);
console.log('bridge: PASS');
