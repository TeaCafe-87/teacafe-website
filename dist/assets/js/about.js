/* About page (about.css): three paintings of one valley, one camera, moved by scrolling. One gesture goes to the next section, as on
 * the home page (journey-nav.js); a timeline too long for the window is walked sideways, one stop per gesture.
 * Everything that depends on the painting is in the first lines. */
(() => {
  'use strict';
  const PICTURE = { w: 3072, h: 2048 };
  // Where the camera looks: which painting, the centre x, y, and how much of the picture's width it shows. `walk` is
  // the end of the timeline. A window can never show more than the picture has: in WIDE the share is a cap, in TALL
  // it is a share of what fits.
  const WIDE = { open: ['valley', .42, .40, .84], time: ['path', .44, .56, .92], walk: ['path', .58, .56, .92], owners: ['yard', .50, .50, .95], close: ['valley', .50, .40, 1] };
  const DEEP = { time: .86, walk: .86, owners: .9, close: .8 };   // on squarer windows, at most this much of its height
  const TALL = { open: ['valley', .20, .375, .75], time: ['path', .33, .56, .9], walk: ['path', .47, .56, .9], owners: ['yard', .52, .47, .85], close: ['valley', .80, .475, .75] };

  const main = document.querySelector('[data-about]');
  if (!main) return;
  const root = document.documentElement, veil = main.querySelector('[data-about-veil]');
  const plates = Object.fromEntries([...main.querySelectorAll('[data-plate]')].map((el) => { const [day, dark] = el.querySelectorAll('img'); return [el.dataset.plate, { el, day, dark }]; }));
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
  let G = null, travel = 0, seen = [], width = 0, height = 0;
  const topOf = (el) => el.getBoundingClientRect().top + scrollY;
  function measure() {
    const W = root.clientWidth, V = main.querySelector('.about-view').clientHeight, scale = parseFloat(getComputedStyle(root).getPropertyValue('--text-scale')) || 1;
    const tall = W / V < .8, scene = !reduced() && innerHeight >= 520 && scale <= (tall || W <= 760 ? 1.25 : 1.5);
    // A window too low for the scene (a phone on its side) still goes section by section, as plain sections.
    const low = !scene && !reduced() && scale <= 1.25;
    main.classList.toggle('is-low', low); main.classList.toggle('is-scene', scene); main.classList.toggle('is-portrait', tall);
    // Whole pixels per skin unit; two figures side by side on a phone.
    main.style.setProperty('--u', '');
    const unit = clamp(Math.floor(Math.min(V * (tall ? .24 : .34) / 33, W * (tall ? .4 : .2) / 17)), 4, 14);
    for (const el of main.querySelectorAll('.owner')) el.style.setProperty('--u', `${unit}px`);
    travel = scene ? Math.max(0, track.scrollWidth - pin.clientWidth) : 0;
    time.style.height = travel ? `calc(100svh + ${travel}px)` : '';
    time.toggleAttribute('data-walks', travel > 0);
    G = { W, V, tall, scene, glides: scene || low, time: topOf(time), owners: topOf(owners), close: topOf(close) };
    // The layer has as many pixels as the picture, so scaling it never blurs it twice.
    const d = devicePixelRatio || 1;
    for (const { el } of Object.values(plates)) { el.style.width = `${PICTURE.w / d}px`; el.style.height = `${PICTURE.h / d}px`; }
    draw();
  }
  const ease = (t) => t * t * (3 - 2 * t);
  function camera() { // what is on screen for this scroll position: [painting, x, y, share, opacity], the last one on top
    const views = G.tall ? TALL : { ...WIDE }, fits = G.W / G.V * PICTURE.h / PICTURE.w;
    if (!G.tall) for (const k in DEEP) views[k] = [...WIDE[k].slice(0, 3), Math.min(WIDE[k][3], DEEP[k] * fits)];
    if (!G.scene) return [[...views.close, 1]];
    const end = Math.max(1, Math.min(G.close, root.scrollHeight - innerHeight));
    const stops = [[0, views.open], [G.time, travel ? views.time : views[G.tall ? 'walk' : 'time']], [G.time + travel, travel ? views.walk : views.time], [G.owners, views.owners], [end, views.close]];
    const y = clamp(scrollY, 0, end), i = Math.max(1, stops.findIndex(([at], k) => k && y <= at)), [a, from] = stops[i - 1], [b, to] = stops[i];
    const t = b > a ? (y - a) / (b - a) : 1;
    if (from[0] === to[0]) { // the walk follows the finger
      const k = i === 2 ? t : ease(t);
      return [[from[0], ...[1, 2, 3].map((n) => from[n] + (to[n] - from[n]) * k), 1]];
    }
    // Walking on: the camera goes into one painting and comes out in the next, through a little mist.
    const [name, x0, y0, s0] = from, [next, x1, y1, s1] = to, fade = ease(clamp((t - .3) / .4, 0, 1));
    return [[name, x0, y0, s0 * (1 - .3 * ease(t)), 1], [next, x1, y1, s1 * (1 + .18 * (1 - ease(t))), fade]].filter((v, n) => (n ? fade > 0 : fade < 1));
  }
  function draw() {
    if (!G) return;
    const { W, V, tall } = G, fits = Math.min(1, W / V * PICTURE.h / PICTURE.w);
    seen = camera().map(([name, x, y, share, alpha]) => {
      const w = W / Math.min(fits, tall ? share * fits : share), h = w * PICTURE.h / PICTURE.w;
      return { name, ...plates[name], alpha, box: [clamp(W / 2 - x * w, W - w, 0), clamp(V / 2 - y * h, V - h, 0), w, h] };
    });
    for (const { el } of Object.values(plates)) el.style.visibility = 'hidden';
    seen.forEach(({ el, alpha, box }, i) => {
      el.style.cssText += `;visibility:visible;z-index:${i};opacity:${G.scene ? alpha : .45};transform:translate3d(${box[0]}px,${box[1]}px,0) scale(${box[2] / parseFloat(el.style.width)})`;
    });
    veil.style.opacity = seen.length > 1 ? .5 * Math.sin(seen[1].alpha * Math.PI) : 0;
    track.style.transform = G.scene ? `translate3d(${-clamp(scrollY - G.time, 0, travel)}px,0,0)` : '';
  }

  /* ---- timeline: dragging, a click and Tab all scroll the page, so there is one position ---- */
  const at = (li) => G.time + clamp(li.offsetLeft + li.offsetWidth / 2 - pin.clientWidth / 2, 0, travel);
  const sections = [...main.children].filter((el) => el.matches('section'));
  const stops = () => [0, ...(travel ? [...track.children].map(at) : [G.time]), G.owners, G.close, root.scrollHeight - innerHeight];
  const nav = window.TeaJourneyNav?.({
    stops,
    paused: () => !G?.glides,
    page(dir) {   // a section taller than the window is read to its end first
      const box = sections.map((el) => el.getBoundingClientRect()).find((r) => r.top < innerHeight / 2 && r.bottom > innerHeight / 2);
      if (!box || (travel && scrollY >= G.time - 8 && scrollY <= G.time + travel + 8)) return null;
      const left = dir > 0 ? box.bottom - innerHeight : -box.top;
      return left > 24 ? scrollY + dir * Math.min(left, innerHeight * .75) : null;
    },
  });
  const settle = () => nav?.glide(stops().reduce((a, b) => (Math.abs(b - scrollY) < Math.abs(a - scrollY) ? b : a)));
  let from = null, moved = false;
  pin.addEventListener('pointerdown', (e) => { if (travel && e.button === 0 && e.pointerType === 'mouse') { from = [e.clientX, scrollY]; } moved = false; });
  addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from[0];
    if (!moved && Math.abs(dx) < 6) return;
    if (!moved) nav?.stop();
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
    if (touch[3]) { nav?.stop(); moved = true; scrollTo({ top: clamp(touch[2] - dx, G.time, G.time + travel), behavior: 'instant' }); }
  }, { passive: true });
  pin.addEventListener('touchend', () => { if (touch?.[3]) settle(); touch = null; }, { passive: true });
  const drop = () => { if (from && moved) settle(); from = null; time.removeAttribute('data-dragging'); };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  pin.addEventListener('dragstart', (e) => e.preventDefault());
  track.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li && travel && !moved) nav?.glide(at(li)); moved = false; });
  track.addEventListener('focusin', (e) => { if (travel && e.target.matches(':focus-visible')) { nav?.stop(); scrollTo({ top: at(e.target.closest('li')), behavior: 'instant' }); } });

  /* ---- pictures: this theme first, the other one once the page is quiet ---- */
  const load = (img, name) => { if (!img.getAttribute('src')) img.src = img.dataset[name]; return img.decode().catch(() => {}); };
  const loadTheme = (other = false) => Object.values(plates).reduce((first, p) => { const got = night() !== other ? load(p.dark, 'night') : load(p.day, 'day'); return first || got; }, null);

  /* ---- what moves in the picture: mist, the stream, birds and dandelion seeds by day, fireflies by night ----
   * Places are shares of the painting, so they stay put under the camera; seeds and birds cross the window. */
  const STREAM = { valley: [[.835, .618], [.868, .632], [.905, .640], [.880, .668], [.915, .700], [.945, .690], [.975, .715], [.955, .745], [.985, .775], [.93, .66], [.965, .80], [.99, .74]],
    path: [[.262, .815], [.281, .830], [.292, .848], [.365, .908], [.392, .925], [.425, .938], [.400, .962], [.455, .960], [.432, .985], [.495, .978]] };
  const FLOAT = [.8835, .6625], TEAPOT = [.8445, .562];                                                       // valley: where the fishing line meets the water; yard: the spout
  const MIST = { valley: [[.36, .475, .30, .5], [.62, .490, .36, .8], [.88, .505, .34, .6], [.50, .455, .28, 1]], // x, y, width, pace
    path: [[.14, .655, .34, .6], [.40, .635, .32, .9], [.66, .645, .34, .7]], yard: [[.88, .400, .30, .6], [.99, .425, .26, 1]] };
  const sky = main.querySelector('[data-about-seeds]');
  const some = (n, make) => Array.from({ length: n }, make), rand = (a, b) => a + Math.random() * (b - a);
  const seeds = some(9, () => ({ x: Math.random(), y: Math.random() * .7, z: rand(.55, 1), a: rand(0, 7) }));
  const birds = some(5, (_, i) => ({ x: -i * .035 - (i % 2) * .012, y: [0, .022, -.018, .046, -.034][i], a: rand(0, 6) }));
  const flies = some(16, () => ({ x: rand(.04, .82), y: rand(.60, .86), a: rand(0, 7), s: rand(.6, 1.3) }));
  let flock = .1, light = night() ? 0 : 1, clock = 0, before = 0, drifting = false, puff = null;
  function mistPuff() { // one soft patch of the page's paper, stretched where it is needed
    const paper = getComputedStyle(document.body).getPropertyValue('--tc-paper').trim();
    if (puff?.paper === paper) return puff;
    puff = document.createElement('canvas'); puff.paper = paper; puff.width = puff.height = 128;
    const g = puff.getContext('2d'), glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    [[0, .85], [.4, .5], [.75, .12], [1, 0]].forEach(([at, a]) => glow.addColorStop(at, `rgb(255 255 255 / ${a})`));
    g.fillStyle = glow; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'source-in'; g.fillStyle = paper; g.fillRect(0, 0, 128, 128);
    return puff;
  }
  function float(now) {
    const g = sky.getContext('2d'), w = sky.clientWidth, h = sky.clientHeight, d = Math.min(2, devicePixelRatio || 1), dt = clamp((now - before) / 1000, 0, .05); before = now;
    if (sky.width !== Math.round(w * d) || sky.height !== Math.round(h * d)) { sky.width = Math.round(w * d); sky.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    light += ((night() ? 0 : 1) - light) * Math.min(1, dt * 3); clock += dt;
    drifting = !document.hidden && !reduced();
    if (!drifting) { g.clearRect(0, 0, w, h); return; }
    const top = seen.at(-1), { name } = top, [bx, by, bw, bh] = top.box, px = (x) => bx + x * bw, py = (y) => by + y * bh, dim = G.scene ? Math.abs(2 * top.alpha - 1) : .45;
    for (const [x, y, wide, pace] of MIST[name]) {
      const mw = wide * bw, mh = .085 * bh;
      g.globalAlpha = dim * (.62 + .2 * Math.sin(clock * .21 * pace + x * 9));
      g.drawImage(mistPuff(), px(x + .07 * Math.sin(clock * .085 * pace + x * 7)) - mw / 2, py(y) - mh / 2, mw, mh);
    }
    g.lineCap = 'round'; g.strokeStyle = night() ? '#a9c4e8' : '#fff'; g.lineWidth = Math.max(1, bw * .0007);
    (STREAM[name] || []).forEach(([x, y], i) => {
      const p = (clock * .22 + i * .37) % 1, half = bw * (.006 + (y - .6) * .035);
      g.globalAlpha = dim * .8 * Math.sin(p * Math.PI); g.beginPath();
      g.moveTo(px(x) - half + p * half, py(y)); g.quadraticCurveTo(px(x) + p * half, py(y) - half * .12, px(x) + half + p * half, py(y)); g.stroke();
    });
    if (name === 'yard') for (const start of [0, .25, .5, .75]) { // steam
      const p = (clock * .16 + start) % 1, r = bw * (.004 + .009 * p);
      g.globalAlpha = dim * .8 * Math.sin(p * Math.PI);
      g.drawImage(mistPuff(), px(TEAPOT[0] + .004 * Math.sin(p * 7 + start * 9)) - r, py(TEAPOT[1] - .06 * p) - r * 1.4, r * 2, r * 2.8);
    }
    if (name === 'valley') for (const start of [0, .5]) {
      const p = (clock * .28 + start) % 1;
      g.globalAlpha = dim * .7 * (1 - p); g.beginPath(); g.ellipse(px(FLOAT[0]), py(FLOAT[1]), bw * .016 * p, bw * .0045 * p, 0, 0, 7); g.stroke();
    }
    g.strokeStyle = g.fillStyle = '#6f6a5c';
    if (light > .02) {
      flock += dt * .014; if (flock > 1.35) flock = -.6;                               // a pause before they come round again
      const size = clamp(w * .0065, 5, 11);
      g.lineWidth = 1.2;
      for (const b of birds) {
        b.a += dt * 5.2;
        const x = (flock + b.x) * w, y = (.2 + b.y - .05 * Math.sin(flock * 3)) * h, flap = Math.sin(b.a) * size * .55;
        g.globalAlpha = light * dim * .6; g.beginPath();
        g.moveTo(x - size, y - flap); g.quadraticCurveTo(x - size * .4, y - size * .35, x, y); g.quadraticCurveTo(x + size * .4, y - size * .35, x + size, y - flap); g.stroke();
      }
      g.lineWidth = .8;
      for (const p of seeds) {
        p.a += dt * .6; p.x += dt * (.010 + .012 * p.z + .006 * Math.sin(p.a)); p.y += dt * (.004 + .010 * Math.sin(p.a * .7));
        if (p.x > 1.04) { p.x = -.04; p.y = Math.random() * .7; }
        const r = 11 * p.z;
        g.save(); g.translate(p.x * w, p.y * h); g.rotate(.35 + .3 * Math.sin(p.a)); g.globalAlpha = light * .62 * p.z;
        g.beginPath(); g.moveTo(0, r * 1.25); g.lineTo(0, 0);
        for (let k = -4; k <= 4; k++) { g.moveTo(0, 0); g.quadraticCurveTo(k * r * .1, -r * .5, k * r * .24, -r * (1 - Math.abs(k) * .09)); }
        g.stroke(); g.beginPath(); g.ellipse(0, r * 1.4, r * .09, r * .24, 0, 0, 7); g.fill(); g.restore();
      }
    }
    if (light < .98) {
      for (const f of flies) {
        const x = px(f.x + .012 * Math.sin(clock * .5 * f.s + f.a)), y = py(f.y + .012 * Math.sin(clock * .7 * f.s + f.a * 2)), r = 9 * f.s;
        const glow = g.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(0, '#ffe9a8'); glow.addColorStop(.18, 'rgb(255 214 120 / 70%)'); glow.addColorStop(1, 'rgb(255 200 90 / 0%)');
        g.globalAlpha = (1 - light) * dim * Math.max(0, Math.sin(clock * .9 * f.s + f.a * 3)); g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    requestAnimationFrame(float);
  }
  function drift() { if (!drifting && !reduced() && !document.hidden) { drifting = true; before = performance.now(); requestAnimationFrame(float); } }

  /* ---- cursor smoke (ink-fluid.js) reads the painting as one picture ---- */
  const picture = document.createElement('canvas');
  let painted = '';
  function paint() {
    if (!seen.length) return;
    const d = Math.min(1.5, devicePixelRatio || 1), alpha = Number(getComputedStyle(plates.valley.dark).opacity), key = [G.W, G.V, d, alpha, ...seen.flatMap((p) => [p.name, p.alpha, p.box, p.day.naturalWidth, p.dark.naturalWidth])].join();
    if (key === painted) return;
    painted = key; picture.width = Math.round(G.W * d); picture.height = Math.round(G.V * d);
    const g = picture.getContext('2d'); g.scale(d, d);
    for (const p of seen) for (const [img, a] of [[p.day, 1], [p.dark, alpha]]) if (img.naturalWidth) { g.globalAlpha = a * p.alpha; g.drawImage(img, ...p.box); }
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
    const limb = (side, x, base, over) => {
      const g = group(`sk-arm sk-arm-${side}`, ...layers([arm, 12, 4], [x, 6, 0], base, over, .5));
      g.style.transformOrigin = `calc(var(--u)*${x}) calc(var(--u)*2)`;
      return g;
    };
    // y = 0 is the neck: the head is above it, body and legs below.
    const head = group('sk-head', ...layers([8, 8, 8], [0, -4, 0], [0, 0], [32, 0], 1));
    const body = group('sk-body', head,
      ...layers([8, 12, 4], [0, 6, 0], [16, 16], [16, 32], .5),
      limb('right', -4 - arm / 2, [40, 16], [40, 32]), limb('left', 4 + arm / 2, [32, 48], [48, 48]),
      ...layers([4, 12, 4], [-2, 18, 0], [0, 16], [0, 32], .5),
      ...layers([4, 12, 4], [2, 18, 0], [16, 48], [0, 48], .5));
    el.replaceChildren(body);
    el.closest('.owner').classList.add('has-skin');

    let want = [0, 0], now = [0, 0], frame = 0, last = 0, inView = false, idle = 0;
    const turnTo = () => {
      const turn = now[0] * .35;   // the body follows a third of the way
      body.style.transform = `rotateX(-4deg) rotateY(${turn.toFixed(2)}deg)`;
      head.style.transform = `rotateY(${(now[0] - turn).toFixed(2)}deg) rotateX(${now[1].toFixed(2)}deg)`;
    };
    const step = (t) => {
      const k = 1 - Math.exp(-Math.min(64, t - last || 16) / 110); last = t;
      now = now.map((v, i) => v + (want[i] - v) * k);
      turnTo();
      frame = inView && Math.hypot(want[0] - now[0], want[1] - now[1]) > .05 ? requestAnimationFrame(step) : 0;
    };
    const look = (yaw, pitch) => { want = [yaw, pitch]; if (!frame && inView) { last = performance.now(); frame = requestAnimationFrame(step); } };
    addEventListener('pointermove', (e) => {
      if (!inView || e.pointerType === 'touch' || reduced()) return;
      const r = el.getBoundingClientRect();
      look(clamp((e.clientX - r.left - r.width / 2) / innerWidth * 130, -60, 60), clamp((r.top + r.height * .2 - e.clientY) / innerHeight * 70, -24, 24));
    }, { passive: true });
    root.addEventListener('pointerleave', () => look(0, 0));
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting; clearInterval(idle); el.classList.toggle('is-waving', inView);
      if (!inView || !matchMedia('(hover: none)').matches) return;
      const spots = [[0, 0], [28, 4], [0, 0], [-24, -4]]; let i = 0;   // no mouse: look around now and then
      idle = setInterval(() => { if (!reduced()) look(...spots[++i % spots.length]); }, 2600);
    }, { threshold: .4 }).observe(el);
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
