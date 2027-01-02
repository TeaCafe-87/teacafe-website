/* TeaCafe opening gate. Loaded as a blocking script at the very top of <body>, before the intro
 * markup paints, so the decision never arrives mid-animation (the old cause of glitchy intros).
 *
 *   intro-skip  no intro: hidden before the first frame
 *   intro-play  pages without a scene: lines retract, the seal ring erases with them, the doors open
 *   intro-wait  pages that open on a scene (SCENES): a loader that holds until the scene can be shown;
 *               the seal ring fills (teaIntro.progress), then teaIntro.go() plays the opening.
 *               go() is called by the window's load event, or earlier by the page's own script.
 *   intro-cover added to intro-wait when the opening itself is not due: plain paper over the same
 *               wait (the seal only appears if it takes long), then it fades out
 *
 * The opening plays once per tab (sessionStorage), never for a shared link that lands on an
 * anchor or entry (#...), and can be turned off in settings; a new opening version still plays
 * once. It also applies the site theme (day/night) and the motion setting on every page before the first paint, so night
 * visitors never see a flash of the day palette. */
(function () {
  'use strict';
  var body = document.body, root = document.documentElement;
  var VERSION = 'tea-cinematic-2026-11-v3';
  var get = function (store, key) { try { return window[store].getItem(key); } catch (e) { return null; } };
  var put = function (store, key, value) { try { window[store].setItem(key, value); } catch (e) { /* private mode */ } };
  var SCENES = ['ink-home', 'about-page', 'rules-page', 'wiki-page', 'market-page', 'supporters-page', 'careers-page'];
  var home = body.classList.contains('ink-home');
  var scene = SCENES.some(function (name) { return body.classList.contains(name); }) && !body.classList.contains('commands-page');

  // Same rule as app.js and home-journey.js: a saved choice wins, else Taipei 18:00-06:00.
  var pref = get('localStorage', 'teacafe-theme') || 'auto';
  var hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  body.classList.toggle('theme-night', pref === 'night' || (pref === 'auto' && (hour >= 18 || hour < 6)));

  // 動態效果 off in settings: every page and script reads this attribute.
  if (get('localStorage', 'teacafe-motion') === 'reduced') root.dataset.motion = 'reduced';
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  var seen = get('localStorage', 'teacafe-intro-seen-version') === VERSION;
  var enabled = get('localStorage', 'teacafe-intro-enabled') !== 'false';
  var playedThisSession = get('sessionStorage', 'teacafe-intro-session-version') === VERSION;
  var admin = body.classList.contains('moderation-page');
  var deepLink = location.hash.length > 1 || (body.classList.contains('wiki-page') && !body.classList.contains('commands-page') && /^\/wiki\/./.test(location.pathname));
  // A tab that lands on a shared link has started mid-site: no opening later in that tab either.
  if (deepLink) put('sessionStorage', 'teacafe-intro-session-version', VERSION);
  var play = !admin && !deepLink && !playedThisSession && (enabled || !seen) && (home || !reduced);
  body.classList.add(scene ? 'intro-wait' : play ? 'intro-play' : 'intro-skip');
  if (scene && !play) body.classList.add('intro-cover');
  if (scene || play) body.classList.add('site-intro-pending');

  var done = false, going = false;
  function finish(played) {
    if (done) return;
    done = true;
    if (played) {
      put('localStorage', 'teacafe-intro-seen-version', VERSION);
      put('sessionStorage', 'teacafe-intro-session-version', VERSION);
    }
    var intro = document.querySelector('.site-intro');
    if (intro && scene && !play) { intro.classList.add('is-lifting'); setTimeout(function () { intro.remove(); }, 400); }
    else if (intro) intro.remove();
    body.classList.remove('site-intro-pending', 'intro-wait');
    window.teaIntro.done = true;
    window.dispatchEvent(new CustomEvent('teacafe-intro-finished', { detail: { played: played } }));
  }
  function go() {
    if (done || going || !scene) return;
    going = true;
    if (!play) { finish(false); return; }
    progress(1);
    setTimeout(function () { // let the ring visibly close first
      body.classList.remove('intro-wait');
      body.classList.add('intro-play');
      setTimeout(function () { finish(true); }, 4500); // the opening lasts 3.15s; never leave it hanging
    }, 450);
  }

  var filled = 0;
  function progress(p) {
    filled = Math.max(filled, Math.min(1, p));
    root.style.setProperty('--intro-progress', String(filled));
  }
  // The ring keeps creeping between real steps, so a wait never looks frozen.
  function creep() {
    if (done || going) return;
    progress(filled + (0.92 - filled) * 0.1);
    setTimeout(creep, 250);
  }

  window.teaIntro = {
    done: false,
    progress: progress,
    go: go,
  };
  document.addEventListener('animationend', function (event) {
    if (event.animationName === 'tea-intro-finish') finish(true);
  }, true);

  if (scene) {
    creep();
    // load waits for the pictures and first film frames the page's scripts asked for, also when they fail.
    window.addEventListener('load', go);
    if (!play) setTimeout(function () { if (!done) body.classList.add('intro-slow'); }, 350);
    // Safety net: a stalled film must never trap the visitor behind the loader.
    setTimeout(go, play ? 9000 : 5000);
  } else if (!play) document.addEventListener('DOMContentLoaded', function () { finish(false); });
  if (play) setTimeout(function () { finish(true); }, scene ? 15000 : 6000);
})();
