// Plays the server plugin: signs one report and sends it to a local site. Shows the exact format the real plugin must use.
//   BRIDGE_SECRET=<secret> node tools/fake-bridge.mjs <minecraft-uuid> [http://127.0.0.1:8788]
import { createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function signedReport(secret, players, time = Math.floor(Date.now() / 1000)) {
  const body = JSON.stringify({ players });
  const signature = createHmac('sha256', secret).update(`${time}.${body}`).digest('hex');
  return { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bridge-Time': String(time), 'X-Bridge-Signature': signature }, body };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [uuid, site = 'http://127.0.0.1:8788'] = process.argv.slice(2);
  // Made-up numbers must never reach the real site.
  if (!['localhost', '127.0.0.1'].includes(new URL(site).hostname)) throw new Error('fake-bridge only talks to this computer');
  if (!uuid || !process.env.BRIDGE_SECRET) throw new Error('usage: BRIDGE_SECRET=<secret> node tools/fake-bridge.mjs <minecraft-uuid> [local site]');
  const players = [{ uuid, beans: 1280.5, playtime_minutes: 754, pass: { season: '測試季', level: 12, xp: 340, xp_needed: 500 } }];
  const response = await fetch(new URL('/api/bridge/sync', site), signedReport(process.env.BRIDGE_SECRET, players));
  console.log(response.status, await response.text());
}
