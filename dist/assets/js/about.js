/* About page (about.css): one background film, moved by scrolling. One gesture goes to the next section, as on
 * the home page (journey-nav.js); a timeline too long for the window is walked sideways, one stop per gesture.
 * The film (tools/about-video) is only ever sought. It stands still at every section, and there that section's loop
 * plays over it: water, leaves and mist, starting from the very frame the film stopped on. */
(() => {
  'use strict';
  const V = '/assets/video/about/', REV = '?v=1';   // cached for hours: bump REV whenever a film is rendered again
  const STOPS = [0, 3, 6, 9];                       // seconds: title, timeline, team, the last words

  const main = document.querySelector('[data-about]');
  if (!main) return;
  const root = document.documentElement, view = main.querySelector('.about-view');
  const film = main.querySelector('[data-about-film]'), loop = main.querySelector('[data-about-loop]'), still = main.querySelector('[data-about-still]'), held = main.querySelector('[data-about-held]');
  const time = main.querySelector('[data-timeline]'), pin = time.querySelector('[data-timeline-pin]'), track = time.querySelector('[data-timeline-track]');
  const team = main.querySelector('.about-team'), close = main.querySelector('.about-close');
  const night = () => document.body.classList.contains('theme-night');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---- the line: a gentle wave that starts and ends each stop at the same height and slope ---- */
  [...track.children].forEach((li, i) => {
    const up = i % 2 ? 1 : -1;
    li.insertAdjacentHTML('afterbegin', `<svg class="time-line" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M0 20C14 ${20 + 5 * up} 26 ${20 + 11 * up} 48 ${20 + 7 * up}S86 ${20 + 5 * up} 100 20"/></svg>`);
  });

  /* ---- layout ---- */
  let G = null, travel = 0, width = 0, height = 0;
  const topOf = (el) => el.getBoundingClientRect().top + scrollY;
  function measure() {
    const W = root.clientWidth, H = view.clientHeight, scale = parseFloat(getComputedStyle(root).getPropertyValue('--text-scale')) || 1;
    const tall = W / H < .8, scene = !reduced() && innerHeight >= 520 && scale <= (tall || W <= 760 ? 1.25 : 1.5);
    // A window too low for the scene (a phone on its side) still goes section by section, as plain sections.
    const low = !scene && !reduced() && scale <= 1.25;
    main.classList.toggle('is-low', low); main.classList.toggle('is-scene', scene); main.classList.toggle('is-portrait', tall);
    // Whole pixels per skin unit; the whole team stands in one row.
    main.style.setProperty('--u', '');
    const unit = clamp(Math.floor(Math.min(H * (tall ? .24 : .34) / 33, W * (tall ? .225 : .2) / 17)), 4, 14);
    for (const el of main.querySelectorAll('.mate')) el.style.setProperty('--u', `${unit}px`);
    travel = scene ? Math.max(0, track.scrollWidth - pin.clientWidth) : 0;
    time.style.height = travel ? `calc(100svh + ${travel}px)` : '';
    time.toggleAttribute('data-walks', travel > 0);
    G = { W, H, tall, scene, glides: scene || low, time: topOf(time), team: topOf(team), close: topOf(close) };
    choose(); draw();
  }

  /* ---- the film ---- */
  let base = '', failed = false, current = 0, target = 0, sought = 0, raf = 0, over = -1;
  const frozen = () => reduced() || failed;
  const nearest = () => STOPS.reduce((a, b, i) => (Math.abs(b - target) < Math.abs(STOPS[a] - target) ? i : a), 0);
  function moment() { // where in the film this scroll position is
    const end = Math.max(1, Math.min(G.close, root.scrollHeight - innerHeight));
    const at = [[0, 0], [G.time, 3], [G.time + travel, 3], [G.team, 6], [end, 9]], y = clamp(scrollY, 0, end), i = Math.max(1, at.findIndex(([top], k) => k && y <= top));
    const [a, from] = at[i - 1], [b, to] = at[i];
    return b > a ? from + (to - from) * (y - a) / (b - a) : to;
  }
  function choose() { // day or night, wide or tall
    const next = (night() ? 'night' : 'day') + (G.tall ? '-portrait' : '');
    if (next === base) return;
    if (base) hold();
    base = next; failed = false; target = current = moment(); rest(-1);
    still.src = `${V}${base}-${frozen() ? 3 : nearest()}.jpg${REV}`;
    if (reduced()) { letGo(); return; }
    film.src = `${V}${base}.mp4${REV}`;
  }
  // A change of film fades: the picture on screen stays on a canvas until the next film shows the same moment.
  function hold() {
    const from = over >= 0 && loop.readyState >= 2 ? loop : film.readyState >= 2 ? film : still;
    if (!(from.videoWidth || from.naturalWidth)) return;
    cover(held, from); held.hidden = false; held.classList.remove('is-leaving');
  }
  function letGo() { if (!held.hidden) requestAnimationFrame(() => requestAnimationFrame(() => held.classList.add('is-leaving'))); }
  held.addEventListener('transitionend', () => { held.hidden = true; held.width = held.height = 0; });
  function cover(canvas, from) {
    const w = from.videoWidth || from.naturalWidth, h = from.videoHeight || from.naturalHeight, d = Math.min(1.5, devicePixelRatio || 1);
    canvas.width = Math.round(G.W * d); canvas.height = Math.round(G.H * d);
    const s = Math.max(canvas.width / w, canvas.height / h);
    canvas.getContext('2d').drawImage(from, (canvas.width - w * s) / 2, (canvas.height - h * s) / 2, w * s, h * s);
  }
  film.addEventListener('loadeddata', () => {
    if (current > .01) { film.addEventListener('seeked', letGo, { once: true }); film.currentTime = current; } else letGo();
    view.classList.add('has-film'); window.teaIntro?.go(); draw();
  });
  still.addEventListener('error', () => { still.hidden = true; });   // plain paper, not a broken picture
  still.addEventListener('load', () => { still.hidden = false; if (reduced()) window.teaIntro?.go(); });
  film.addEventListener('error', () => { failed = true; view.classList.remove('has-film'); letGo(); window.teaIntro?.go(); draw(); });
  function rest(i) { // the loop of section i, or none while the camera moves
    if (i === over) return;
    over = i; loop.classList.remove('is-on');
    if (i < 0) { loop.pause(); return; }
    const src = `${V}${base}-${i}.mp4${REV}`;
    if (!loop.src.endsWith(src)) loop.src = src; else loop.currentTime = 0;
    loop.play().catch(() => {});                    // refused (low power): the film's own frame stays
  }
  loop.addEventListener('playing', () => { if (over >= 0) loop.classList.add('is-on'); });
  function chase(now) { // eased, and never a second seek while the decoder is busy with the first
    raf = 0;
    if (frozen() || !film.duration) return;
    const left = target - current;
    if (Math.abs(left) >= .018) {
      if (!film.seeking || now - sought > 120) { current += left * .24; sought = now; film.currentTime = current; }
    } else if (film.seeking) { /* wait for the picture */ } else if (current !== target) { film.currentTime = current = target; } else {
      const i = STOPS.findIndex((at) => Math.abs(at - current) < .02);
      if (i >= 0 && !document.hidden) rest(i);
      return;
    }
    raf = requestAnimationFrame(chase);
  }
  function draw() {
    if (!G) return;
    target = moment();
    if (frozen()) { const src = `${V}${base}-${reduced() ? 3 : nearest()}.jpg${REV}`; if (!still.src.endsWith(src)) still.src = src; }
    if (over >= 0 && Math.abs(target - STOPS[over]) > .02) rest(-1);
    if (!raf) raf = requestAnimationFrame(chase);
    track.style.transform = G.scene ? `translate3d(${-clamp(scrollY - G.time, 0, travel)}px,0,0)` : '';
  }

  /* ---- timeline: dragging, a click and Tab all scroll the page, so there is one position ---- */
  const at = (li) => G.time + clamp(li.offsetLeft + li.offsetWidth / 2 - pin.clientWidth / 2, 0, travel);
  const sections = [...main.children].filter((el) => el.matches('section'));
  const stops = () => [0, ...(travel ? [...track.children].map(at) : [G.time]), G.team, G.close, root.scrollHeight - innerHeight];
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

  /* ---- what crosses the window over the film: birds and dandelion seeds by day, fireflies by night ---- */
  const sky = main.querySelector('[data-about-seeds]');
  const some = (n, make) => Array.from({ length: n }, make), rand = (a, b) => a + Math.random() * (b - a);
  const seeds = some(9, () => ({ x: Math.random(), y: Math.random() * .7, z: rand(.55, 1), a: rand(0, 7) }));
  const birds = some(5, (_, i) => ({ x: -i * .035 - (i % 2) * .012, y: [0, .022, -.018, .046, -.034][i], a: rand(0, 6) }));
  const flies = some(16, () => ({ x: rand(.04, .82), y: rand(.55, .9), a: rand(0, 7), s: rand(.6, 1.3) }));
  let flock = .1, light = night() ? 0 : 1, clock = 0, before = 0, drifting = false;
  function float(now) {
    if (now - before < 30) { requestAnimationFrame(float); return; }   // slow drifters: 30 frames a second look the same
    const g = sky.getContext('2d'), w = sky.clientWidth, h = sky.clientHeight, d = Math.min(1.5, devicePixelRatio || 1), dt = clamp((now - before) / 1000, 0, .05); before = now;
    if (sky.width !== Math.round(w * d) || sky.height !== Math.round(h * d)) { sky.width = Math.round(w * d); sky.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    light += ((night() ? 0 : 1) - light) * Math.min(1, dt * 3); clock += dt;
    g.lineCap = 'round'; drifting = !document.hidden && !reduced();
    if (!drifting) { g.clearRect(0, 0, w, h); return; }
    const dim = G.scene ? 1 : .45;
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
      for (const p of w < 760 ? seeds.slice(0, 5) : seeds) {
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
        const x = w * (f.x + .012 * Math.sin(clock * .5 * f.s + f.a)), y = h * (f.y + .012 * Math.sin(clock * .7 * f.s + f.a * 2)), r = 9 * f.s;
        const glow = g.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(0, '#ffe9a8'); glow.addColorStop(.18, 'rgb(255 214 120 / 70%)'); glow.addColorStop(1, 'rgb(255 200 90 / 0%)');
        g.globalAlpha = (1 - light) * dim * Math.max(0, Math.sin(clock * .9 * f.s + f.a * 3)); g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    requestAnimationFrame(float);
  }
  function drift() { if (!drifting && !reduced() && !document.hidden) { drifting = true; before = performance.now(); requestAnimationFrame(float); } }

  /* ---- cursor smoke (ink-fluid.js) reads what is on screen as one picture ---- */
  const picture = document.createElement('canvas');
  const smoke = window.TeaInkFluid?.attach(main.querySelector('[data-about-smoke]'), {
    video: picture, held: () => (held.hidden ? null : held), active: () => Boolean(G) && !frozen() && !raf,
    paint: () => { const from = loop.classList.contains('is-on') ? loop : film; if (from.readyState >= 2) cover(picture, from); },
  });

  /* ---- the team's skins, turning towards the mouse; CSS 3D only ---- */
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
      face.className = `sk-face sk-${name}`; face.dataset.cut = `${fu} ${fv} ${fw} ${fh}`;
      face.style.cssText = `width:calc(var(--u)*${fw});height:calc(var(--u)*${fh});margin:calc(var(--u)*${-fh / 2}) 0 0 calc(var(--u)*${-fw / 2});background-position:calc(var(--u)*${-fu}) calc(var(--u)*${-fv});transform:${turn} translateZ(calc(var(--u)*${out / 2}))`;
      part.append(face);
    }
    return part;
  };
  const group = (name, ...boxes) => { const g = document.createElement('div'); g.className = name; g.append(...boxes); return g; };
  const layers = (size, at, base, over, grow) => [boxOf(size, at, base, 0), boxOf(size, at, over, grow)];
  // Sides in shade get a darker copy of the skin: a CSS filter on each of some 200 faces is redrawn every frame.
  function shades(el, img) {
    const copy = document.createElement('canvas'), g = copy.getContext('2d');
    copy.width = copy.height = 64;
    for (const [name, light] of [['', 1], ['-side', .82], ['-far', .66], ['-under', .5]]) {
      g.globalCompositeOperation = 'copy'; g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgb(0 0 0 / ${1 - light})`; g.fillRect(0, 0, 64, 64);
      el.style.setProperty(`--skin${name}`, `url("${copy.toDataURL()}")`);
    }
    return g;
  }
  function mount(el, img) {
    const arm = 'slim' in el.dataset ? 3 : 4, pixels = shades(el, img);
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
    // Most outer layers are partly empty: a face without a single pixel is left out.
    for (const face of body.querySelectorAll('.sk-face')) {
      const [x, y, w, h] = face.dataset.cut.split(' ').map(Number);
      if (!pixels.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v)) face.remove();
    }
    el.replaceChildren(body);
    el.closest('.mate').classList.add('has-skin');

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
  // A <div class="skin" data-skin="/assets/skins/name.png" [data-slim]> becomes the figure (64x64 skin file).
  for (const el of main.querySelectorAll('[data-skin]')) {
    const img = new Image(); img.src = el.dataset.skin;
    img.decode().then(() => { mount(el, img); measure(); }, () => {});
  }

  /* ---- start ---- */
  addEventListener('scroll', () => { draw(); smoke?.reset(); }, { passive: true });
  addEventListener('resize', () => { // a phone's address bar sliding away is not a new layout
    if (innerWidth === width && Math.abs(innerHeight - height) < 120 && innerWidth <= 760) return;
    width = innerWidth; height = innerHeight; measure();
  });
  addEventListener('teacafe-theme', () => { choose(); draw(); drift(); });
  document.addEventListener('visibilitychange', () => { drift(); if (document.hidden) rest(-1); else draw(); });
  new MutationObserver(() => { base = ''; measure(); drift(); }).observe(root, { attributes: true, attributeFilter: ['data-text-size', 'data-motion'] });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { base = ''; measure(); drift(); });
  document.fonts?.ready.then(measure);
  width = innerWidth; height = innerHeight;
  measure();
  drift();
})();
