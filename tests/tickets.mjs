// Support tickets: only the member and officials read them; one open ticket each; limits, clocks and files are the server's.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as mine from '../functions/api/resident/support.js';
import { onRequestGet as file } from '../functions/api/resident/support/[file].js';
import * as staff from '../functions/api/admin/tickets.js';
import { onRequestPost as setFeature } from '../functions/api/admin/features.js';

const db = new DatabaseSync(':memory:');
const migrate = name => db.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'));
['0001_community', '0002_content', '0004_admin', '0009_featured_and_flags', '0010_news', '0011_forum_gallery', '0012_resident'].forEach(migrate);
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    const bind = values => ({
      first: async () => statement.get(...values) || null,
      all: async () => ({ results: statement.all(...values) }),
      run: async () => ({ meta: { changes: statement.run(...values).changes } })
    });
    return { ...bind([]), bind: (...values) => bind(values) };
  },
  async batch(statements) { // one transaction, like D1
    db.exec('BEGIN');
    try { for (const statement of statements) await statement.run(); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
};
const objects = new Map();
const env = {
  DB, SESSION_SECRET: 'test', DISCORD_GUILD_ID: '1',
  GALLERY_MEDIA: {
    put: async (key, body) => { objects.set(key, await new Response(body).text()); },
    get: async (key, { range } = {}) => objects.has(key) ? { body: objects.get(key).slice(range?.offset || 0, range ? range.offset + range.length : undefined), range } : null,
    delete: async keys => keys.forEach(key => objects.delete(key))
  }
};
const origin = 'https://teacafe.xyz', admin = '891516136464723998';
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
async function cookie(id) {
  const enc = new TextEncoder();
  const payload = b64url(enc.encode(JSON.stringify({ id, username: id, exp: Math.floor(Date.now() / 1000) + 3600 })));
  const key = await crypto.subtle.importKey('raw', enc.encode('test'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `teacafe_session=${payload}.${b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload))))}`;
}
const pings = [];
const answer = async (handler, id, init = {}, extra = {}) => {
  const waits = [];
  const response = await handler({ request: new Request(`${origin}/api${init.path || ''}`, { ...init, headers: { ...(id && { Cookie: await cookie(id) }), ...init.headers } }), env: extra.env || env, params: extra.params, waitUntil: work => waits.push(work) });
  await Promise.all(waits);
  return response;
};
const get = async (api, id, query = '') => { const response = await answer(api.onRequestGet, id, { path: '?' + query }); return { status: response.status, ...await response.json() }; };
const post = async (api, id, fields, { files = [], from = origin, more } = {}) => {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  for (const item of files) body.append('media', item);
  const response = await answer(api.onRequestPost, id, { method: 'POST', body, headers: { Origin: from } }, { env: more });
  return { status: response.status, ...await response.json() };
};
const png = (name = 'a.png') => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2])], name, { type: 'image/png' });
const mp4 = () => new File(['0000ftypisom'], 'a.mp4', { type: 'video/mp4' });
const days = n => new Date(Date.now() - n * 86400000).toISOString();
const join = (id, at) => db.prepare('INSERT INTO site_members (discord_id,username,first_login_at,last_login_at,guild_joined_at) VALUES (?,?,?,?,?)').run(id, id, '2026-01-01', '2026-01-01', at);
join('ann', days(30)); join('bob', days(30)); join('new', days(1)); join('out', null);
const ticket = { category: 'game', title: '方塊不見了', body: '早上還在' };

// Before 0013, and until an official opens it.
assert.equal((await get(mine, 'ann')).configured, false);
migrate('0013_tickets');
assert.deepEqual([(await get(mine, 'ann')).open, (await get(mine, admin)).open], [false, true]);
assert.equal((await post(mine, 'ann', ticket)).error, 'feature_paused');
await setFeature({ request: new Request(origin, { method: 'POST', headers: { Cookie: await cookie(admin) }, body: JSON.stringify({ feature: 'support', enabled: true }) }), env });
assert.equal((await get(mine, 'ann')).open, true);

// Who may write, and what.
assert.equal((await get(mine)).status, 401);
assert.equal((await post(mine, '', ticket)).status, 401);
assert.equal((await post(mine, 'ann', ticket, { from: 'https://evil.example' })).error, 'invalid_origin');
assert.equal((await post(mine, 'out', ticket)).error, 'membership_required');
for (const wrong of [{ category: 'toString' }, { title: ' ' }, { title: 'x'.repeat(101) }, { body: '' }, { body: 'x'.repeat(5001) }]) assert.equal((await post(mine, 'ann', { ...ticket, ...wrong })).error, 'invalid_message');
const tooMany = files => post(mine, 'ann', ticket, { files });
assert.equal((await tooMany(Array.from({ length: 10 }, () => png()))).error, 'too_many_files');
assert.equal((await tooMany([mp4(), png()])).error, 'too_many_files');
assert.equal((await tooMany([new File(['<svg>'], 'a.png', { type: 'image/png' })])).error, 'unsupported_media_type');
assert.equal((await tooMany([png(), new File(['0000ftyp', new Uint8Array(20 * 1024 * 1024)], 'b.mp4', { type: 'video/mp4' })])).status, 413);
assert.equal((await tooMany([new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47]), new Uint8Array(20 * 1024 * 1024)], 'b.png', { type: 'image/png' })])).error, 'files_too_large');
assert.equal(objects.size, 0, 'a refused ticket stores nothing');

// Opening one: Discord hears the number and the category, nothing the member wrote. A dead webhook changes nothing.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, { body }) => { pings.push(body); throw new Error('Discord is down'); };
const quiet = console.error; console.error = () => {};
const { id } = await post(mine, 'ann', ticket, { files: [png(), png()], more: { ...env, DISCORD_SUPPORT_WEBHOOK: 'https://discord.example' } });
console.error = quiet;
globalThis.fetch = realFetch;
assert.equal(JSON.parse(pings[0]).content, `新客服單 #${id}（遊戲問題）${origin}/admin?ticket=${id}`);
assert.equal(pings.length, 1);
assert.ok(!/方塊|早上|ann/.test(pings[0]));
assert.equal((await post(mine, 'ann', ticket)).error, 'open_ticket_exists');

// Only the member and officials read it, files included.
const [opened] = (await get(mine, 'ann')).tickets;
assert.deepEqual([opened.id, opened.status], [id, 'waiting_staff']);
assert.equal((await get(mine, 'bob')).tickets.length, 0);
assert.equal((await get(mine, 'bob', 'id=' + id)).error, 'ticket_not_found');
assert.equal((await get(mine, admin, 'id=' + id)).error, 'ticket_not_found', 'officials read through /admin');
assert.equal((await post(mine, 'bob', { ticket: id, body: 'x' })).error, 'ticket_not_found');
for (const who of ['', 'ann']) { assert.equal((await get(staff, who, 'id=' + id)).status, 403); assert.equal((await post(staff, who, { ticket: id, body: 'x' })).status, 403); }
assert.equal((await post(staff, admin, { ticket: id, body: 'x' }, { from: 'https://evil.example' })).error, 'invalid_origin');
const [first] = (await get(mine, 'ann', 'id=' + id)).messages;
assert.deepEqual([first.body, first.from_staff, first.files.length], ['早上還在', false, 2]);
const fileId = first.files[0].url.split('/').pop();
const see = async (who, headers) => answer(file, who, { headers }, { params: { file: fileId } });
assert.deepEqual([(await see('')).status, (await see('bob')).status, (await see('ann')).status, (await see(admin)).status], [401, 404, 200, 200]);
assert.equal((await see('ann')).headers.get('Cache-Control'), 'private, no-store');
assert.equal((await see('ann', { Range: 'bytes=0-1' })).headers.get('Content-Range'), 'bytes 0-1/6');

// The conversation: an answer notifies the member, who does not see which official wrote it.
const notices = () => db.prepare("SELECT type,href,count FROM notifications WHERE member_id='ann' ORDER BY created_at").all().map(row => ({ ...row }));
assert.equal((await post(staff, admin, { ticket: id })).error, 'invalid_message');
assert.equal((await post(staff, admin, { ticket: id, body: '查到了' })).status, 200);
assert.equal((await get(staff, admin, 'status=waiting_member')).tickets.length, 1);
assert.equal((await get(staff, admin, 'status=any')).error, 'invalid_status');
const talk = await get(mine, 'ann', 'id=' + id);
assert.deepEqual([talk.ticket.status, talk.messages[1].from_staff, 'author_name' in talk.messages[1]], ['waiting_member', true, false]);
assert.deepEqual(notices(), [{ type: 'ticket', href: `/resident/support?ticket=${id}`, count: 1 }]);
assert.equal((await post(mine, 'ann', { ticket: id }, { files: [png()] })).status, 200, 'a picture alone is an answer');
assert.equal((await get(mine, 'ann')).tickets[0].status, 'waiting_staff');

// Only officials close and reopen; a second open ticket is refused from both sides.
assert.equal((await post(mine, 'ann', { ticket: id, close: 1 })).error, 'invalid_message');
assert.equal((await get(mine, 'ann')).tickets[0].status, 'waiting_staff');
assert.equal((await post(staff, admin, { ticket: id, close: 1 })).status, 200);
await post(staff, admin, { ticket: id, close: 1 });
assert.deepEqual(notices().map(row => [row.type, row.count]), [['ticket', 1], ['ticket_closed', 1]]);
const kept = objects.size;
const refused = async (body, more) => assert.equal((await post(mine, 'ann', { ticket: id, body }, { files: [png()], more })).error, 'ticket_closed');
await refused('又不見了');
await post(staff, admin, { ticket: id, body: '重開' });
assert.equal((await post(mine, 'ann', { ticket: id, body: '又不見了' })).status, 200);
// Closed after the check but before the answer is stored: nothing is kept, and it stays closed.
await refused('太晚了', { ...env, GALLERY_MEDIA: { ...env.GALLERY_MEDIA, put: async (...file) => { await post(staff, admin, { ticket: id, close: 1 }); return env.GALLERY_MEDIA.put(...file); }, delete: keys => env.GALLERY_MEDIA.delete(keys) } });
assert.deepEqual([objects.size, (await get(mine, 'ann')).tickets[0].status], [kept, 'closed']);
const ready = async more => (await (await answer(staff.onRequestGet, admin, {}, { env: more })).json()).discord_ready;
assert.deepEqual([await ready(), await ready({ ...env, DISCORD_SUPPORT_WEBHOOK: 'https://discord.example' })], [false, true]);
const second = await post(mine, 'ann', { ...ticket, category: 'other' });
assert.equal(second.status, 201);
assert.equal((await post(mine, 'ann', { ticket: id, body: '再一次' })).error, 'ticket_closed');
const before = objects.size;
assert.equal((await post(staff, admin, { ticket: id, body: '再一次' }, { files: [png()] })).error, 'open_ticket_exists');
assert.equal(objects.size, before, 'its files are taken back');
assert.equal((await get(staff, admin, 'id=' + id)).messages.at(-1).body, '又不見了');

// Seven days without an answer closes; only the member's silence counts. Thirty days later the files go.
const status = ticketId => db.prepare('SELECT status FROM tickets WHERE id=?').get(ticketId).status;
db.prepare('UPDATE tickets SET updated_at=? WHERE id=?').run(days(8), second.id);
await get(mine, 'bob');
assert.equal(status(second.id), 'waiting_staff');
db.prepare("UPDATE tickets SET status='waiting_member' WHERE id=?").run(second.id);
await get(staff, admin);
assert.equal(status(second.id), 'closed');
assert.equal(db.prepare('SELECT closed_at FROM tickets WHERE id=?').get(second.id).closed_at.slice(0, 16), days(1).slice(0, 16));
db.prepare('UPDATE tickets SET closed_at=? WHERE id=?').run(days(29), id);
await get(staff, admin);
assert.equal(objects.size, 3);
db.prepare('UPDATE tickets SET closed_at=? WHERE id=?').run(days(31), id);
await get(staff, admin);
assert.equal(objects.size, 0);
assert.equal((await get(mine, 'ann', 'id=' + id)).messages[0].files[0].url, null);
assert.equal((await see('ann')).status, 404);

// Three messages in the first three days, across tickets, until an official agrees.
const fresh = await post(mine, 'new', ticket);
await post(mine, 'new', { ticket: fresh.id, body: '2' });
assert.equal((await get(staff, admin, 'id=' + fresh.id)).needs_approval, false);
await post(mine, 'new', { ticket: fresh.id, body: '3' });
assert.equal((await post(mine, 'new', { ticket: fresh.id, body: '4' })).error, 'approval_required');
await post(staff, admin, { ticket: fresh.id, close: 1 });
assert.equal((await post(mine, 'new', ticket)).error, 'approval_required');
assert.equal((await get(staff, admin, 'id=' + fresh.id)).needs_approval, true);
await post(staff, admin, { ticket: fresh.id, approve: 1 });
assert.equal((await get(staff, admin, 'id=' + fresh.id)).needs_approval, false);
assert.equal((await post(mine, 'new', ticket)).status, 201);

// Twenty messages an hour, five tickets a day.
for (let i = 0; i < 5; i++) { const { id: next } = await post(mine, 'bob', ticket); await post(staff, admin, { ticket: next, close: 1 }); }
assert.equal((await post(mine, 'bob', ticket)).error, 'ticket_rate_limited');
const last = (await get(mine, 'bob')).tickets[0].id;
await post(staff, admin, { ticket: last, body: '重開' });
for (let i = 0; i < 15; i++) assert.equal((await post(mine, 'bob', { ticket: last, body: String(i) })).status, 200);
assert.equal((await post(mine, 'bob', { ticket: last, body: 'x' })).error, 'ticket_rate_limited');

// Pages of twenty.
for (let i = 0; i < 21; i++) db.prepare("INSERT INTO tickets (member_id,member_username,category,title,status,created_at,updated_at,closed_at) VALUES ('dan','dan','other','x','closed','2026-12-01','2026-12-01','2099')").run();
const page = await get(mine, 'dan');
const rest = await get(mine, 'dan', new URLSearchParams({ cursor: page.next_cursor }));
assert.equal(new Set([...page.tickets, ...rest.tickets].map(row => row.id)).size, 21);

// Both pages name every category, and nothing typed becomes markup.
const { TICKET_CATEGORIES } = await import('../functions/_lib/tickets.js');
const read = path => readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8');
for (const script of ['resident', 'admin-tickets']) {
  const source = read(`assets/js/${script}.js`);
  for (const [key, label] of Object.entries(TICKET_CATEGORIES)) assert.ok(source.includes(`${key}: '${label}'`), `${script}: ${label}`);
  assert.ok(!source.includes('innerHTML'));
}
console.log('tickets: PASS');
