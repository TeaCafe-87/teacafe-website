/* Careers page (careers.css): a handscroll moved sideways by scrolling down. One brush line runs through all of it
 * and turns into each career's tools. The line is drawn from the points in FIGURES; a new career is one more
 * <section class="leaf"> in careers.html plus one more entry in FIGURES. Gestures: journey-nav.js. */
(() => {
  'use strict';
  const root = document.documentElement, main = document.querySelector('.careers');
  if (!main) return;
  const $ = (s) => main.querySelector(s), $$ = (s) => [...main.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  const night = () => document.body.classList.contains('theme-night');
  const token = (n) => getComputedStyle(document.body).getPropertyValue(n).trim();

  /* ---- the drawings: points of one line, 1000 wide, resting on y = 430; null marks a corner ----
   * wash = [colour, x, y, radius]; span = the drawing's own width, for the small ones on the title leaf */
  const _ = null;
  const FIGURES = [
    { wash: ['#c0875a', 500, 350, 230], span: [206, 806], line: [[0, 430], [300, 432], [560, 430], [640, 425], [706, 375], [735, 312], [740, 272], _, [772, 268], [806, 284], [796, 318], [742, 322], _, [740, 272], _, [640, 300], [500, 309], [360, 300], [262, 272], _, [360, 246], [455, 238], [462, 205], [432, 170], [466, 128], [506, 92], [482, 50], [450, 62], [462, 96], [520, 124], [548, 160], [520, 200], [540, 237], [640, 246], [740, 272], _, [640, 304], [500, 314], [360, 304], [262, 274], _, [228, 270], [196, 286], [206, 320], [262, 322], _, [272, 330], [300, 385], [366, 428], [500, 440], [760, 432], [1000, 430]] },
    { wash: ['#7fa0b4', 500, 250, 220], span: [332, 668], line: [[0, 430], [180, 432], [362, 430], _, [400, 338], _, [332, 336], _, [334, 220], [332, 112], _, [478, 112], _, [484, 56], [516, 56], [522, 112], _, [668, 112], _, [666, 220], [668, 336], _, [500, 340], [332, 337], _, [332, 300], _, [380, 262], [418, 196], [446, 226], [470, 262], [508, 208], [552, 158], [584, 214], [628, 276], [668, 296], _, [668, 337], _, [600, 338], _, [640, 430], _, [760, 428], [1000, 430]] },
    { wash: ['#8d7fae', 530, 310, 220], span: [167, 837], line: [[0, 430], [85, 431], [167, 430], _, [165, 330], [169, 246], _, [223, 240], [227, 205], [201, 170], [217, 128], [261, 112], [303, 134], [309, 176], [281, 206], [289, 240], [339, 246], _, [343, 340], [339, 430], _, [255, 433], [169, 430], _, [167, 392], _, [255, 395], [341, 392], _, [405, 360], [461, 290], [523, 250], [573, 280], [565, 336], [517, 344], [495, 304], [525, 232], [595, 196], [647, 236], [657, 300], _, [657, 430], _, [745, 433], [835, 430], _, [837, 300], _, [745, 298], [657, 300], _, [657, 345], _, [720, 347], _, [720, 370], _, [773, 370], _, [773, 345], _, [720, 346], _, [837, 345], _, [837, 430], _, [1000, 430]] },
    { wash: ['#b86a45', 500, 360, 220], span: [288, 712], line: [[0, 430], [200, 432], [290, 430], _, [292, 320], [288, 206], _, [380, 204], _, [382, 96], _, [352, 94], _, [354, 72], _, [470, 72], _, [470, 94], _, [446, 96], _, [448, 204], _, [580, 206], [712, 204], _, [710, 320], [712, 430], _, [620, 432], _, [618, 340], [570, 282], [500, 264], [430, 282], [384, 340], [382, 430], _, [430, 432], _, [418, 392], [446, 350], [460, 382], [486, 350], [500, 300], [528, 350], [534, 384], [558, 356], [584, 396], [570, 432], _, [720, 430], [1000, 430]] },
    { wash: ['#7f9c78', 430, 310, 200], span: [254, 800], line: [[0, 430], [170, 432], [370, 432], [286, 398], [254, 330], [282, 264], [354, 222], [338, 186], [342, 136], [380, 102], [400, 96], [396, 66], [420, 44], [444, 60], [420, 78], [408, 98], [442, 108], [470, 146], [468, 190], [446, 222], [516, 262], [550, 330], [518, 398], [440, 432], [590, 430], [674, 420], [702, 340], [698, 262], _, [650, 258], [614, 220], [658, 216], [698, 256], _, [704, 190], [718, 132], _, [688, 100], [720, 60], [740, 104], [718, 134], _, [706, 250], _, [750, 250], [792, 206], [746, 206], [706, 246], _, [704, 330], _, [756, 336], [800, 296], [750, 286], [704, 326], _, [700, 390], [740, 428], [1000, 430]] },
  ];

  /* ---- brush ---- */
  function trace(line) {   // Catmull-Rom through the points, broken at the corners
    const runs = [[]], out = [];
    for (const p of line) if (p) runs.at(-1).push(p); else runs.push([runs.at(-1).at(-1)]);
    for (const s of runs) for (let i = 0; i < s.length - 1; i++) {
      const p0 = s[i - 1] || s[i], p1 = s[i], p2 = s[i + 1], p3 = s[i + 2] || p2, n = Math.max(2, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3.5 | 0);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        out.push([0, 1].map((d) => .5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t)));
      }
    }
    return out;
  }
  const TRACED = FIGURES.map((f) => trace(f.line));
  const straight = (a, b, y) => Array.from({ length: Math.max(0, Math.ceil((b - a) / 4)) }, (v, i) => [a + i * 4, y]);
  const uneven = (i) => Math.sin(i * .031) * .5 + Math.sin(i * .0117 + 2) * .35 + Math.sin(i * .11) * .15;
  // A held brush: the stroke is thick across the nib and thin along it.
  const inked = (pts, w) => pts.map(([x, y, m = 1], i) => {
    const a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 3)];
    return [x, y, m * w * (.75 + 1.15 * Math.abs(Math.sin(Math.atan2(b[1] - a[1], b[0] - a[0]) - .7)) + .42 * uneven(i))];
  });
  function stroke(g, pts, end, dx, width, boil = 0) {
    g.lineCap = 'round';
    for (let k = 1; k < end; k++) {
      const p = pts[k - 1], q = pts[k], x = q[0] + dx;
      if (x < -20 || x > width + 20 || Math.abs(q[0] - p[0]) > 60) continue;
      g.lineWidth = Math.max(.5, (q[2] + .3 * Math.sin(k * .19 + boil * 2.1)) * clamp((end - k) / 26, .35));
      g.beginPath(); g.moveTo(p[0] + dx, p[1] + .45 * Math.sin((k - 1) * .13 + boil * 1.7)); g.lineTo(x, q[1] + .45 * Math.sin(k * .13 + boil * 1.7)); g.stroke();
    }
  }
  function wash(g, [colour, x, y, r], place, a) {   // four soft pools that run into each other
    const [ox, oy, k] = place, cx = ox + x * k, cy = oy + y * k, R = r * k * (.7 + .5 * a), deep = night() ? '5c' : '66';
    g.globalAlpha = a;
    for (const [dx, dy, m] of [[0, 0, 1], [-.42, .22, .72], [.46, .1, .66], [.1, -.4, .55]]) {
      const px = cx + dx * R, py = cy + dy * R, pool = g.createRadialGradient(px, py, 0, px, py, R * m);
      pool.addColorStop(0, colour + deep); pool.addColorStop(.7, colour + '2a'); pool.addColorStop(1, colour + '00');
      g.fillStyle = pool; g.fillRect(px - R * m, py - R * m, 2 * R * m, 2 * R * m);
    }
    g.globalAlpha = 1;
  }
  function size(canvas, w, h) {
    const d = Math.min(2, devicePixelRatio || 1), g = canvas.getContext('2d');
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    return g;
  }

  /* ---- layout ---- */
  const hand = $('[data-scroll]'), view = $('[data-view]'), strip = $('[data-strip]'), roller = $('[data-roller]'), ink = $('[data-ink]');
  const leaves = [...strip.children], sections = [...main.children].filter((el) => el.matches('.after')), stripNav = $('.strip-nav');
  const last = leaves.length - 1;
  let G = null, hills = null, boil = 0, pen = 0, penTo = 0, raf = 0, shown = -1, over = 0, braked = 0, hot = -1;
  const topOf = (el) => el.getBoundingClientRect().top + scrollY;
  function measure() {
    const scale = parseFloat(getComputedStyle(root).getPropertyValue('--text-scale')) || 1;
    main.classList.add('is-scroll');
    const W = root.clientWidth, H = view.clientHeight, tall = W < H * .95;
    main.classList.toggle('is-tall', tall);
    strip.style.setProperty('--w', `${W}px`);
    main.style.setProperty('--base', '50%');
    const words = Math.max(...$$('.leaf-words').map((el) => el.offsetHeight));
    const nav = stripNav.offsetHeight + 14;
    // Tall: the words take what they need, the drawing gets the rest. Wide: the words stand on the line.
    const base = tall ? Math.min(H * .42, H - words - nav - 22) : Math.max(H * .84, Math.min(H - nav - 8, words + 40));
    const wide = Math.max(...$$('.leaf-title .picks, .strip-nav').map((el) => el.scrollWidth - el.clientWidth));
    const fits = !reduced() && scale <= 1.5 && wide <= 14 && (tall ? base >= 128 : words <= base - 38);
    main.classList.toggle('is-scroll', fits);
    main.style.setProperty('--base', `${base}px`);
    if (!fits) { G = null; hand.style.removeProperty('--travel'); drawFigures(); return; }
    const step = Math.floor(innerHeight * 1.3);   // within journey-nav's short glide
    hand.style.setProperty('--travel', `${step * last}px`);
    const k = tall ? Math.min(W * .92 / 700, (base - 16) / 400) : Math.min(W * .5 / 700, (base - 40) / 400);
    const place = [(tall ? W * .48 : W * .29) - 500 * k, base - 430 * k, k];
    // One line: the five small drawings on the title leaf, then each leaf's own.
    const low = tall ? H * .74 : base, x0 = W * .06, cell = W * (tall ? .82 : .74) / 5, small = Math.min(cell / 640, H * .42 / 430);
    main.style.setProperty('--fig-h', `${400 * small}px`);
    const pts = [], ends = [];
    TRACED.forEach((t, i) => {
      const [a, b] = FIGURES[i].span, mid = x0 + cell * (i + .5), left = mid - (b - a) / 2 * small;
      pts.push(...straight(x0 + cell * i, left - 8 * small, low), ...t.filter((p) => p[0] >= a - 8 && p[0] <= b + 8).map(([x, y]) => [left + (x - a) * small, low + (y - 430) * small, tall ? .7 : .62]));
    });
    const from = pts.at(-1)[0];
    for (let x = from; x < W; x += 4) pts.push([x, low + (base - low) * ease(clamp((x - from) / (W - from)))]);
    ends.push(pts.length);
    TRACED.forEach((t, i) => {
      const at = (i + 1) * W;
      pts.push(...straight(at, at + place[0], base), ...t.map(([x, y]) => [at + place[0] + x * k, place[1] + y * k]), ...straight(at + place[0] + 1000 * k, at + W, base));
      ends.push(pts.length);
    });
    pts.push(...straight((last + 1) * W, (last + 1.1) * W, base));   // paper to spare for the brake
    ends[last] = pts.length;
    G = { W, H, tall, step, place, ends, base, small, low, cell, x0, pts: inked(pts, (tall ? 2.1 : 2.7) * Math.max(.62, k)) };
    hills = null; shown = -1;
    drawScroll();
  }

  /* ---- plain sections: each leaf has its drawing in place ---- */
  function drawFigures() {
    $$('.leaf-fig').forEach((c, i) => {
      const w = c.clientWidth, h = c.clientHeight, g = size(c, w, h);
      if (!w) return;
      g.strokeStyle = token('--tc-ink');
      const put = (t, [a, b], dx, cw, k, y) => { const s = inked(t.filter((p) => p[0] >= a - 8 && p[0] <= b + 8).map(([px, py]) => [dx + cw / 2 + (px - (a + b) / 2) * k, y + (py - 430) * k]), 2.4 * Math.max(.6, k)); stroke(g, s, s.length, 0, w); };
      if (!i) { FIGURES.forEach((f, n) => put(TRACED[n], f.span, w / 5 * n, w / 5, Math.min(w / 5 / 700, (h - 10) / 400), h - 8)); return; }
      const f = FIGURES[i - 1], k = Math.min(w / 760, (h - 60) / 400), y = h - 44;
      wash(g, f.wash, [w / 2 - (f.span[0] + f.span[1]) / 2 * k, y - 430 * k, k], 1);
      put(TRACED[i - 1], f.span, 0, w, k, y);
    });
  }

  /* ---- far hills: a pale wash behind the line, moving slower than the paper ---- */
  const DRIFT = .13;
  function paintHills() {
    const { W, H, base, tall } = G, w = Math.ceil(W * (1 + DRIFT * (last + .1))), c = document.createElement('canvas'), g = c.getContext('2d'), low = tall ? H * .74 : base;
    c.width = w; c.height = Math.ceil(H);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, unit = Math.min(H, W * .7);
    for (const [n, height, alpha] of [[1.1, .38, .13], [1.7, .27, .17], [2.4, .16, .15]]) {
      const count = Math.round(w / unit * n * 1.6);
      for (let i = 0; i < count; i++) {
        const cx = (i + .5 + (rnd() - .5) * .9) * w / count, half = unit * (.2 + rnd() * .26), top = low - unit * height * (.45 + rnd() * .65), lean = (rnd() - .5) * .5, jag = rnd() * 9;
        g.beginPath(); g.moveTo(cx - half, low);
        for (let s = -1; s <= 1.001; s += .04) {
          const rise = Math.pow(Math.max(0, 1 - Math.abs(s - lean * (1 - s * s) * .6) ** 1.6), 1.25) + .035 * Math.sin(s * 9 + jag) * (1 - s * s) + .018 * Math.sin(s * 23 + jag * 2) * (1 - s * s);
          g.lineTo(cx + s * half, low - (low - top) * Math.max(0, rise));
        }
        const tint = i % 4 === 1 ? '178 132 74' : night() ? '128 154 196' : '74 112 138', mist = g.createLinearGradient(0, top, 0, low);
        mist.addColorStop(0, `rgb(${tint} / ${alpha * (night() ? 1.25 : 1.3)})`); mist.addColorStop(.45, `rgb(${tint} / ${alpha * .5})`); mist.addColorStop(.92, `rgb(${tint} / 0)`);
        g.fillStyle = mist; g.fill();
      }
    }
    return c;
  }

  function drawScroll() {
    if (!G) return;
    const { W, H, step, place, ends, pts, tall } = G, still = clamp((scrollY - topOf(hand)) / step, 0, last), at = still + over, i = Math.floor(still), part = still - i;
    strip.style.transform = `translate3d(${-at * W}px,0,0)`;
    roller.style.transform = `translate3d(${at > last - 1 ? ease(at - last + 1) * 130 : 0}%,0,0)`;
    penTo = i >= last ? ends[last] : ends[i] + (ends[i + 1] - ends[i]) * part;
    const near = Math.round(still);
    if (near !== shown) {
      shown = near;
      stripNav.classList.toggle('is-on', near > 0);
      [...stripNav.children].forEach((a, n) => a.toggleAttribute('data-current', n === near - 1));
    }
    if (scrollY > topOf(hand) + step * last + H) return;    // the scroll is out of sight
    const g = size(ink, W, H);
    hills ||= paintHills();
    g.globalAlpha = tall ? 1 - .75 * clamp(at) : 1;
    g.drawImage(hills, -at * W * DRIFT, 0);
    g.globalAlpha = 1;
    if (!tall) {                                            // mist behind the words, so no hill runs through them
      g.globalCompositeOperation = 'destination-out';
      for (let n = Math.max(1, i); n <= i + 1; n++) {
        const x = (n - at) * W + W * .42, mist = g.createLinearGradient(x, 0, x + W * .68, 0);
        for (const [stop, a] of [[0, 0], [.2, .86], [.8, .86], [1, 0]]) mist.addColorStop(stop, `rgb(0 0 0 / ${a})`);
        g.fillStyle = mist; g.fillRect(x, 0, W * .68, H);
      }
    }
    g.globalCompositeOperation = 'destination-over';        // the sky goes in behind
    const moon = tall ? 1 - clamp(at * 1.6) : 1;             // tall: the words take its place
    if (night() && moon) {
      g.globalAlpha = moon;
      const r = Math.min(W, H) * .055, x = W * (tall ? .3 : .47) - at * W * .06, y = H * (tall ? .4 : .14), glow = g.createRadialGradient(x, y, r * .6, x, y, r * 4);
      glow.addColorStop(0, 'rgb(214 224 246 / 26%)'); glow.addColorStop(1, 'rgb(170 190 230 / 0%)');
      g.fillStyle = '#f1e8cf'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = glow; g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
      g.globalAlpha = 1;
    }
    g.fillStyle = token('--tc-paper'); g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    FIGURES.forEach((f, n) => {
      const a = ease(clamp((at - n) * 1.6 - .6)), dx = (n + 1 - at) * W;
      if (a && Math.abs(dx) < W * 1.2) wash(g, f.wash, [dx + place[0], place[1], place[2]], a);
    });
    if (hot >= 0 && at < 1) {                                 // the drawing under the pointer takes its colour
      const f = FIGURES[hot], k = G.small;
      wash(g, f.wash, [G.x0 + G.cell * (hot + .5) - (f.span[0] + f.span[1]) / 2 * k - at * W, G.low - 430 * k, k], 1);
    }
    g.strokeStyle = token('--tc-ink');
    stroke(g, pts, Math.round(pen), -at * W, W, boil);
  }
  // The pen follows the scroll a moment behind, so a tool is still being finished as its leaf arrives.
  function run(now) {
    raf = 0;
    if (!G) return;
    const dt = Math.min(64, now - (run.at || now)); run.at = now;
    pen += (penTo - pen) * (1 - Math.exp(-dt / 260));
    if (Math.abs(penTo - pen) < 1) pen = penTo;
    if (over && now - braked > 60) over = Math.abs(over) < .001 ? 0 : over * Math.exp(-dt / 60);   // a new gesture cut the brake short
    drawScroll();
    if (pen !== penTo || over) raf = requestAnimationFrame(run); else run.at = 0;
  }
  const wake = () => { if (G && !raf) raf = requestAnimationFrame(run); };
  // The line is redrawn a few times a second with a slightly different hand, so it stays alive.
  setInterval(() => { if (G && !document.hidden && scrollY < topOf(hand) + hand.offsetHeight) { boil = (boil + 1) % 97; wake(); } }, 190);

  /* ---- moving through it ---- */
  // Leaf to leaf is a glide, like the home page's scrolls; everything below the handscroll scrolls freely.
  const maxY = () => root.scrollHeight - innerHeight, leafY = (i) => topOf(hand) + i * G.step;
  const below = () => Math.round(topOf(sections[0]));
  const nav = window.TeaJourneyNav?.({
    stops: () => [...leaves.map((el, i) => leafY(i)), below(), maxY()],
    paused: () => !G,
    free(dir) {
      const y = scrollY, limit = dir > 0 ? maxY() : below();
      return y >= below() - 2 && (limit - y) * dir > 2 ? limit : null;
    },
  });
  function yOf(id) {
    const el = document.getElementById(id), i = leaves.indexOf(el);
    if (id === 'careers') return 0;
    return !el || !main.contains(el) ? null : Math.min(maxY(), Math.round(G && i >= 0 ? leafY(i) : topOf(el)));
  }
  const travel = (y) => (nav && !reduced() ? nav.glide(y, { duration: 1100 }) : scrollTo({ top: y, behavior: 'instant' }));
  // A tap on a career runs there and brakes: the scroll arrives still moving, slides a little past, and springs back.
  const BRAKE = 700, SPEED = .0013, WAVE = .0115, CALM = .0065;   // ms; screens per ms on arrival; swing and settling per ms
  function brakeTo(y) {
    const screens = (y - scrollY) / (G ? G.step : innerHeight), far = Math.abs(screens);
    if (!nav || reduced() || far < .1) return travel(y);
    const run = clamp(780 + far * 110, 800, 1400), slope = Math.min(1.4, SPEED * run / far);
    nav.glide(y, { duration: run + BRAKE, ease(k) {
      const t = k * (run + BRAKE), u = Math.min(1, t / run), late = t - run;
      const slip = late <= 0 || k >= 1 ? 0 : slope * far / run / WAVE * Math.exp(-CALM * late) * Math.sin(WAVE * late);
      braked = performance.now();
      if (G) { over = slip * Math.sign(screens); wake(); }   // the paper slips inside the window; the page itself stays put
      return late <= 0 ? u * u * (3 - 2 * u) + slope * (u * u * u - u * u) : 1 + (G ? 0 : slip / far);
    } });
  }
  const picks = $('.picks');
  for (const [type, on] of [['pointerover', true], ['pointerleave', false], ['focusin', true], ['focusout', false]]) picks.addEventListener(type, (e) => {
    hot = on && e.pointerType !== 'touch' ? [...picks.children].indexOf(e.target.closest('a')) : -1; wake();
  });
  main.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-pane]'), link = e.target.closest('a[href^="#"]');
    if (tab) pick(tab);
    if (!link) return;
    const y = yOf(link.hash.slice(1));
    if (y === null) return;
    e.preventDefault();
    if (link.dataset.build) window.TeaBlueprint?.show(Number(link.dataset.build));
    history.replaceState(null, '', link.hash);
    if (link.hash.startsWith('#career-')) brakeTo(y); else travel(y);
  });
  function pick(tab) {
    const words = tab.closest('.leaf-words'), n = Number(tab.dataset.pane);
    words.querySelectorAll('[data-pane]').forEach((b) => b.setAttribute('aria-pressed', b === tab));
    words.querySelectorAll('.leaf-pane').forEach((p, i) => p.classList.toggle('is-on', i === n));
  }
  main.classList.add('has-tabs');
  $$('[data-pane="0"]').forEach(pick);
  // Sideways too: arrow keys, and a finger across the paper.
  addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!dir || !G || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || document.querySelector('dialog[open], [data-frame-open]') || (e.target instanceof Element && e.target.closest('input, textarea, select, canvas')) || scrollY > leafY(last) + 8) return;
    e.preventDefault(); nav?.go(dir);
  });
  let finger = null;
  strip.addEventListener('touchstart', (e) => { finger = G && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  strip.addEventListener('touchend', (e) => {
    if (!finger) return;
    const dx = finger[0] - e.changedTouches[0].clientX, dy = finger[1] - e.changedTouches[0].clientY;
    finger = null;
    if (Math.abs(dx) > 40 && Math.abs(dy) <= 36) nav?.go(Math.sign(dx));
  }, { passive: true });
  // Tab into another leaf brings it on screen.
  strip.addEventListener('focusin', (e) => {
    const i = leaves.findIndex((el) => el.contains(e.target));
    if (G && e.target.matches(':focus-visible') && Math.abs(scrollY - leafY(i)) > 8) { nav?.stop(); scrollTo({ top: leafY(i), behavior: 'instant' }); }
  });

  const smoke = window.TeaInkFluid?.attach($('[data-smoke]'), { video: ink, active: () => Boolean(G) && !nav?.gliding() && pen === penTo });
  addEventListener('scroll', () => { if (!G) return; if (scrollY < leafY(last) + G.H * 1.1) wake(); smoke?.reset(); }, { passive: true });
  // Below the scroll (and without it) the page is plain paper: the thin ink of the other plain pages.
  let tint = [0, 0, 0, 0], read = 0;
  const plain = window.TeaInkFluid?.attach($('.page-ink'), {
    active: () => !G || scrollY > leafY(last) + 8,
    ink() {
      if (performance.now() - read > 200) { read = performance.now(); tint = [...getComputedStyle($('.page-ink')).color.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255), .13]; }
      return tint;
    },
  });
  addEventListener('scroll', () => plain?.reset(), { passive: true });
  let width = innerWidth, height = innerHeight;
  function relayout() {   // keeps the leaf that was on screen
    const at = G ? clamp((scrollY - topOf(hand)) / G.step, 0, last) : null, inside = G && scrollY <= leafY(last) + 2;
    measure();
    if (inside && G) scrollTo({ top: leafY(at), behavior: 'instant' });
    pen = penTo; wake();
  }
  addEventListener('resize', () => {   // a phone's address bar sliding away is not a new layout
    if (innerWidth === width && Math.abs(innerHeight - height) < 120 && innerWidth <= 760) return;
    width = innerWidth; height = innerHeight; relayout();
  });
  addEventListener('teacafe-theme', () => { hills = null; if (G) wake(); else drawFigures(); });
  new MutationObserver(relayout).observe(root, { attributes: true, attributeFilter: ['data-text-size', 'data-motion'] });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', relayout);
  document.fonts?.ready.then(relayout);
  measure();
  const jump = () => { const y = location.hash ? yOf(decodeURIComponent(location.hash.slice(1))) : null; if (y !== null) scrollTo({ top: y, behavior: 'instant' }); return y !== null; };
  if (jump()) { pen = penTo; } else pen = 0;
  // The browser's own move to the hash can still be under way: settle after it.
  addEventListener('load', () => { jump(); setTimeout(() => { const y = scrollY; if (G && y < leafY(last) && Math.abs(y - leafY(Math.round(y / G.step))) < G.step * .06) scrollTo({ top: leafY(Math.round(y / G.step)), behavior: 'instant' }); }, 250); }, { once: true });
  addEventListener('hashchange', jump);
  wake();
})();
