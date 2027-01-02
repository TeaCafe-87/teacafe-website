/* Opening of the encyclopedia (docs/scenes/wiki-book/README.md): the book on the desk opens, its leaves run to
 * the middle, and we move into the page until the page is the page you read. Starts on the first scroll or
 * click, or by itself after a moment. A click during it, 略過動畫, or a link to an entry goes straight to the text.
 *
 * The film never moves the camera; the move is one perspective transform. The book's page (BOOK, in film pixels)
 * travels to the window's rectangle; the film and the real reading page both follow the same four corners.
 * Loaded right after its markup, before the reading page, so that page never flashes first. */
(() => {
  'use strict';
  const root = document.documentElement, stage = document.querySelector('[data-wiki-opening]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  if (!stage || location.hash.length > 1 || /^\/wiki\/./.test(location.pathname) || reduced || navigator.connection?.saveData) return;
  const FILM = '/assets/scenes/wiki-book/flip.mp4?v=20261230', W0 = 1920, H0 = 1080;
  const BOOK = [[305, 645], [1160, 647], [1216, 918], [120, 918]], RIGHT = [[728, 646], [1160, 647], [1216, 918], [673, 918]];
  const LABEL = [[799, 664], [857, 664], [847, 792], [779, 792]];   // the paper label on the closed cover
  const IDLE = 400, ZOOM_AT = 3.2, ZOOM = 1700, STALL = 2500;      // ZOOM_AT: seconds of film before the pages settle flat
  const scene = stage.querySelector('.wiki-scene'), video = stage.querySelector('video');
  let book = null, phase = 'closed', e = 0, from = null, to = null, idle = 0;
  stage.hidden = false;
  root.classList.add('wiki-opening-on');

  /* ---- the transform that carries four corners onto four others ---- */
  const square = ([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) => {     // unit square -> quad, row by row
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const d = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / d, h = (dx1 * dy3 - dx3 * dy1) / d;
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  };
  const inverse = ([a, b, c, d, f, g, h, i, j]) => [f * j - g * i, c * i - b * j, b * g - c * f, g * h - d * j, a * j - c * h, c * d - a * g, d * i - f * h, b * h - a * i, a * f - b * d];
  const times = (m, n) => m.map((_, i) => [0, 1, 2].reduce((sum, k) => sum + m[i - i % 3 + k] * n[k * 3 + i % 3], 0));
  const carry = (src, dst) => {
    const m = times(square(dst), inverse(square(src))).map((v, _, all) => v / all[8]);
    return `matrix3d(${[m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, 1].join()})`;
  };
  const rect = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];

  /* ---- layout ---- */
  function measure() {
    const W = stage.clientWidth, H = stage.clientHeight;
    // One column of text: a single leaf fills the window, and the camera stays on the right half of the book.
    const single = book && getComputedStyle(book).gridTemplateColumns.trim().split(/\s+/).length < 2;
    // A tall window shows the whole closed book; the picture then ends above it and fades into the wall.
    const s = Math.max(W / W0, Math.min(H / H0, W / 640)), focus = W < s * 1500 ? (single ? 970 : 700) : W0 / 2;
    const x = Math.min(0, Math.max(W - W0 * s, W / 2 - focus * s)), y = H - H0 * s;
    const page = single ? RIGHT : BOOK, h = single ? Math.max(H, W * 4 / 3) : H;
    from = page.map(([px, py]) => [x + px * s, y + py * s]); to = rect(W, h);
    stage.classList.toggle('is-tall', y > 1);
    stage.style.setProperty('--wall-x', `${Math.min(W - 60, Math.max(60, x + 960 * s))}px`);
    const wall = (y + 528 * s - 72) / 5.4;                           // the title fits between the topbar and the window sill
    stage.style.setProperty('--wall-size', `${wall < 22 ? 0 : Math.min(78, wall)}px`);
    if (book) { book.style.height = `${h}px`; book.flat = to; }
    scene.page = page;
    draw();
  }
  const ramp = (a, b, t) => { const v = Math.min(1, Math.max(0, (t - a) / (b - a))); return v * v * (3 - 2 * v); };
  function draw(t = 0) {
    const now = from.map(([x, y], i) => [x + (to[i][0] - x) * e, y + (to[i][1] - y) * e]);
    scene.style.transform = carry(scene.page, now);
    if (!book) return;
    book.style.transform = carry(book.flat, now);
    book.style.opacity = ramp(.14, .5, t);
    book.style.visibility = t > .1 ? 'visible' : 'hidden';
    book.style.setProperty('--wiki-ink', ramp(.42, .85, t));
    book.style.setProperty('--wiki-lit', 1 - ramp(.36, .82, t));
  }

  /* ---- the film, then the move into the page ---- */
  function play() {
    if (phase !== 'closed' || !book) return;
    clearTimeout(idle); phase = 'turning'; stage.classList.add('is-turning');
    let last = -1, moved = performance.now();
    const watch = (now) => {
      if (phase !== 'turning') return;
      if (video.currentTime !== last) { last = video.currentTime; moved = now; }
      if (last >= ZOOM_AT || video.ended) return zoom();
      if (now - moved > STALL && !document.hidden) return finish();  // the film cannot play here
      if (document.hidden) moved = now;
      requestAnimationFrame(watch);
    };
    video.play().then(() => requestAnimationFrame(watch), () => finish());
  }
  function zoom() {
    phase = 'zoom'; stage.querySelector('.wiki-skip').hidden = true;
    const start = performance.now();
    const step = (now) => {
      if (phase !== 'zoom') return;
      const t = Math.min(1, Math.max(0, (now - start) / ZOOM));
      e = t * t * t * (t * (6 * t - 15) + 10); draw(t);
      if (t < 1) requestAnimationFrame(step); else finish(false);
    };
    requestAnimationFrame(step);
  }
  function finish(fade = true) {
    if (phase === 'read') return;
    clearTimeout(idle); phase = 'read';
    book?.removeAttribute('style');
    root.classList.remove('wiki-opening-on');
    const close = () => { stage.remove(); video.pause(); video.removeAttribute('src'); video.load(); };
    if (fade && book) book.animate([{ opacity: 0 }, { opacity: 1 }], 350).finished.then(close, close); else close();
  }
  window.TeaWikiOpening = { finish, phase: () => phase };

  /* ---- starting ---- */
  const menuOpen = () => document.querySelector('dialog[open], [data-frame-open]');
  // The window holds still until there is something to read, so the first scroll is spent on the book.
  const hold = (event) => { if (phase === 'read' || menuOpen()) return; if (event.cancelable) event.preventDefault(); play(); };
  stage.addEventListener('wheel', hold, { passive: false }); stage.addEventListener('touchmove', hold, { passive: false });
  stage.addEventListener('click', (event) => {
    if (event.target.closest('.wiki-skip')) { finish(); document.querySelector('#wiki-reader-main h2')?.focus({ preventScroll: true }); }
    else if (phase === 'closed') play(); else finish();
  });
  addEventListener('keydown', (event) => {
    if (phase === 'read' || menuOpen() || event.target !== document.body || !['ArrowDown', 'PageDown', 'End', ' ', 'Enter'].includes(event.key)) return;
    event.preventDefault(); if (phase === 'closed') play(); else finish();
  });
  addEventListener('resize', () => { if (phase !== 'read') measure(); });

  measure();
  addEventListener('DOMContentLoaded', () => {
    if (phase === 'read') return;
    book = document.getElementById('wiki-reader');
    const title = book.querySelector('h1').textContent;
    const label = stage.querySelector('.wiki-label'); label.textContent = title; label.style.transform = carry(rect(60, 130), LABEL);
    stage.querySelector('.wiki-wall-title').textContent = title;
    measure();
    video.preload = 'auto'; video.src = FILM;
    const ready = new Promise((done) => { video.addEventListener('canplay', done, { once: true }); video.addEventListener('error', done, { once: true }); });
    const intro = new Promise((done) => { if (!window.teaIntro || window.teaIntro.done) done(); else addEventListener('teacafe-intro-finished', done, { once: true }); });
    const wait = () => {
      if (phase !== 'closed') return;
      if (document.hidden) { document.addEventListener('visibilitychange', wait, { once: true }); return; }
      idle = setTimeout(() => (menuOpen() || document.hidden ? wait() : play()), IDLE);
    };
    Promise.all([intro, Promise.race([ready, new Promise((done) => setTimeout(done, 6000))])]).then(wait);
  });
})();
