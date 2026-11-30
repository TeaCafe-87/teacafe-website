/* Rules page: the single-stele view, done as a rubbing (拓印).
 *
 * Opening a stele freezes the film frame on screen into a canvas and zooms into that very stele
 * (no drawn stand-in); the rest of the garden sinks into fog. Beside it the finished rubbing comes
 * off the stone by itself: the inked sheet, white characters on black, is revealed top to bottom
 * (nothing to scrub, no button). Opening a stele counts as rubbing it (rules-scene.js stores it).
 *
 *   TeaRulesRubbing.open({ index, items: [{ title, body(html) }], rects: [{ x, y, w, h }] (stage px),
 *                          image: <video>, size: [W, H], view: { w, h }, theme, isRubbed(i), onRubbed(i), onClose(i) })
 *   TeaRulesRubbing.go(i) / close() / isOpen()
 *
 * The arrows beside the stele, ← →, the wheel or a swipe walk the garden; Esc, × or a tap on the scene goes back.
 * A modal <dialog> ([data-scene-panel]): the page behind is inert, journey-nav stands down and the
 * topbar stays hidden; the URL carries #rule-n while open so it can be shared.
 */
(() => {
  'use strict';
  const root = document.documentElement;
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reducedQuery.matches || root.dataset.motion === 'reduced';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const INK = '24, 27, 31';

  let dlg, sceneCanvas, fog, sheet, stone, inkCanvas, ink, titleH, titleEl, bodyEl, prevBtn, nextBtn;
  let opts = null, index = 0;

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'rules-rubbing';
    dlg.dataset.scenePanel = '';
    dlg.setAttribute('aria-labelledby', 'rules-rubbing-title');
    dlg.innerHTML = `
      <canvas class="rules-rubbing-scene" aria-hidden="true"></canvas>
      <div class="rules-rubbing-fog" aria-hidden="true"></div>
      <div class="rules-rubbing-sheet">
        <div class="rules-rubbing-stone">
          <canvas class="rules-rubbing-ink" aria-hidden="true"></canvas>
          <h2 class="rules-rubbing-title" id="rules-rubbing-title"><span class="rules-rubbing-name"></span></h2>
          <p class="rules-rubbing-body"></p>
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
    prevBtn = $('.rules-rubbing-arrow.is-prev'); nextBtn = $('.rules-rubbing-arrow.is-next');

    prevBtn.addEventListener('click', () => go(index - 1));
    nextBtn.addEventListener('click', () => go(index + 1));
    $('.rules-rubbing-close').addEventListener('click', () => close());
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
    });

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

  // The inked sheet: near-black with a little stone grain left in it (drawn once per size).
  function sizeInk() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = inkCanvas.clientWidth, h = inkCanvas.clientHeight;
    inkCanvas.width = Math.round(w * dpr); inkCanvas.height = Math.round(h * dpr);
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.fillStyle = `rgba(${INK}, .92)`;
    ink.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ink.fillStyle = `rgba(242, 232, 210, ${0.03 + Math.random() * 0.05})`;
      ink.beginPath(); ink.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 3.5, 0, Math.PI * 2); ink.fill();
    }
  }
  // Lift the sheet off the stone again for this stele: the CSS reveal replays.
  function reveal() {
    sheet.classList.remove('is-done');
    void sheet.offsetWidth;
    sheet.classList.add('is-done');
    opts.onRubbed?.(index);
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
    sizeInk();
    reveal();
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
    paintScene();
    // Start from the untouched frame, then glide in.
    sceneCanvas.style.transition = 'none';
    sceneCanvas.style.transform = 'none';
    dlg.showModal();
    fill();
    requestAnimationFrame(() => requestAnimationFrame(() => { frame(true); dlg.classList.add('is-in'); }));
    dlg.querySelector('.rules-rubbing-close').focus({ preventScroll: true });
  }

  function close() {
    if (!dlg?.open) return;
    dlg.classList.remove('is-in');
    sceneCanvas.style.transform = 'none';
    const at = index;
    const end = () => {
      dlg.close();
      try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* rate limited */ }
      opts?.onClose?.(at);
      opts = null;
    };
    if (reduced()) end(); else setTimeout(end, 520);
  }

  window.TeaRulesRubbing = { open, close, go, isOpen: () => Boolean(dlg?.open) };
})();
