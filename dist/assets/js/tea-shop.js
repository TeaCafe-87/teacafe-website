/* Tea shop scene (tea-shop.css): shut front -> ten folding doors open -> the camera walks in and stops
 * at the wall, where market.js writes the prices. Starts on the first scroll, click or key, or after
 * three idle seconds. The wall is ordinary page content; without the scene it is simply shown.
 * Distances are pixels of the 1536x1024 drawing. */
(() => {
  'use strict';
  const stage = document.querySelector('[data-shop]');
  if (!stage) return;
  const root = document.documentElement, find = (name) => stage.querySelector(`[data-shop-${name}]`);
  const inside = find('inside'), front = find('front'), dark = find('dark'), glow = find('glow'), sign = find('sign'), wall = find('wall'), doors = find('doors');
  const shadows = [...stage.querySelectorAll('.shop-shadow')];
  const IDLE = 3000, END = 4.4, LEAF = 132.5, SEAMS = [95, 227, 364, 498, 633, 768, 903, 1036, 1170, 1308];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  const clamp = (t) => Math.max(0, Math.min(1, t));
  const inOut = (t) => (t = clamp(t), t * t * t * (t * (6 * t - 15) + 10)), out = (t) => 1 - (1 - clamp(t)) ** 3;

  const leaves = [0, 1].flatMap((side) => [0, 1, 2, 3, 4].map((k) => {
    const el = document.createElement('div');
    el.className = 'shop-leaf'; el.innerHTML = '<u></u><b></b><em></em><s></s><s></s>';
    el.children[1].style.backgroundPosition = `-${SEAMS[side ? 9 - k : k] + 2}px -320px`;
    doors.append(el);
    return { el, face: el.children[1], side, k };
  }));

  let phase = 'shut', view = null, frame = 0, idle = 0;

  function measure() {
    const W = stage.clientWidth, scale = parseFloat(getComputedStyle(root).getPropertyValue('--text-scale')) || 1;
    const fits = innerHeight >= 540 && scale <= (W <= 760 || W < innerHeight * .8 ? 1 : 1.25); // enlarged text outgrows the one-column wall
    stage.classList.toggle('is-scene', fits);
    if (!fits) { view = null; stage.removeAttribute('style'); return; }
    const V = stage.clientHeight, portrait = W / V < .856;
    stage.classList.toggle('is-portrait', portrait);
    // The first view shows the whole front, always with the sign in it; the last one shows beam, wall and counter.
    // The topbar comes and goes over the picture: the sign and the wall stay clear of its height.
    const bar = parseFloat(getComputedStyle(root).getPropertyValue('--tc-topbar'));
    const from = Math.max(W / 1536, V / (portrait ? 1000 : 864)), to = Math.max(V / 528, W / 1335);
    view = { W, V, from, to, y: Math.min(512, 150 + (V / 2 - bar) / from), end: Math.min(507, 304 + (V / 2 - bar) / to) };
    const left = Math.max(portrait ? 20 : 28, W / 2 - 361 * to), top = V / 2 + (304 - view.end) * to;
    stage.style.cssText = `--shop-x:${left}px;--shop-y:${top}px;--shop-h:${409 * to}px`;
  }

  function at(t) {
    const { W, V, from, to, y, end } = view;
    const turn = (7 * out((t - .5) / .45) + 75 * inOut((t - 1.05) / 1.75)) * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn); // a gap first, then the whole row folds
    for (const { el, face, side, k } of leaves) {
      const x = side ? 1430 - (k + 1) * LEAF * c : 105 + k * LEAF * c, z = (k % 2) !== side ? LEAF * s : 0, angle = (k % 2) !== side ? turn : -turn;
      el.style.transform = `translate3d(${x}px,0,${z}px) rotateY(${angle}rad)`;
      face.style.filter = `brightness(${.88 * (angle > 0 ? 1 - .62 * s : 1 - .22 * s)}) saturate(.95)`;
    }
    for (const el of shadows) { el.style.width = `${5 * LEAF * c + 26}px`; el.style.opacity = .55 * Math.min(1, s * 1.5); }
    const light = inOut((t - .7) / 1.9), walk = inOut((t - 1.75) / 2.45);
    dark.style.opacity = 1 - light; glow.style.opacity = light;
    // The front grows faster than the room behind it, which is what makes it a walk.
    const cy = y + (end - y) * walk, place = (zoom) => `translate(${W / 2 - 768 * zoom}px,${V / 2 - cy * zoom}px) scale(${zoom})`;
    inside.style.transform = place(from * (to / from) ** walk);
    front.style.transform = sign.style.transform = place(from * (to * 1.86 / from) ** walk);
    wall.style.opacity = inOut((t - 3.5) / .9);
  }

  function finish() {
    cancelAnimationFrame(frame); clearTimeout(idle); phase = 'open';
    if (view) at(END);
    stage.classList.add('is-open'); wall.style.opacity = '';
  }
  function play() {
    if (phase !== 'shut') return;
    clearTimeout(idle);
    if (!view || reduced()) return finish();
    phase = 'opening';
    let t = .35, last = performance.now(); // the first .5s of the timeline is still
    const step = (now) => {
      t += Math.min(50, now - last) / 1000; last = now;
      if (t >= END) return finish();
      at(t); frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  const relayout = () => { measure(); if (!view || reduced()) finish(); else if (phase !== 'opening') at(phase === 'open' ? END : 0); };

  // The first scroll is spent on the doors; a click while they open goes straight to the wall.
  const hold = (event) => { if (phase === 'open' || document.querySelector('[data-frame-open]')) return; if (event.cancelable) event.preventDefault(); play(); };
  stage.addEventListener('wheel', hold, { passive: false });
  stage.addEventListener('touchmove', hold, { passive: false });
  addEventListener('scroll', () => { if (scrollY > 2 && phase === 'shut') finish(); }, { passive: true });
  stage.addEventListener('click', () => { if (phase === 'opening') finish(); else play(); });
  stage.addEventListener('focusin', () => { if (phase !== 'open') finish(); });
  addEventListener('keydown', (event) => {
    if (phase === 'open' || event.target !== document.body || document.querySelector('dialog[open], [data-frame-open]')) return;
    if (['ArrowDown', 'PageDown', 'End', ' ', 'Enter'].includes(event.key)) { event.preventDefault(); play(); }
  });

  history.scrollRestoration = 'manual'; // a restored position would count as a scroll
  let width = innerWidth, height = innerHeight;
  addEventListener('resize', () => { // a phone's address bar sliding away is not a new layout
    if (innerWidth === width && Math.abs(innerHeight - height) < 120 && innerWidth <= 760) return;
    width = innerWidth; height = innerHeight; relayout();
  });
  new MutationObserver(relayout).observe(root, { attributes: true, attributeFilter: ['data-text-size', 'data-motion'] });
  addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); }); // every visit starts at the shut doors

  relayout();
  if (phase === 'open') return;
  const intro = new Promise((done) => { if (!window.teaIntro || window.teaIntro.done) done(); else addEventListener('teacafe-intro-finished', done, { once: true }); });
  const pictures = ['doors.webp', 'interior.webp?v=2', view && stage.classList.contains('is-portrait') ? 'facade-portrait.webp' : 'facade.webp'].map((name) => { const img = new Image(); img.src = `/assets/scenes/market-01/${name}`; return img.decode(); });
  Promise.all([Promise.all(pictures), intro]).then(() => {
    const wait = () => { if (document.hidden) document.addEventListener('visibilitychange', wait, { once: true }); else if (phase === 'shut') idle = setTimeout(play, IDLE); };
    wait();
  }, finish); // a picture that fails to load must not keep the prices behind a shut door
})();
