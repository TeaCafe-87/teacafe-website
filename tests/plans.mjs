// Season card, support and orders: nothing can be bought, only officials make test orders, and the server decides price and limits.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet as plans } from '../functions/api/plans.js';
import * as orders from '../functions/api/resident/orders.js';
import * as desk from '../functions/api/admin/orders.js';
import { SEASON_PRICE, STORE_FEE, SUPPORT_MAX, TERMS_VERSION } from '../functions/_lib/orders.js';

const db = new DatabaseSync(':memory:');
const migrate = file => db.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'));
['0001_community', '0002_content', '0004_admin', '0011_forum_gallery'].forEach(file => { if (file === '0011_forum_gallery') ['0008_community_reactions', '0009_featured_and_flags', '0010_news'].forEach(migrate); migrate(file); });
const DB = {
  prepare(sql) {
    const bind = values => ({
      first: async () => db.prepare(sql).get(...values) || null,
      all: async () => ({ results: db.prepare(sql).all(...values) }),
      run: async () => ({ meta: { changes: db.prepare(sql).run(...values).changes } })
    });
    return { ...bind([]), bind: (...values) => bind(values) };
  },
  async batch(statements) { // all or nothing, like D1
    db.exec('BEGIN');
    try { const results = []; for (const statement of statements) results.push(await statement.run()); db.exec('COMMIT'); return results; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
};
const env = { DB, SESSION_SECRET: 'test' };
const origin = 'https://teacafe.xyz';
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
async function cookie(id) {
  const payload = b64url(enc.encode(JSON.stringify({ id, username: id, exp: Math.floor(Date.now() / 1000) + 3600 })));
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `teacafe_session=${payload}.${b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload))))}`;
}
const call = async (handler, id, { body, from = origin, query = '' } = {}) => {
  const headers = { ...(body && { Origin: from }), ...(id && { Cookie: await cookie(id) }) };
  const response = await handler({ request: new Request(`${origin}/api?${query}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) }), env });
  return { status: response.status, ...(await response.json()) };
};
const admin = '891516136464723998', admin2 = '969660268265226251';
const season = (start, end) => { db.exec('DELETE FROM pass_seasons'); db.prepare("INSERT INTO pass_seasons VALUES ('s1','第一季',?,?,1000,30,1,'2026')").run(start, end); };
const past = '2020-01-01T00:00:00.000Z', future = '2999-01-01T00:00:00.000Z';

// Everyone sees the price; only the season under way is shown; only officials are testers.
assert.deepEqual(await call(plans), { status: 200, configured: true, price: 250, store_fee: 20, season: null });
season(future, null); assert.equal((await call(plans)).season, null, 'not started');
season(past, past); assert.equal((await call(plans)).season, null, 'over');
season(past, null); assert.equal((await call(plans)).season.title, '第一季');
assert.equal((await call(plans, 'ann')).tester, undefined);
assert.deepEqual((await call(plans, admin)).tester, true);

// Before 0014.
assert.equal((await call(orders.onRequestGet, 'ann')).configured, false);
const agreed = { order: true, age: true, terms: true };
const buy = (id, more, extra) => call(orders.onRequestPost, id, { body: { plan: 'season', player: ' TeaFan ', pay_method: 'card', agreed, ...more }, ...extra });
season(past, future);
assert.equal((await buy(admin)).error, 'migration_required');
migrate('0014_store');

// Players cannot order, whatever they send.
assert.equal((await buy()).status, 401);
assert.equal((await buy('ann')).error, 'purchase_closed');
assert.equal((await buy(admin, {}, { from: 'https://evil.example' })).error, 'invalid_origin');
assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0);

// Every box, a known plan and way to pay, a sensible amount.
for (const name of Object.keys(agreed)) assert.equal((await buy(admin, { agreed: { ...agreed, [name]: false } })).error, 'terms_not_agreed');
assert.equal((await buy(admin, { plan: 'beans' })).error, 'invalid_plan');
assert.equal((await buy(admin, { pay_method: 'cash' })).error, 'invalid_pay_method');
for (const amount of [undefined, 0, -5, 1.5, '100', SUPPORT_MAX + 1]) assert.equal((await buy(admin, { plan: 'support', amount })).error, 'invalid_amount');
for (const player of [undefined, '', 'ab', 'a b c', '茶友茶友', '<b>tea</b>', 'a'.repeat(17), 12345]) assert.equal((await buy(admin, { player })).error, 'invalid_player');
season(past, null);
assert.equal((await buy(admin)).error, 'season_not_ready');
season(past, future);

// The server's price, version and test mark; one season card each, support as often as wanted.
db.exec("INSERT INTO player_links VALUES ('891516136464723998','uuid-1','Tea','2026','2026')");
const first = await buy(admin, { amount: 1, is_test: 0, status: 'paid', terms_version: 'mine' });
assert.equal(first.status, 201);
assert.match(first.id, /^TC\d{6}-[0-9A-F]{8}$/);
const row = db.prepare('SELECT * FROM orders WHERE id=?').get(first.id);
assert.deepEqual([row.amount, row.status, row.is_test, row.terms_version, row.season_title, row.minecraft_name], [SEASON_PRICE, 'pending', 1, TERMS_VERSION, '第一季', 'TeaFan'], 'the typed name, not the linked one');
assert.equal((await buy(admin)).error, 'already_ordered');
assert.equal((await buy(admin2, { pay_method: 'store', player: '.Bedrock_1' })).status, 201);
for (let i = 0; i < 2; i++) assert.equal((await buy(admin, { plan: 'support', amount: 100, pay_method: 'store' })).status, 201);
assert.equal(db.prepare('SELECT COUNT(*) n FROM order_events').get().n, 4, 'a refused order leaves no trace');

// Test orders are only at the desk, where officials alone cancel them.
assert.equal((await call(orders.onRequestGet, admin)).orders.length, 0);
assert.equal((await call(desk.onRequestGet, 'ann')).status, 403);
assert.deepEqual((await call(desk.onRequestGet, admin)).orders.map(order => [order.plan, order.pay_method, order.amount, order.fee].join()).sort(),
  ['season,card,250,0', 'season,store,270,20', 'support,store,120,20', 'support,store,120,20'], 'paying at a store costs the fee on top');
assert.equal((await call(desk.onRequestPost, 'ann', { body: { id: first.id } })).status, 403);
assert.equal((await call(desk.onRequestPost, admin, { body: { id: first.id }, from: 'https://evil.example' })).error, 'invalid_origin');
assert.equal((await call(desk.onRequestPost, admin, { body: { id: first.id } })).ok, true);
assert.equal((await call(desk.onRequestPost, admin, { body: { id: first.id } })).error, 'order_not_open');
assert.deepEqual(db.prepare('SELECT status FROM order_events WHERE order_id=? ORDER BY id').all(first.id).map(event => event.status), ['pending', 'cancelled']);
assert.equal((await buy(admin)).status, 201, 'a cancelled one makes room');

// Real orders, as a payment provider would leave them: owners see their own, late store codes are cancelled, the desk cannot touch them.
const real = db.prepare("INSERT INTO orders (id,member_id,plan,season_id,season_title,amount,status,pay_method,pay_code,pay_deadline,terms_version,agreed_at,created_at,updated_at) VALUES (?,?,'season',?,'第一季',250,'pending','store','123',?,'v','2026',?,'2026')");
real.run('late', 'ann', 's1', past, '2026-12-01');
real.run('open', 'ann', 's0', future, '2026-12-02');
real.run('other', 'bob', 's1', future, '2026-12-03');
assert.deepEqual((await call(orders.onRequestGet, 'ann')).orders.map(order => [order.id, order.status]), [['open', 'pending'], ['late', 'cancelled']]);
assert.equal(db.prepare("SELECT actor FROM order_events WHERE order_id='late'").get().actor, 'system');
assert.equal((await call(desk.onRequestPost, admin, { body: { id: 'open' } })).error, 'order_not_open');
assert.throws(() => real.run('twice', 'ann', 's0', future, '2026'), /UNIQUE/);
for (let i = 0; i < 20; i++) real.run(`p${i}`, 'ann', `x${i}`, future, '2026-11-01');
const page = await call(orders.onRequestGet, 'ann');
const rest = await call(orders.onRequestGet, 'ann', { query: new URLSearchParams({ cursor: page.next_cursor }) });
assert.deepEqual([page.orders.length, rest.orders.length, rest.next_cursor], [20, 2, null]);

// The page: the server's price, no field for a card number, nothing written as markup; the terms version is the published one.
const read = path => readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8');
assert.ok(read('plans.html').includes(`<b>${SEASON_PRICE}</b>`));
assert.ok(read('plans.html').includes(`每筆加收 NT$${STORE_FEE} 手續費`));
assert.match(read('plans.html'), /還沒有開放購買/);
assert.ok(!/<(input|form|button)\b/.test(read('plans.html').split('<main')[1].split('</main>')[0]), 'nothing to press before the server says who is asking');
assert.ok(!/innerHTML|cc-number|card_number/.test(read('assets/js/plans.js')));
assert.equal(read('legal.html').match(/id="terms-title"[\s\S]*?datetime="([^"]+)"/)[1], TERMS_VERSION);
assert.match(read('sitemap.xml'), /teacafe\.xyz\/plans</);
console.log('plans: PASS');
