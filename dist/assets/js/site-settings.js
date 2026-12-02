/* TeaCafe site settings: one store for every page (home, rules, news, ...).
 * Loaded as a blocking script at the top of <body>, before intro-gate.js.
 *
 *   TeaSettings.get(name)            string | null      (names below; values stay strings)
 *   TeaSettings.set(name, value)     saves, fires `teacafe-settings` {name, value} (+ `teacafe-theme`)
 *   TeaSettings.all()                { name: value } of everything saved
 *   TeaSettings.night()              day/night now: the saved choice, else Taipei 18:00-06:00
 *   TeaSettings.sync()               signed-in visitors: pull their saved settings from /api/settings
 *                                    (Cloudflare D1, migrations/0010) and push changes back
 *
 * The browser copy (localStorage, same keys as before) is always the working copy, so the site works
 * without an account or a database; the server copy only follows a signed-in visitor across devices.
 */
(() => {
  'use strict';
  const KEYS = {
    theme: 'teacafe-theme',              // auto | day | night
    musicOn: 'teacafe-music-on',         // true | false
    musicVol: 'teacafe-music-vol',       // 0-100
    textSize: 'teacafe-text-size',       // normal | 125 | 150 | 200
    fontStyle: 'teacafe-font-style',     // normal | pixel
    intro: 'teacafe-intro-enabled',      // true | false
  };
  const get = (name) => { try { return localStorage.getItem(KEYS[name]); } catch { return null; } };
  const put = (name, value) => { try { localStorage.setItem(KEYS[name], String(value)); } catch { /* private mode */ } };
  const emit = (name, value) => {
    dispatchEvent(new CustomEvent('teacafe-settings', { detail: { name, value } }));
    if (name === 'theme') dispatchEvent(new Event('teacafe-theme'));
  };
  const all = () => Object.fromEntries(Object.keys(KEYS).map((n) => [n, get(n)]).filter(([, v]) => v !== null));

  let synced = false, pushTimer = 0;
  function push() {
    if (!synced) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: all() }) }).catch(() => {});
    }, 800);
  }

  function set(name, value) {
    if (!(name in KEYS)) return;
    value = String(value);
    if (get(name) === value) return;
    put(name, value);
    emit(name, value);
    push();
  }

  // shortcut: the server copy wins once per page load (last device to save wins); per-key timestamps
  // if two devices ever need to edit at the same time.
  async function sync() {
    if (synced) return;
    try {
      const res = await fetch('/api/settings', { headers: { Accept: 'application/json' } });
      if (!res.ok) return;                 // 401 signed out, 503 no database yet: browser copy only
      const { settings } = await res.json();
      synced = true;
      if (!settings) { push(); return; }   // first visit with an account: upload this browser's copy
      for (const [name, value] of Object.entries(settings)) {
        if (name in KEYS && typeof value === 'string' && get(name) !== value) { put(name, value); emit(name, value); }
      }
    } catch { /* offline */ }
  }

  function night() {
    const pref = get('theme') || 'auto';
    if (pref === 'day' || pref === 'night') return pref === 'night';
    const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    return h >= 18 || h < 6;
  }

  window.TeaSettings = { get, set, all, night, sync, keys: Object.keys(KEYS) };
})();
