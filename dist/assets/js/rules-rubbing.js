/* Rules page: the single-stele view, done as a rubbing (拓印).
 *
 * Opening a stele freezes the film frame on screen into a canvas and zooms into that very stele
 * (no drawn stand-in); the rest of the garden sinks into fog. A sheet of rice paper lies beside it.
 * The inscription is printed in the paper's own colour, so it is all but invisible until ink is
 * dabbed over it: sweep the mouse over the paper (or drag a finger) and the rule appears as white
 * characters on black, the way a rubbing comes off a stone. A tap, Enter or "直接拓好" rubs the whole sheet; reduced motion shows
 * it finished. A rubbed stele stays rubbed (rules-scene.js stores it and marks the stele).
 *
 *   TeaRulesRubbing.open({ index, items: [{ title, body(html) }], rects: [{ x, y, w, h }] (stage px),
 *                          image: <video>, size: [W, H], view: { w, h }, theme, isRubbed(i), onRubbed(i), onClose(i) })
 *   TeaRulesRubbing.go(i) / close() / isOpen()
 *
 * The arrows beside the stele, ← →, the wheel or a swipe walk the garden; Esc, × or a tap on the scene goes back.
 * A modal <dialog>: the page behind is inert, journey-nav stands down, the topbar stays pinned
 * (html[data-journey-paused]); the URL carries #rule-n while open so it can be shared.
 */
(() => {
  'use strict';
  const root = document.documentElement;
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reducedQuery.matches || root.dataset.motion === 'reduced';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const INK = '24, 27, 31';

  let dlg, sceneCanvas, fog, sheet, stone, inkCanvas, ink, titleH, titleEl, bodyEl, autoBtn, prevBtn, nextBtn;
  let opts = null, index = 0, cells = null, inked = 0, done = false, sweep = 0;
  const GRID = 22;

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'rules-rubbing';
    dlg.setAttribute('aria-labelledby', 'rules-rubbing-title');
    dlg.innerHTML = `
      <canvas class="rules-rubbing-scene" aria-hidden="true"></canvas>
      <div class="rules-rubbing-fog" aria-hidden="true"></div>
      <div class="rules-rubbing-sheet">
        <div class="rules-rubbing-stone">
          <canvas class="rules-rubbing-ink" tabindex="0" aria-label="宣紙：滑過即可拓下碑文，或按 Enter 直接拓好"></canvas>
          <h2 class="rules-rubbing-title" id="rules-rubbing-title"><span class="rules-rubbing-name"></span></h2>
          <p class="rules-rubbing-body"></p>
        </div>
        <div class="rules-rubbing-tools">
          <button type="button" class="rules-rubbing-auto">直接拓好</button>
        </div>
        <span class="rules-rubbing-stamp" aria-hidden="true">拓</span>
      </div>
      <button type="button" class="rules-rubbing-arrow is-prev" aria-label="上一座碑"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M25 7 C19 13 15 17 11 20 C15 23 19 27 25 33" /></svg></button>
      <button type="button" class="rules-rubbing-arrow is-next" aria-label="下一座碑"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M25 7 C19 13 15 17 11 20 C15 23 19 27 25 33" /></svg></button>
      <button type="button" class="rules-rubbing-close" aria-label="回到規則">×</button>`;
    document.body.append(dlg);
    const $ = (s) => dlg.querySelector(s);
    sceneCanvas = $('.rules-rubbing-scene'); fog = $('.rules-rubbing-fog'); sheet = $('.rules-rubbing-sheet');
    stone = $('.rules-rubbing-stone'); inkCanvas = $('.rules-rubbing-ink'); ink = inkCanvas.getContext('2d');
    titleH = $('.rules-rubbing-title'); titleEl = $('.rules-rubbing-name'); bodyEl = $('.rules-rubbing-body');
    autoBtn = $('.rules-rubbing-auto');
    prevBtn = $('.rules-rubbing-arrow.is-prev'); nextBtn = $('.rules-rubbing-arrow.is-next');

    autoBtn.addEventListener('click', () => autoRub());
    prevBtn.addEventListener('click', () => go(index - 1));
    nextBtn.addEventListener('click', () => go(index + 1));
    $('.rules-rubbing-close').addEventListener('click', () => close());
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
      else if (e.key === 'Enter' && e.target === inkCanvas) { e.preventDefault(); autoRub(); }
    });

    // Ink: a mouse inks just by passing over the paper (no button held); touch inks while dragging.
    // A broad pad, so two quick sweeps are enough. A tap or click rubs the whole sheet.
    let last = null, down = null;
    const stroke = (p) => {
      if (last) {
        const d = Math.hypot(p.x - last.x, p.y - last.y), r = radius();
        const steps = Math.max(1, Math.ceil(d / (r * 0.4)));
        for (let s = 1; s <= steps; s++) dab(last.x + (p.x - last.x) * s / steps, last.y + (p.y - last.y) * s / steps);
      } else dab(p.x, p.y);
      last = p;
      check();
    };
    inkCanvas.addEventListener('pointerdown', (e) => {
      if (done) return;
      if (e.pointerType !== 'mouse') inkCanvas.setPointerCapture(e.pointerId);
      down = point(e);
      stroke(down);
    });
    inkCanvas.addEventListener('pointermove', (e) => {
      if (done || (e.pointerType !== 'mouse' && !down)) return;
      stroke(point(e));
    });
    inkCanvas.addEventListener('pointerup', (e) => {
      if (!down) return;
      const p = point(e), tap = Math.hypot(p.x - down.x, p.y - down.y) < 8;
      down = null;
      if (e.pointerType !== 'mouse') last = null;
      if (tap) autoRub();
    });
    inkCanvas.addEventListener('pointerleave', () => { last = null; });
    inkCanvas.addEventListener('pointercancel', () => { last = null; down = null; });
    // The wheel walks the garden too (one stele per burst of notches).
    let wheelAt = 0;
    dlg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const now = performance.now();
      if (Math.abs(e.deltaY) < 4 || now - wheelAt < 420) return;
      wheelAt = now;
      go(index + (e.deltaY > 0 ? 1 : -1));
    }, { passive: false });

    // The scene behind: a horizontal swipe walks the garden, a tap goes back.
    let sx = null, sy = 0;
    const back = (t) => t === dlg || t === sceneCanvas || t === fog;
    dlg.addEventListener('pointerdown', (e) => { if (back(e.target)) { sx = e.clientX; sy = e.clientY; } });
    dlg.addEventListener('pointerup', (e) => {
      if (sx === null) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
      else if (Math.hypot(dx, dy) < 8) close();
    });
    addEventListener('resize', () => { if (dlg.open) { paintScene(); frame(false); sizeInk(); fitTitle(); } });
  }

  const point = (e) => { const r = inkCanvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const radius = () => clamp(inkCanvas.clientWidth * 0.17, 44, 86);

  function sizeInk() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    inkCanvas.width = Math.round(inkCanvas.clientWidth * dpr);
    inkCanvas.height = Math.round(inkCanvas.clientHeight * dpr);
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (done) fillAll(); else redrawCells();
  }
  function resetInk() {
    cells = new Uint8Array(GRID * GRID); inked = 0; done = false;
    cancelAnimationFrame(sweep);
    sheet.classList.remove('is-done');
    ink.clearRect(0, 0, inkCanvas.width, inkCanvas.height);
  }
  // A dab: a cluster of soft, uneven ink blots, like a pad pressed on paper over stone.
  function dab(x, y, mark = true) {
    const r = radius();
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r * 0.5, rr = r * (0.5 + Math.random() * 0.5);
      const g = ink.createRadialGradient(x + Math.cos(a) * d, y + Math.sin(a) * d, 0, x + Math.cos(a) * d, y + Math.sin(a) * d, rr);
      g.addColorStop(0, `rgba(${INK}, .5)`); g.addColorStop(0.7, `rgba(${INK}, .22)`); g.addColorStop(1, `rgba(${INK}, 0)`);
      ink.fillStyle = g;
      ink.beginPath(); ink.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, 0, Math.PI * 2); ink.fill();
    }
    if (!mark) return;
    const w = inkCanvas.clientWidth, h = inkCanvas.clientHeight;
    const c0 = Math.floor(((x - r) / w) * GRID), c1 = Math.floor(((x + r) / w) * GRID);
    const r0 = Math.floor(((y - r) / h) * GRID), r1 = Math.floor(((y + r) / h) * GRID);
    for (let row = Math.max(0, r0); row <= Math.min(GRID - 1, r1); row++) for (let col = Math.max(0, c0); col <= Math.min(GRID - 1, c1); col++) {
      if (!cells[row * GRID + col]) { cells[row * GRID + col] = 1; inked++; }
    }
  }
  function redrawCells() {   // after a resize, put the ink back roughly where it was
    const w = inkCanvas.clientWidth, h = inkCanvas.clientHeight;
    for (let i = 0; i < cells.length; i++) if (cells[i]) dab(((i % GRID) + 0.5) / GRID * w, (Math.floor(i / GRID) + 0.5) / GRID * h, false);
  }
  function check() { if (!done && inked / cells.length > 0.42) finish(); }   // the rest settles by itself
  function fillAll() {
    const w = inkCanvas.clientWidth, h = inkCanvas.clientHeight;
    ink.fillStyle = `rgba(${INK}, .9)`;
    ink.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {   // stone grain left in the ink
      ink.fillStyle = `rgba(242, 232, 210, ${0.03 + Math.random() * 0.05})`;
      ink.beginPath(); ink.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 3.5, 0, Math.PI * 2); ink.fill();
    }
  }
  function finish() {
    if (done) return;
    done = true;
    fillAll();
    sheet.classList.add('is-done');
    opts.onRubbed?.(index);
  }
  // Rub the whole sheet: a quick zigzag of dabs, then the ink settles.
  function autoRub() {
    if (done) return;
    if (reduced()) { finish(); return; }
    const w = inkCanvas.clientWidth, h = inkCanvas.clientHeight, r = radius();
    const rows = Math.ceil(h / (r * 1.1)), path = [];
    for (let row = 0; row <= rows; row++) {
      const y = (row + 0.5) * (h / (rows + 1));
      for (let c = 0; c <= 8; c++) path.push([(row % 2 ? 8 - c : c) / 8 * w, y + (Math.random() - 0.5) * r * 0.6]);
    }
    const t0 = performance.now(), dur = 850;
    let at = 0;
    cancelAnimationFrame(sweep);
    const stepFn = (now) => {
      const upto = Math.min(path.length, Math.ceil(((now - t0) / dur) * path.length));
      for (; at < upto; at++) dab(path[at][0], path[at][1]);
      if (at < path.length) sweep = requestAnimationFrame(stepFn); else finish();
    };
    sweep = requestAnimationFrame(stepFn);
  }

  // Freeze the film frame under the dialog, cover-fit exactly like the <video> on the stage.
  function paintScene() {
    const dpr = Math.min(devicePixelRatio || 1, 2), v = opts.view;
    sceneCanvas.width = Math.round(v.w * dpr); sceneCanvas.height = Math.round(v.h * dpr);
    sceneCanvas.style.width = `${v.w}px`; sceneCanvas.style.height = `${v.h}px`;
    const [W, H] = opts.size, s = Math.max(v.w / W, v.h / H);
    const c = sceneCanvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    try { c.drawImage(opts.image, (v.w - W * s) / 2, (v.h - H * s) / 2, W * s, H * s); } catch { /* frame not decodable: fog alone */ }
  }
  // Zoom so the stele stands tall where the sheet leaves room (left third; top on phones).
  function frame(animate) {
    const r = opts.rects[index], vw = innerWidth, vh = innerHeight;
    if (!r) return;
    const phone = vw / vh <= 0.75 || vw < 760;
    const tx = phone ? vw * 0.5 : vw * 0.3, ty = phone ? vh * 0.24 : vh * 0.5;
    const want = phone ? vh * 0.3 : vh * 0.58;
    const k = clamp(want / r.h, 1, 3.2);   // the painting is soft past ~3x
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    sceneCanvas.style.transition = animate && !reduced() ? '' : 'none';
    sceneCanvas.style.transform = `translate(${tx - cx * k}px, ${ty - cy * k}px) scale(${k})`;
    fog.style.setProperty('--hx', `${tx}px`); fog.style.setProperty('--hy', `${ty}px`);
    fog.style.setProperty('--hw', `${r.w * k * 1.1 + 60}px`); fog.style.setProperty('--hh', `${r.h * k * 0.75 + 70}px`);
    // Arrows flank the stele itself, at its waist.
    const half = (r.w * k) / 2 + (phone ? 30 : 52);
    prevBtn.style.left = `${tx - half}px`; nextBtn.style.left = `${tx + half}px`;
    prevBtn.style.top = nextBtn.style.top = `${ty}px`;
  }

  function fill() {
    const it = opts.items[index];
    titleEl.textContent = it.title;
    bodyEl.innerHTML = it.body;   // the page's own admin-editable <span> markup (text + <br>)
    prevBtn.disabled = index === 0; nextBtn.disabled = index >= opts.items.length - 1;
    fitTitle();
    resetInk();
    sizeInk();
    if (opts.isRubbed?.(index)) { done = true; fillAll(); sheet.classList.add('is-done'); }
    try { history.replaceState(history.state, '', `#rule-${index + 1}`); } catch { /* rate limited */ }
  }

  // One vertical column, always: shrink the brush title until every character fits the stone's height.
  function fitTitle() {
    titleH.style.fontSize = '';
    const avail = stone.clientHeight - 40, n = [...titleEl.textContent].length || 1;
    const base = parseFloat(getComputedStyle(titleH).fontSize);
    const fit = avail / (n * 1.24);          // 1em glyph + .22em letter-spacing, a little slack
    if (fit < base) titleH.style.fontSize = `${Math.max(18, fit)}px`;
  }

  function go(i) {
    if (!opts || i < 0 || i >= opts.items.length || i === index) return;
    index = i;
    frame(true);
    fill();
  }

  function open(o) {
    if (!dlg) build();
    if (dlg.open) return;
    opts = o; index = o.index;
    dlg.dataset.theme = o.theme;
    root.setAttribute('data-journey-paused', '');
    paintScene();
    // Start from the untouched frame, then glide in.
    sceneCanvas.style.transition = 'none';
    sceneCanvas.style.transform = 'none';
    dlg.showModal();
    fill();
    requestAnimationFrame(() => requestAnimationFrame(() => { frame(true); dlg.classList.add('is-in'); }));
    inkCanvas.focus({ preventScroll: true });
  }

  function close() {
    if (!dlg?.open) return;
    cancelAnimationFrame(sweep);
    dlg.classList.remove('is-in');
    sceneCanvas.style.transform = 'none';
    const at = index;
    const end = () => {
      dlg.close();
      root.removeAttribute('data-journey-paused');
      try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* rate limited */ }
      opts?.onClose?.(at);
      opts = null;
    };
    if (reduced()) end(); else setTimeout(end, 520);
  }

  window.TeaRulesRubbing = { open, close, go, isOpen: () => Boolean(dlg?.open) };
})();
