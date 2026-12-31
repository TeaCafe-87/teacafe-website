/* Rules page scene (rules-screen.css): room -> flat -> twelve leaves turn -> read.
 * The change starts on the first scroll or click, or after three idle seconds, whichever is first.
 * The rules stay ordinary list items: site-copy-public.js can edit them and screen readers read them. */
(() => {
  'use strict';
  const stage = document.querySelector('[data-rules-stage]');
  if (!stage) return;
  const root = document.documentElement, body = document.body;
  const lake = stage.querySelector('[data-rules-lake]'), moon = stage.querySelector('[data-rules-moon]'), petals = stage.querySelector('[data-rules-petals]'), heading = stage.querySelector('.rules-heading');
  const items = [...stage.querySelectorAll('.rule-list > li')];
  const FOLD = [34, -46, 52, -30, 44, -58, 38, -34, 55, -42, 30, -50]; // hinge angles in the room, uneven on purpose
  const IDLE = 3000, FLATTEN = 1950, STAGGER = 125, TURN = 860;
  const night = () => body.classList.contains('theme-night');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';

  for (const li of items) {
    const card = document.createElement('div'), front = document.createElement('div'), back = document.createElement('div');
    card.className = 'rule-card'; front.className = 'rule-front'; front.innerHTML = '<i class="rule-art"></i>'; back.className = 'rule-back';
    back.append(...li.childNodes); card.append(front, back); li.append(card); li.tabIndex = 0;
  }

  let phase = 'room', opened = -1, aim = null, timers = [], G = null;

  /* ---- layout ---- */
  const words = (li, tag) => li.querySelector(tag).textContent.trim();
  // A column ends where the text says so (<br>); a line taller than the leaf breaks after punctuation or at a <wbr>.
  // Upright Latin letters take a little more room than a Chinese character.
  const long = (t) => t.length + (t.match(/[!-~]/g) || []).length * .2;
  const columns = (li, room) => [...li.querySelector('span').childNodes].map((n) => ({ BR: '\n', WBR: '\u200b' }[n.nodeName] || n.textContent)).join('').split('\n').flatMap((line) => {
    const out = [0];
    for (const part of line.trim().match(/[^、，。；：！？\u200b]+[、，。；：！？]*/g) || []) {
      if (out[out.length - 1] && out[out.length - 1] + long(part) > room) out.push(0);
      out[out.length - 1] += long(part);
      for (let n; (n = out[out.length - 1]) > room;) { out[out.length - 1] = room; out.push(n - room); }
    }
    return out;
  });
  // One row of twelve needs a wide window. `air` is the least width of a closed leaf, in title letters,
  // while another one is open; `low` is the least height of a row.
  const WIDE = { per: 12, y: 26, foot: 34, side: 128, gap: 0, name: 25, text: 18, line: 2.1, head: 82, inset: 34, low: 0, air: 2.2 };
  const ROWS = { per: 6, y: 26, foot: 34, side: 128, gap: 12, name: 21, text: 16, line: 1.95, head: 64, inset: 18, low: 230, air: 1.8 };
  const PHONE = { per: 6, y: 78, foot: 24, side: 0, gap: 12, name: 18, text: 15, line: 1.5, head: 44, inset: 16, low: 336, high: 352, air: 1.55 };
  function measure() {
    const W = stage.clientWidth, scale = parseFloat(getComputedStyle(root).getPropertyValue('--text-scale')) || 1;
    const portrait = W / innerHeight <= .75 || W <= 760, fits = innerHeight >= 520 && scale <= 1.25;
    stage.classList.toggle('is-screen', fits); stage.classList.toggle('is-portrait', portrait);
    const found = fits && (portrait ? [PHONE, { ...PHONE, per: 4 }] : [WIDE, ROWS, { ...ROWS, per: 4 }]).some((plan) => arrange(plan, W, scale, portrait));
    if (!found) { G = null; stage.classList.remove('is-screen'); }
  }
  function arrange(plan, W, scale, portrait) { // fills G; false when the closed titles would be too close together
    const rows = 12 / plan.per, pad = portrait ? 16 : Math.max(28, W * .05), y = 72 + plan.y, spare = y + plan.foot + plan.gap * (rows - 1);
    G = { ...plan, W, portrait, pad, y, x: pad, w: W - pad * 2 - plan.side, name: plan.name * scale, text: plan.text * scale, head: plan.head * scale };
    const title = (Math.max(...items.map((li) => words(li, 'b').length)) * 1.14 + 2.1) * G.name + G.inset * 2; // its number included
    G.min = Math.ceil(spare + rows * Math.max(plan.low, title)); stage.style.minHeight = `${G.min}px`;
    G.H = stage.clientHeight; G.V = Math.min(G.H, innerHeight); G.h = Math.min(Math.max(plan.high || Infinity, title), (G.H - spare) / rows);
    // The longest rule decides whether the row fits.
    const pitch = G.text * 1.05, room = Math.floor((G.h - G.inset * 2) / pitch);
    const cut = items.map((li) => columns(li, room - 1));
    G.tall = items.map((li, i) => Math.min(room, Math.max(...cut[i]) + 1) * pitch + 2);
    const widest = G.head + Math.max(...cut.map((c) => c.length)) * G.text * G.line + (portrait ? 8 : 24);
    // The lake covers the whole stage; `focus` is the part of the picture kept in view on narrow screens.
    const H = G.H, k = Math.max(W / 2, H), focus = portrait ? .8 : .5, left = Math.min(0, Math.max(W - 2 * k, W / 2 - focus * 2 * k));
    G.lake = { left, top: H - k, w: 2 * k, h: k, focus };
    return (G.w - widest) / (G.per - 1) >= G.name * G.air;
  }
  function doorway() { // the opening in the room picture, in stage pixels (object-fit: cover)
    const el = stage.querySelector(G.portrait ? '[data-room="room-portrait"]' : '[data-room="room"]'), nums = (v) => v.split(',').map(Number), [w, h] = nums(el.dataset.size), d = nums(el.dataset.door);
    const s = Math.max(G.W / w, G.V / h), ox = (G.W - w * s) / 2, oy = (G.V - h * s) / 2;
    return { el, x: ox + d[0] * w * s, y: oy + d[1] * h * s, w: (d[2] - d[0]) * w * s, h: (d[3] - d[1]) * h * s };
  }
  const unsquash = (x, y) => `scaleY(${x / y})`; // keeps the painting's shape on a leaf scaled by x and y
  const px = (el, o) => { for (const k in o) el.style[k] = `${o[k]}px`; };
  function layout() {
    if (!G) { for (const el of [stage, lake, heading, ...items, ...stage.querySelectorAll('.rule-list span')]) el.removeAttribute('style'); return; }
    const { W, H, V, portrait, per, lake: L } = G, far = phase === 'room', door = doorway();
    stage.style.cssText = `min-height:${G.min}px;--rs-pad:${G.inset}px;--rs-head:${G.head}px;--rs-name:${G.name}px;--rs-text:${G.text}px;--rs-line:${G.line}`;
    // Seen through the doorway the lake is small; walking in scales room and lake by the same amount,
    // so the frame stays locked to the view until it leaves the screen.
    const s = Math.max(door.w / L.w, door.h / L.h) * 1.02, dx = Math.min(door.x, Math.max(door.x + door.w - L.w * s, door.x + door.w / 2 - L.focus * L.w * s)), dy = door.y + (door.h - L.h * s) / 2;
    lake.style.cssText = `width:${L.w}px;height:${L.h}px;transform:translate(${far ? dx : L.left}px,${far ? dy : L.top}px) scale(${far ? s : 1})`;
    door.el.style.transform = far ? 'none' : `translate(${L.left - dx / s}px,${L.top - dy / s}px) scale(${1 / s})`;
    const mx = portrait ? W - 52 : W - G.pad - 43, my = portrait ? 72 + 38 : 72 + 58, size = portrait ? 44 : 68;
    px(moon, { left: mx - L.left - size / 2, top: my - L.top - size / 2, width: size });
    // In the room the title hangs on the paper door beside the opening; then it moves to its reading place.
    const wall = door.x + door.w;
    // Portrait: it hangs on the wall above the doorway, no bigger than the wall between the topbar and the beam.
    const lintel = door.y - door.w * .065 - 72, title = Math.max(30, Math.min(44, (lintel - 6) / 1.1));
    heading.style.setProperty('--rs-title', `${title}px`);
    px(heading, portrait ? { left: far ? (W - heading.offsetWidth) / 2 : G.pad, top: 72 + Math.max(2, Math.min(14, (lintel - title * 1.1) / 2)) } : { left: far ? Math.max(wall + (W - wall) * .33 - 39, Math.min(wall + 16, W - 78)) : W - G.pad - 78, top: 72 + 118 });

    const eq = G.w / per, pw = portrait ? W * .088 : Math.min(W * .062, 96), ph = V * (portrait ? .27 : .36), rad = Math.PI / 180;
    const floor = stage.querySelector('.rules-shadow'); px(floor, { left: W / 2 - pw * 5.4, width: pw * 10.8, top: V * .87 - ph * .06, height: ph * .2 });
    // A rule opens as wide as its own text, never narrower than a closed leaf. Read on every opening: fonts may arrive late.
    const spans = items.map((li) => li.querySelector('span')); spans.forEach((span, i) => { span.style.height = `${G.tall[i]}px`; });
    const open = opened < 0 ? eq : Math.max(eq, G.head + spans[opened].offsetWidth + (portrait ? 8 : 24));
    let hx = W / 2 + FOLD.reduce((sum, a) => sum + pw * Math.cos(a * rad), 0) / 2, hz = 0;
    items.forEach((li, i) => {
      const row = Math.floor(i / per), k = i % per, o = opened >= 0 && Math.floor(opened / per) === row ? opened % per : -1;
      const wide = o < 0 ? eq : open, rest = G.w - wide, even = rest / (per - 1);
      // The closed leaves share the rest evenly, unless that would slide the open one out from under the pointer (`aim`).
      const before = aim === null || o <= 0 || o === per - 1 ? even * o : Math.max(aim - wide + 4, Math.min(aim - 4, even * o));
      const shut = o < 0 ? eq : k === o ? even : k < o ? before / o : (rest - before) / (per - 1 - o), w = k === o ? wide : shut;
      const x = G.x + G.w - w - (o < 0 || k < o ? k * shut : k === o ? before : before + wide + (k - o - 1) * shut);
      if (i === opened) G.at = { x, y: G.y + row * (G.h + G.gap), w };
      px(li, { width: w, height: G.h }); li.style.setProperty('--rs-shut', `${shut}px`); li.style.setProperty('--rs-end', `${G.inset + G.tall[i]}px`);
      const art = li.querySelector('.rule-art'); art.style.setProperty('--rs-slice', `${(items.length - 1 - i) / (items.length - 1) * 100}%`); art.style.transform = far ? unsquash(...(G.squash = [pw / w, ph / G.h])) : 'none';
      if (far) {
        const a = FOLD[i] * rad, nx = hx - pw * Math.cos(a), nz = hz + pw * Math.sin(a);
        li.style.transform = `translate3d(${(hx + nx) / 2 - w / 2}px,${V * .87 - ph / 2 - G.h / 2}px,${(hz + nz) / 2}px) rotateY(${FOLD[i]}deg) scale(${pw / w},${ph / G.h})`; hx = nx; hz = nz;
      } else li.style.transform = `translate3d(${x}px,${G.y + row * (G.h + G.gap)}px,0px) rotateY(0deg) scale(1,1)`;
      li.classList.toggle('is-open', i === opened);
    });
  }
  function still(change) { stage.classList.add('is-still'); change(); void stage.offsetWidth; stage.classList.remove('is-still'); }
  const relayout = () => still(() => { aim = null; measure(); layout(); if (!G || reduced()) read(); });

  /* ---- the change ---- */
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  function read() {
    clear(); phase = 'read'; stage.classList.remove('is-held'); stage.classList.add('is-flat', 'is-reading'); items.forEach((li) => li.classList.add('is-turned')); layout();
  }
  function play() {
    if (phase !== 'room') return;
    clear(); phase = 'turning'; stage.classList.add('is-flat');
    if (G) { // the leaf's two scales run to 1 separately; the painting follows their ratio all the way, not only at both ends
      const [x, y] = G.squash, at = (from, p) => from + (1 - from) * p, frames = Array.from({ length: 25 }, (_, n) => ({ transform: unsquash(at(x, n / 24), at(y, n / 24)) }));
      for (const art of stage.querySelectorAll('.rule-art')) art.animate(frames, { duration: 1900, easing: getComputedStyle(body).getPropertyValue('--rs-move') });
    }
    layout();
    items.forEach((li, i) => later(() => li.classList.add('is-turned'), FLATTEN + i * STAGGER));
    later(read, FLATTEN + (items.length - 1) * STAGGER + TURN);
  }
  const open = (i, x = null) => { if (phase === 'read' && G && i !== opened) { opened = i; aim = x === null ? null : G.x + G.w - (x - stage.getBoundingClientRect().left); layout(); } };

  // The page holds still until the rules can be read, so the first scroll is spent on the change.
  const hold = (event) => { if (phase === 'read' || document.querySelector('[data-frame-open]')) return; if (event.cancelable) event.preventDefault(); play(); };
  stage.addEventListener('wheel', hold, { passive: false }); stage.addEventListener('touchmove', hold, { passive: false });
  addEventListener('scroll', () => { if (scrollY > 2) play(); }, { passive: true });
  let mouse = false;
  stage.addEventListener('pointerdown', (event) => { mouse = event.pointerType === 'mouse'; });
  stage.addEventListener('click', (event) => {
    if (phase === 'room') return play();
    if (phase === 'turning') return read();
    const i = items.indexOf(event.target.closest('.rule-list > li')); if (i >= 0) open(!mouse && i === opened ? -1 : i, mouse ? event.clientX : null);
  });
  addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open], [data-frame-open]') || !(event.target === body || stage.contains(event.target))) return;
    if (phase !== 'read') { if (['ArrowDown', 'PageDown', 'End', ' ', 'Enter'].includes(event.key)) { event.preventDefault(); play(); } return; }
    const i = items.indexOf(document.activeElement), next = items[i + ({ ArrowLeft: 1, ArrowRight: -1 }[event.key] || 0)];
    if (i >= 0 && next && next !== items[i]) { event.preventDefault(); next.focus(); }
  });
  // An interrupted opening lets a leaf's edges drift for a moment, so what counts is where the open leaf will come to rest.
  let hover = 0, pointer = null;
  const inside = () => { if (opened < 0 || !pointer || !G) return false; const box = stage.getBoundingClientRect(), x = pointer.x - box.left - G.at.x, y = pointer.y - box.top - G.at.y; return x >= 0 && x <= G.at.w && y >= 0 && y <= G.h; };
  const point = (i, wait) => { clearTimeout(hover); hover = setTimeout(() => { if (i === opened) return; if (inside()) point(i, 110); else open(i, pointer && pointer.x); }, wait); };
  const track = (event) => { pointer = event.pointerType === 'mouse' ? { x: event.clientX, y: event.clientY } : null; };
  stage.addEventListener('pointermove', track, { passive: true }); stage.addEventListener('pointerleave', () => { pointer = null; });
  items.forEach((li, i) => {
    li.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') { track(event); point(i, 110); } });
    li.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') point(-1, 260); });
    li.addEventListener('focus', () => { if (li.matches(':focus-visible')) { if (phase !== 'read') read(); open(i); } });
    li.addEventListener('blur', () => { if (opened === i && !li.matches(':hover')) open(-1); });
  });
  const linked = () => { const n = /^#rule-(\d+)$/.exec(location.hash); if (!n) return false; if (phase !== 'read') still(read); open(n[1] - 1); if (G) requestAnimationFrame(() => { scrollTo(0, 0); if (G.H > innerHeight) items[n[1] - 1].scrollIntoView({ block: 'center' }); }); return true; };
  addEventListener('hashchange', linked);

  /* ---- pictures: this theme first, the other one once the page is quiet ---- */
  const load = (theme) => Promise.all([...stage.querySelectorAll(`img[data-${theme}]`)].filter((img) => !img.src && getComputedStyle(img.parentElement).display !== 'none')
    .map((img) => { img.src = img.dataset[theme]; return img.decode().catch(() => {}); }).concat(G ? painting(theme) : []));
  const painting = (theme) => { // the picture on the folding screen; without it the leaves stay plain paper
    const img = new Image(); img.src = `/assets/scenes/rules-02/screen-${theme}.webp`;
    return img.decode().then(() => stage.classList.add(`has-${theme}`), () => {});
  };
  const loadTheme = () => load(night() ? 'night' : 'day');
  addEventListener('teacafe-theme', () => { loadTheme(); drift(); });

  /* ---- blossom over the lake, by day ---- */
  const bits = Array.from({ length: 48 }, (_, i) => ({ x: Math.random(), y: Math.random(), z: .5 + Math.random() * .5, a: Math.random() * 7, s: i % 2 ? 1 : -1 }));
  let shown = 0, before = 0, drifting = false, far = true, onscreen = true;
  function fall(now) {
    const g = petals.getContext('2d'), w = petals.clientWidth, h = petals.clientHeight, d = Math.min(2, devicePixelRatio || 1), dt = Math.min(.05, (now - before) / 1000); before = now;
    if (petals.width !== Math.round(w * d) || petals.height !== Math.round(h * d)) { petals.width = Math.round(w * d); petals.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    if (far !== (phase === 'room')) { far = phase === 'room'; shown = 0; }
    shown += ((night() ? 0 : 1) - shown) * Math.min(1, dt * 3);
    drifting = G && !document.hidden && onscreen && !reduced() && !(night() && shown < .02);
    if (!drifting) { g.clearRect(0, 0, w, h); return; }
    const area = far ? doorway() : { x: 0, y: 0, w, h };
    g.fillStyle = '#dd8a9b';
    for (const p of bits) {
      p.a += dt * p.s * (.7 + p.z); p.x -= dt * (.018 + .022 * p.z + .012 * Math.sin(now / 1700 + p.a)); p.y += dt * (.035 + .045 * p.z);
      if (p.y > 1.03 || p.x < -.03) { p.x = .3 + Math.random() * .75; p.y = -.03; }
      const r = (far ? 4.4 : 6) * p.z;
      g.save(); g.translate(area.x + p.x * area.w, area.y + p.y * area.h); g.rotate(p.a); g.scale(1, .35 + .5 * Math.abs(Math.sin(p.a * 1.3)));
      g.globalAlpha = shown * (.45 + .5 * p.z) * Math.min(1, (1.03 - p.y) * 5, (p.y + .03) * 12);
      g.beginPath(); g.moveTo(r, 0); g.quadraticCurveTo(0, -r, -r, -r * .15); g.quadraticCurveTo(-r * .7, 0, -r, r * .15); g.quadraticCurveTo(0, r, r, 0); g.fill(); g.restore();
    }
    requestAnimationFrame(fall);
  }
  function drift() { if (!drifting && G && !reduced()) { drifting = true; before = performance.now(); requestAnimationFrame(fall); } }
  document.addEventListener('visibilitychange', drift);
  new IntersectionObserver(([entry]) => { onscreen = entry.isIntersecting; if (onscreen) drift(); }).observe(stage);

  /* ---- cursor smoke on the lake (ink-fluid.js), once the rules can be read ----
   * It needs the lake as one picture: both nights' share and the moon, repainted only when they change. */
  const picture = document.createElement('canvas'), [dayLake, nightLake] = lake.querySelectorAll('img');
  let painted = '';
  function paint() {
    if (!G) return;
    const { W, H, lake: L } = G, d = Math.min(1.5, devicePixelRatio || 1), box = stage.getBoundingClientRect(), m = moon.getBoundingClientRect();
    const dark = Number(getComputedStyle(nightLake).opacity), glow = Number(getComputedStyle(moon).opacity), r = m.width / 2, x = m.left - box.left + r, y = m.top - box.top + r;
    const key = [W, H, L.left, L.w, d, dark, glow, x, y, dayLake.naturalWidth, nightLake.naturalWidth].join();
    if (key === painted) return;
    painted = key; picture.width = Math.round(W * d); picture.height = Math.round(H * d);
    const g = picture.getContext('2d'), disc = (cx, radius) => { g.beginPath(); g.arc(cx, y, radius, 0, 7); g.fill(); };
    g.scale(d, d);
    for (const [img, alpha] of [[dayLake, 1], [nightLake, dark]]) if (img.naturalWidth) { g.globalAlpha = alpha; g.drawImage(img, L.left, L.top, L.w, L.h); }
    if (!glow) return;
    g.globalAlpha = glow; g.fillStyle = '#000'; g.shadowOffsetX = 9999 * d; // .rules-moon: its two shadows, then the disc
    for (const [color, blur, spread] of [['rgb(170 190 230 / 20%)', 90, 26], ['rgb(214 224 246 / 35%)', 26, 6]]) { g.shadowColor = color; g.shadowBlur = blur * d; disc(x - 9999, r + spread); }
    g.shadowColor = 'transparent';
    const fill = g.createRadialGradient(x - r * .24, y - r * .2, 0, x - r * .24, y - r * .2, r * 1.726);
    fill.addColorStop(.3, '#fbf4df'); fill.addColorStop(.75, '#ece2c6'); g.fillStyle = fill; disc(x, r);
  }
  const smoke = window.TeaInkFluid?.attach(stage.querySelector('[data-rules-smoke]'), { video: picture, paint, active: () => G && phase === 'read' && !lake.getAnimations().length });
  addEventListener('scroll', () => smoke?.reset(), { passive: true });

  /* ---- start ---- */
  // A reload would restore a scroll position from the other layout, and that would count as a scroll.
  history.scrollRestoration = 'manual';
  let width = 0, height = 0;
  addEventListener('resize', () => { // a phone's address bar sliding away is not a new layout
    if (innerWidth === width && Math.abs(innerHeight - height) < 120 && innerWidth <= 760) return;
    width = innerWidth; height = innerHeight; relayout(); loadTheme(); drift();
  });
  width = innerWidth; height = innerHeight;
  const changed = new MutationObserver(() => { relayout(); drift(); });
  changed.observe(root, { attributes: true, attributeFilter: ['data-text-size', 'data-motion'] });
  changed.observe(stage.querySelector('.rule-list'), { childList: true, characterData: true, subtree: true }); // text edited in the admin
  // Every visit starts at the doorway, also when the browser brings the page back from its memory.
  addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
  still(() => { measure(); if (!G || reduced() || scrollY > 2) read(); else { stage.classList.add('is-held'); layout(); } });
  linked();
  const intro = new Promise((done) => { if (!window.teaIntro || window.teaIntro.done) done(); else addEventListener('teacafe-intro-finished', done, { once: true }); });
  Promise.all([loadTheme(), intro]).then(() => {
    drift(); (window.requestIdleCallback || setTimeout)(() => load(night() ? 'day' : 'night'));
    const wait = () => { if (document.hidden) document.addEventListener('visibilitychange', wait, { once: true }); else if (phase === 'room') later(play, IDLE); };
    wait();
  });
})();
