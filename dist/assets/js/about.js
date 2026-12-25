/* About page (about.css): one painting, one camera, moved by scrolling. The page scrolls normally; only a
 * timeline too long for the window holds the page still while it walks sideways, one pixel per pixel.
 * Everything that depends on the painting is in the first lines. */
(() => {
  'use strict';
  const PICTURE = { w: 3072, h: 2048 };
  // Where the camera looks (centre x, y) and how much of the picture's width it shows. `walk` is the end of the
  // timeline. A window can never show more than the picture has: `wide` is a cap, `tall` a share of what fits.
  const WIDE = { open: [.42, .40, .84], time: [.56, .44, .66], walk: [.64, .44, .66], owners: [.42, .74, .62], close: [.50, .40, 1] };
  const DEEP = { owners: .55, close: .8 };   // on squarer windows, at most this much of its height: grass under the owners, sky behind the words
  const TALL = { open: [.20, .375, .75], time: [.32, .45, .88], walk: [.46, .45, .88], owners: [.33, .95, .75], close: [.80, .475, .75] };

  const main = document.querySelector('[data-about]');
  if (!main) return;
  const root = document.documentElement, valley = main.querySelector('[data-about-valley]'), [day, dark] = valley.querySelectorAll('img');
  const time = main.querySelector('[data-timeline]'), pin = time.querySelector('[data-timeline-pin]'), track = time.querySelector('[data-timeline-track]');
  const owners = main.querySelector('.about-owners'), close = main.querySelector('.about-close');
  const night = () => document.body.classList.contains('theme-night');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---- the line: a gentle wave that starts and ends each stop at the same height and slope ---- */
  [...track.children].forEach((li, i) => {
    const up = i % 2 ? 1 : -1;
    li.insertAdjacentHTML('afterbegin', `<svg class="time-line" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M0 20C14 ${20 + 5 * up} 26 ${20 + 11 * up} 48 ${20 + 7 * up}S86 ${20 + 5 * up} 100 20"/></svg>`);
  });

  /* ---- layout ---- */
  let G = null, travel = 0, box = [0, 0, 1], width = 0, height = 0;
  const topOf = (el) => el.getBoundingClientRect().top + scrollY;
  function measure() {
    const W = root.clientWidth, V = main.querySelector('.about-view').clientHeight, scale = parseFloat(getComputedStyle(root).getPropertyValue('--text-scale')) || 1;
    const tall = W / V < .8, scene = !reduced() && innerHeight >= 520 && scale <= (tall || W <= 760 ? 1.25 : 1.5);
    main.classList.toggle('is-scene', scene); main.classList.toggle('is-portrait', tall);
    // Whole pixels per skin unit; two figures side by side on a phone.
    main.style.setProperty('--u', '');
    const unit = clamp(Math.floor(Math.min(V * (tall ? .24 : .4) / 33, W * (tall ? .4 : .2) / 17)), 4, 14);
    for (const el of main.querySelectorAll('.owner')) el.style.setProperty('--u', `${unit}px`);
    travel = scene ? Math.max(0, track.scrollWidth - pin.clientWidth) : 0;
    time.style.height = travel ? `calc(100svh + ${travel}px)` : '';
    time.toggleAttribute('data-walks', travel > 0);
    G = { W, V, tall, scene, time: topOf(time), owners: topOf(owners), close: topOf(close) };
    // The layer has as many pixels as the picture, so scaling it never blurs it twice.
    const d = devicePixelRatio || 1;
    valley.style.width = `${PICTURE.w / d}px`; valley.style.height = `${PICTURE.h / d}px`;
    draw();
  }
  function camera() { // [centre x, centre y, share of the width] for this scroll position
    const views = G.tall ? TALL : { ...WIDE }, fits = G.W / G.V * PICTURE.h / PICTURE.w;
    if (!G.tall) for (const k in DEEP) views[k] = [...WIDE[k].slice(0, 2), Math.min(WIDE[k][2], DEEP[k] * fits)];
    if (!G.scene) return views.close;
    const end = Math.max(1, Math.min(G.close, root.scrollHeight - innerHeight));
    const stops = [[0, views.open], [G.time, travel ? views.time : views[G.tall ? 'walk' : 'time']], [G.time + travel, travel ? views.walk : views.time], [G.owners, views.owners], [end, views.close]];
    const y = clamp(scrollY, 0, end), i = Math.max(1, stops.findIndex(([at], k) => k && y <= at)), [a, from] = stops[i - 1], [b, to] = stops[i];
    let t = b > a ? (y - a) / (b - a) : 1;
    if (i !== 2) t = t * t * (3 - 2 * t); // the walk follows the finger; the others ease in and out
    return from.map((v, k) => v + (to[k] - v) * t);
  }
  function draw() {
    if (!G) return;
    const { W, V, tall } = G, fits = Math.min(1, W / V * PICTURE.h / PICTURE.w), [x, y, share] = camera();
    const w = W / Math.min(fits, tall ? share * fits : share), h = w * PICTURE.h / PICTURE.w;
    box = [clamp(W / 2 - x * w, W - w, 0), clamp(V / 2 - y * h, V - h, 0), w, h];
    valley.style.transform = `translate3d(${box[0]}px,${box[1]}px,0) scale(${w / parseFloat(valley.style.width)})`;
    track.style.transform = G.scene ? `translate3d(${-clamp(scrollY - G.time, 0, travel)}px,0,0)` : '';
  }

  /* ---- timeline: dragging, a click and Tab all scroll the page, so there is one position ---- */
  const show = (li, behavior) => scrollTo({ top: G.time + clamp(li.offsetLeft + li.offsetWidth / 2 - pin.clientWidth / 2, 0, travel), behavior });
  let from = null, moved = false;
  pin.addEventListener('pointerdown', (e) => { if (travel && e.button === 0 && e.pointerType === 'mouse') { from = [e.clientX, scrollY]; } moved = false; });
  addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from[0];
    if (!moved && Math.abs(dx) < 6) return;
    moved = true; time.toggleAttribute('data-dragging', true);
    scrollTo({ top: clamp(from[1] - dx, G.time, G.time + travel), behavior: 'instant' });
  }, { passive: true });
  // A finger moves the page up and down by itself; sideways it walks the timeline.
  let touch = null;
  pin.addEventListener('touchstart', (e) => { touch = travel && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY, scrollY, null] : null; }, { passive: true });
  pin.addEventListener('touchmove', (e) => {
    if (!touch) return;
    const dx = e.touches[0].clientX - touch[0], dy = e.touches[0].clientY - touch[1];
    if (touch[3] === null && Math.hypot(dx, dy) > 6) touch[3] = Math.abs(dx) > Math.abs(dy);
    if (touch[3]) { moved = true; scrollTo({ top: clamp(touch[2] - dx, G.time, G.time + travel), behavior: 'instant' }); }
  }, { passive: true });
  const drop = () => { from = null; time.removeAttribute('data-dragging'); };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  pin.addEventListener('dragstart', (e) => e.preventDefault());
  track.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li && travel && !moved) show(li, 'smooth'); moved = false; });
  track.addEventListener('focusin', (e) => { if (travel && e.target.matches(':focus-visible')) show(e.target.closest('li'), 'instant'); });

  /* ---- pictures: this theme first, the other one once the page is quiet ---- */
  const load = (img, name) => { if (!img.getAttribute('src')) img.src = img.dataset[name]; return img.decode().catch(() => {}); };
  const loadTheme = (other = false) => (night() !== other ? load(dark, 'night') : load(day, 'day'));

  /* ---- dandelion seeds, by day ---- */
  const sky = main.querySelector('[data-about-seeds]');
  const seeds = Array.from({ length: 9 }, () => ({ x: Math.random(), y: Math.random() * .7, z: .55 + Math.random() * .45, a: Math.random() * 7 }));
  let shown = 0, before = 0, drifting = false;
  function float(now) {
    const g = sky.getContext('2d'), w = sky.clientWidth, h = sky.clientHeight, d = Math.min(2, devicePixelRatio || 1), dt = Math.min(.05, (now - before) / 1000); before = now;
    if (sky.width !== Math.round(w * d) || sky.height !== Math.round(h * d)) { sky.width = Math.round(w * d); sky.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    shown += ((night() ? 0 : 1) - shown) * Math.min(1, dt * 3);
    drifting = !document.hidden && !reduced() && !(night() && shown < .02);
    if (!drifting) { g.clearRect(0, 0, w, h); return; }
    g.strokeStyle = g.fillStyle = '#6f6a5c'; g.lineWidth = .8; g.lineCap = 'round';
    for (const p of seeds) {
      p.a += dt * .6; p.x += dt * (.010 + .012 * p.z + .006 * Math.sin(p.a)); p.y += dt * (.004 + .010 * Math.sin(p.a * .7));
      if (p.x > 1.04) { p.x = -.04; p.y = Math.random() * .7; }
      const r = 11 * p.z;
      g.save(); g.translate(p.x * w, p.y * h); g.rotate(.35 + .3 * Math.sin(p.a)); g.globalAlpha = shown * .62 * p.z;
      g.beginPath(); g.moveTo(0, r * 1.25); g.lineTo(0, 0);
      for (let k = -4; k <= 4; k++) { g.moveTo(0, 0); g.quadraticCurveTo(k * r * .1, -r * .5, k * r * .24, -r * (1 - Math.abs(k) * .09)); }
      g.stroke(); g.beginPath(); g.ellipse(0, r * 1.4, r * .09, r * .24, 0, 0, 7); g.fill(); g.restore();
    }
    requestAnimationFrame(float);
  }
  function drift() { if (!drifting && !reduced()) { drifting = true; before = performance.now(); requestAnimationFrame(float); } }

  /* ---- cursor smoke (ink-fluid.js) reads the painting as one picture ---- */
  const picture = document.createElement('canvas');
  let painted = '';
  function paint() {
    const d = Math.min(1.5, devicePixelRatio || 1), alpha = Number(getComputedStyle(dark).opacity), key = [...box, G.W, G.V, d, alpha, day.naturalWidth, dark.naturalWidth].join();
    if (key === painted) return;
    painted = key; picture.width = Math.round(G.W * d); picture.height = Math.round(G.V * d);
    const g = picture.getContext('2d'); g.scale(d, d);
    for (const [img, a] of [[day, 1], [dark, alpha]]) if (img.naturalWidth) { g.globalAlpha = a; g.drawImage(img, ...box); }
  }
  const smoke = window.TeaInkFluid?.attach(main.querySelector('[data-about-smoke]'), { video: picture, paint, active: () => Boolean(G) });

  /* ---- the owners' skins, turning towards the mouse; CSS 3D only ---- */
  // One box: at = centre in skin pixels, [u, v] = its corner in the texture, grow = how far the outer layer stands out.
  const boxOf = ([w, h, d], [x, y, z], [u, v], grow) => {
    const part = document.createElement('div');
    part.className = 'sk-box';
    part.style.transform = `translate3d(calc(var(--u)*${x}),calc(var(--u)*${y}),calc(var(--u)*${z})) scale3d(${1 + grow / w},${1 + grow / h},${1 + grow / d})`;
    for (const [name, fw, fh, turn, out, fu, fv] of [
      ['front', w, h, '', d, u + d, v + d], ['back', w, h, 'rotateY(180deg)', d, u + 2 * d + w, v + d],
      ['right', d, h, 'rotateY(-90deg)', w, u, v + d], ['left', d, h, 'rotateY(90deg)', w, u + d + w, v + d],
      ['top', w, d, 'rotateX(90deg)', h, u + d, v], ['bottom', w, d, 'rotateX(-90deg)', h, u + d + w, v],
    ]) {
      const face = document.createElement('i');
      face.className = `sk-face sk-${name}`;
      face.style.cssText = `width:calc(var(--u)*${fw});height:calc(var(--u)*${fh});margin:calc(var(--u)*${-fh / 2}) 0 0 calc(var(--u)*${-fw / 2});background-position:calc(var(--u)*${-fu}) calc(var(--u)*${-fv});transform:${turn} translateZ(calc(var(--u)*${out / 2}))`;
      part.append(face);
    }
    return part;
  };
  const group = (name, ...boxes) => { const g = document.createElement('div'); g.className = name; g.append(...boxes); return g; };
  const layers = (size, at, base, over, grow) => [boxOf(size, at, base, 0), boxOf(size, at, over, grow)];
  function mount(el) {
    const arm = 'slim' in el.dataset ? 3 : 4;
    el.style.setProperty('--skin', `url("${el.dataset.skin}")`);
    // y = 0 is the neck: the head is above it, body and legs below.
    const head = group('sk-head', ...layers([8, 8, 8], [0, -4, 0], [0, 0], [32, 0], 1));
    const body = group('sk-body', head,
      ...layers([8, 12, 4], [0, 6, 0], [16, 16], [16, 32], .5),
      ...layers([arm, 12, 4], [-4 - arm / 2, 6, 0], [40, 16], [40, 32], .5),
      ...layers([arm, 12, 4], [4 + arm / 2, 6, 0], [32, 48], [48, 48], .5),
      ...layers([4, 12, 4], [-2, 18, 0], [0, 16], [0, 32], .5),
      ...layers([4, 12, 4], [2, 18, 0], [16, 48], [0, 48], .5));
    el.replaceChildren(body);
    el.closest('.owner').classList.add('has-skin');

    let want = [0, 0], now = [0, 0], frame = 0, last = 0, seen = false, idle = 0;
    const turnTo = () => {
      const turn = now[0] * .35;   // the body follows a third of the way
      body.style.transform = `rotateX(-4deg) rotateY(${turn.toFixed(2)}deg)`;
      head.style.transform = `rotateY(${(now[0] - turn).toFixed(2)}deg) rotateX(${now[1].toFixed(2)}deg)`;
    };
    const step = (t) => {
      const k = 1 - Math.exp(-Math.min(64, t - last || 16) / 110); last = t;
      now = now.map((v, i) => v + (want[i] - v) * k);
      turnTo();
      frame = seen && Math.hypot(want[0] - now[0], want[1] - now[1]) > .05 ? requestAnimationFrame(step) : 0;
    };
    const look = (yaw, pitch) => { want = [yaw, pitch]; if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(step); } };
    addEventListener('pointermove', (e) => {
      if (!seen || e.pointerType === 'touch' || reduced()) return;
      const r = el.getBoundingClientRect();
      look(clamp((e.clientX - r.left - r.width / 2) / innerWidth * 130, -60, 60), clamp((r.top + r.height * .2 - e.clientY) / innerHeight * 70, -24, 24));
    }, { passive: true });
    root.addEventListener('pointerleave', () => look(0, 0));
    new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting; clearInterval(idle);
      if (!seen || !matchMedia('(hover: none)').matches) return;
      const spots = [[0, 0], [28, 4], [0, 0], [-24, -4]]; let i = 0;   // no mouse: look around now and then
      idle = setInterval(() => { if (!reduced()) look(...spots[++i % spots.length]); }, 2600);
    }).observe(el);
    turnTo();
  }
  // <div class="skin" data-skin="/assets/skins/name.png" [data-slim] aria-hidden="true"></div> before a figcaption adds
  // the figure (64x64 skin file). Without it an owner is a name and what they do.
  for (const el of main.querySelectorAll('[data-skin]')) {
    const img = new Image(); img.src = el.dataset.skin;
    img.decode().then(() => { mount(el); measure(); }, () => {});
  }

  /* ---- start ---- */
  addEventListener('scroll', () => { draw(); smoke?.reset(); }, { passive: true });
  addEventListener('resize', () => { // a phone's address bar sliding away is not a new layout
    if (innerWidth === width && Math.abs(innerHeight - height) < 120 && innerWidth <= 760) return;
    width = innerWidth; height = innerHeight; measure();
  });
  addEventListener('teacafe-theme', () => { loadTheme(); drift(); });
  document.addEventListener('visibilitychange', drift);
  new MutationObserver(() => { measure(); drift(); }).observe(root, { attributes: true, attributeFilter: ['data-text-size', 'data-motion'] });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { measure(); drift(); });
  document.fonts?.ready.then(measure);
  width = innerWidth; height = innerHeight;
  measure();
  loadTheme().then(() => { drift(); (window.requestIdleCallback || setTimeout)(() => loadTheme(true)); });
})();
