/* Rules page (rules-01): hotspots over the scroll-scrubbed ink film, lanterns, steles and the seal.
 *
 * The film is a 2D camera flying over one still painting. camera.json (tools/rules-video/render.py)
 * gives each frame's camera [cx, cy, w, layer] and painting coordinates (u, v) for the lanterns and
 * the twelve steles; a point lands on the video at
 *   x = (u - cx) / w * W + W/2,   y = (v - cy) * paintingAspect / w * W + H/2
 * and then on screen through the same object-fit: cover as the <video>. The frame used is the one
 * actually presented (requestVideoFrameCallback), so hotspots never drift from the picture while
 * scrubbing fast. Day and night films share one camera, so a theme switch keeps every position.
 *
 *   lanterns  layer A, p .22-.40: two buttons; each opens its paper panel, lit by the lamp (no line).
 *   steles    layer B, p .62-.90: rule n = stele n (left to right). Hover lights the stele and shows its
 *             title written vertically above; a click opens the rubbing (rules-rubbing.js).
 *   seal      the summit's stamp, remembered in localStorage (a ritual, not a consent record).
 *
 * The copy stays plain HTML (admin-editable, readable without JS); this file only places it.
 * Static scenes (reduced motion, Save-Data, film error) get the stacked page and no hotspots.
 */
(() => {
  'use strict';
  const section = document.querySelector('.rules-scene');
  if (!section) return;
  const root = document.documentElement;
  const stage = section.querySelector('.scroll-scene-stage');
  const portraitQuery = matchMedia('(max-aspect-ratio: 3/4)');
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reducedQuery.matches || root.dataset.motion === 'reduced';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* storage blocked: the ritual just isn't remembered */ } },
  };
  section.dataset.rulesJs = '';
  const LANTERN_P = [0.22, 0.40], STELE_P = [0.62, 0.90];
  // Lantern hit box around its camera.json point, in painting units (the point sits on the lamp body).
  const LANTERN_BOX = { du: 0.016, up: 0.026, down: 0.012 };

  // ---------------------------------------------------------------- rubbed steles (a vermilion dot on each)
  const RUBBED_KEY = 'teacafe-rules-rubbed';
  const rubbed = new Set((() => { try { return JSON.parse(store.get(RUBBED_KEY) || '[]'); } catch { return []; } })().filter(Number.isInteger));
  const items = [...section.querySelectorAll('.rules-steles .rule-list > li')];
  const total = () => Math.min(items.length, 12);
  items.forEach((li, i) => li.style.setProperty('--i', i));
  function renderTally() { items.forEach((li, i) => li.classList.toggle('is-rubbed', rubbed.has(i))); }
  function markRubbed(i) {
    if (rubbed.has(i)) return;
    rubbed.add(i);
    store.set(RUBBED_KEY, JSON.stringify([...rubbed]));
    renderTally();
    sealText();
  }

  // ---------------------------------------------------------------- 卷四: the seal
  const SEAL_KEY = 'teacafe-rules-sealed';
  const seal = section.querySelector('[data-rules-seal]');
  const pass = seal?.closest('.rules-pass');
  const sealInk = seal?.querySelector('.rules-seal-ink');
  function sealText() {
    if (!sealInk) return;
    const all = total() > 0 && [...Array(total()).keys()].every((i) => rubbed.has(i));
    sealInk.textContent = all ? '全碑' : '已讀';     // every stele rubbed: the special seal
  }
  function setSealed(on, animate) {
    if (!seal) return;
    seal.setAttribute('aria-pressed', String(on));
    pass.classList.toggle('is-sealed', on);
    seal.classList.remove('is-stamping');
    if (animate && !reduced()) { void seal.offsetWidth; seal.classList.add('is-stamping'); }
  }
  if (seal) {
    sealText();
    setSealed(store.get(SEAL_KEY) === '1', false);
    seal.addEventListener('click', () => {         // a second press stamps again
      store.set(SEAL_KEY, '1');
      setSealed(true, true);
    });
    seal.addEventListener('animationend', (e) => { if (e.animationName === 'rules-stamp') seal.classList.remove('is-stamping'); });
  }
  renderTally();

  // ---------------------------------------------------------------- 卷二: lanterns
  const lanternBeat = section.querySelector('.rules-lanterns');
  const lanterns = [...section.querySelectorAll('.rules-lantern')].map((button) => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    panel.removeAttribute('open');                 // with JS the panels open on demand (static mode shows them by CSS)
    const title = panel.querySelector('h3');
    if (title) title.tabIndex = -1;
    const beam = document.createElement('div');
    beam.className = 'rules-lantern-beam';
    beam.setAttribute('aria-hidden', 'true');
    lanternBeat.insertBefore(beam, lanternBeat.firstChild);
    return { button, panel, beam, side: button.dataset.lantern, box: null, closeTimer: 0 };
  });
  let openLantern = null;
  function showLantern(l) {
    if (openLantern && openLantern !== l) hideLantern(openLantern, false);
    clearTimeout(l.closeTimer);
    openLantern = l;
    l.button.setAttribute('aria-expanded', 'true');
    if (!l.panel.open) l.panel.show();
    placePanel(l);
    requestAnimationFrame(() => { l.panel.classList.add('is-on'); l.beam.classList.add('is-on'); });
    (l.panel.querySelector('h3') || l.panel).focus({ preventScroll: true });
  }
  function hideLantern(l, returnFocus) {
    if (openLantern === l) openLantern = null;
    l.button.setAttribute('aria-expanded', 'false');
    l.panel.classList.remove('is-on');
    l.beam.classList.remove('is-on');
    const focusInside = l.panel.contains(document.activeElement);
    clearTimeout(l.closeTimer);
    l.closeTimer = setTimeout(() => { if (openLantern !== l) l.panel.close(); }, reduced() ? 0 : 480);
    if (returnFocus || focusInside) l.button.focus({ preventScroll: true });
  }
  for (const l of lanterns) l.button.addEventListener('click', () => (openLantern === l ? hideLantern(l, true) : showLantern(l)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openLantern && !document.querySelector('dialog[open]:modal')) { e.preventDefault(); hideLantern(openLantern, true); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!openLantern) return;
    if (openLantern.panel.contains(e.target) || openLantern.button.contains(e.target)) return;
    if (lanterns.some((l) => l.button.contains(e.target))) return;   // the other lantern's click opens it
    hideLantern(openLantern, false);
  });

  // Panel beside its lantern: desktop left lantern -> panel on the left mist, right -> right;
  // phones: full width just below the lantern (above when there is no room).
  function placePanel(l) {
    if (!l.box) return;
    const { w: cw, h: ch } = view;
    const gutter = Math.max(16, Math.min(cw * 0.04, 48));
    const top0 = (parseFloat(getComputedStyle(root).getPropertyValue('--tc-topbar')) || 72) + 12;
    const b = l.box, p = l.panel;
    let left, width;
    if (portraitQuery.matches || cw < 760) {
      width = cw - 2 * 16; left = 16;
      p.style.width = `${width}px`;
      p.style.maxHeight = '';
      const h = p.offsetHeight;
      const roomBelow = ch - 16 - (b.y + b.h + 12), roomAbove = b.y - 12 - top0;
      // Below if it fits, else above if it fits, else the roomier side, scrolling inside (never over the lamp).
      const below = h <= roomBelow || (h > roomAbove && roomBelow >= roomAbove);
      const room = below ? roomBelow : roomAbove;
      if (h > room) p.style.maxHeight = `${Math.max(160, room)}px`;
      const hh = Math.min(h, Math.max(160, room));
      p.style.top = `${below ? b.y + b.h + 12 : b.y - 12 - hh}px`;
    } else {
      const room = l.side === 'l' ? b.x - 22 - gutter * 0.5 : cw - (b.x + b.w + 22) - gutter * 0.5;
      // The left panel holds two lines, the right one a list: they need different widths beside the lantern.
      if (room >= (l.side === 'l' ? 280 : 360)) {   // beside the lantern, on its own side's mist
        width = Math.min(room, 460);
        left = l.side === 'l' ? b.x - 22 - width : b.x + b.w + 22;
        p.style.width = `${width}px`;
        const h = p.offsetHeight;
        p.style.top = `${clamp(b.y + b.h * 0.35 - h / 2, top0, Math.max(top0, ch - 20 - h))}px`;
      } else {                       // no room beside it: same side, a wider (so shorter) sheet above or below
        width = clamp(cw * 0.44, 420, 580);
        left = l.side === 'l' ? b.x + b.w * 0.5 - width * 0.35 : b.x + b.w * 0.5 - width * 0.65;
        p.style.width = `${width}px`;
        const h = p.offsetHeight;
        const above = b.y - 14 - h, below = b.y + b.h + 14;
        const roomAbove = b.y - 14 - top0, roomBelow = ch - 20 - below;
        // Prefer the side where it fits; otherwise the roomier side, keeping the lamp head (top third) clear.
        let top = h <= roomAbove ? above : h <= roomBelow ? below : roomAbove >= roomBelow ? top0 : Math.max(b.y + b.h * 0.4, ch - 20 - h);
        p.style.top = `${clamp(top, top0, Math.max(top0, ch - 20 - h))}px`;
      }
      left = clamp(left, gutter * 0.5, cw - width - gutter * 0.5);
    }
    p.style.left = `${left}px`;
    const pt = parseFloat(p.style.top), ph = p.offsetHeight;
    const lx = b.x + b.w / 2, ly = b.y + b.h * 0.3;
    p.style.setProperty('--lamp-x', `${((lx - left) / width) * 100}%`);
    p.style.setProperty('--lamp-y', `${((ly - pt) / ph) * 100}%`);
    // The light spreads from the lamp past the paper's near edge.
    const r = Math.hypot(left + width / 2 - lx, pt + ph / 2 - ly) * 1.15 + 60;
    Object.assign(l.beam.style, { left: `${lx - r}px`, top: `${ly - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
  }

  // ---------------------------------------------------------------- 卷三: stele buttons
  const steleUi = items.map((li, i) => {
    const title = li.querySelector('b')?.textContent.trim() || `第 ${i + 1} 條`;
    const hit = document.createElement('button');
    hit.type = 'button';
    hit.className = 'rules-stele-hit';
    hit.setAttribute('aria-label', `第 ${i + 1} 座碑：${title}。開啟拓印`);
    const shape = document.createElement('span');
    shape.className = 'rules-stele-shape';
    shape.setAttribute('aria-hidden', 'true');
    li.prepend(hit, shape);
    hit.addEventListener('click', () => openRubbing(i));
    return { li, hit };
  });

  // ---------------------------------------------------------------- film, camera, frame on screen
  const cameras = {};
  let scene = null, cam = null, camKey = '', video = null, presented = -1, rvfcId = 0;
  // Resolve each chapter destination from the film's current geometry on every press.
  const wayfinding = section.querySelector('.rules-wayfinding');
  const chapterButtons = [...section.querySelectorAll('[data-rules-stop]')];
  const chapterHint = section.querySelector('[data-rules-hint]');
  let currentChapter = -1, currentHint = '';
  for (const button of chapterButtons) button.addEventListener('click', () => {
    if (!scene || section.classList.contains('is-static')) return;
    const p = Number(button.dataset.rulesStop);
    const y = p === 0 ? 0 : scene.scrollAt(p);
    window.TeaSceneJourney?.nav.glide(y);
  });
  function updateWayfinding(still) {
    if (!wayfinding) return;
    wayfinding.hidden = still || !window.TeaSceneJourney;
    if (wayfinding.hidden) return;
    const p = scene.progress();
    // Change the chapter at the next beat's entrance, rather than halfway through a long flight.
    const chapter = p < LANTERN_P[0] ? 0 : p < STELE_P[0] ? 1 : p < .93 ? 2 : 3;
    if (chapter !== currentChapter) {
      currentChapter = chapter;
      chapterButtons.forEach((b, i) => {
        if (i === chapter) b.setAttribute('aria-current', 'step');
        else b.removeAttribute('aria-current');
      });
    }
    const hint = hot.includes('lanterns') ? '點選石燈，查看機器守則'
      : hot.includes('steles') ? '點選石碑，拓讀十二條居民守則'
      : p >= .97 ? '點選印框，留下你的已讀印記'
      : p <= .06 ? '向下捲動，前往機器守則' : '沿石階前行，也可點選下方章節';
    if (hint !== currentHint) { currentHint = hint; chapterHint.textContent = hint; }
  }
  const view = { w: 0, h: 0 };
  function measure() { const r = stage.getBoundingClientRect(); view.w = r.width; view.h = r.height; dirty = true; }
  let dirty = true;
  addEventListener('resize', measure, { passive: true });
  measure();

  async function camera(variant) {
    const url = scene.manifest.rulesCamera?.[variant];
    if (!url) return null;
    if (!cameras[url]) cameras[url] = fetch(url, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    return cameras[url];
  }
  function watchVideo(v) {
    if (video === v) return;
    if (video && rvfcId && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(rvfcId);
    video = v; rvfcId = 0; presented = -1;
    if (v && v.requestVideoFrameCallback) {
      const fps = scene.manifest.fps;
      const onFrame = (_, meta) => { presented = Math.round(meta.mediaTime * fps); dirty = true; rvfcId = v.requestVideoFrameCallback(onFrame); };
      rvfcId = v.requestVideoFrameCallback(onFrame);
    }
  }
  function frameNow() {
    if (!video || video.readyState < 2) return -1;
    const now = Math.round(video.currentTime * scene.manifest.fps);
    // Trust the presented frame while a seek is in flight; once settled the picture is currentTime
    // (some browsers skip the callback for seeks on a paused video).
    if (presented >= 0 && video.requestVideoFrameCallback && (video.seeking || Math.abs(presented - now) <= 1)) return presented;
    return now;
  }
  // Painting (u, v) at frame f -> stage pixels.
  function project(f, u, v) {
    const c = cam.camera[f];
    const [W, H] = cam.size;
    const X = (u - c[0]) / c[2] * W + W / 2;
    const Y = (v - c[1]) * cam.paintingAspect / c[2] * W + H / 2;
    const s = Math.max(view.w / W, view.h / H);
    return [(view.w - W * s) / 2 + X * s, (view.h - H * s) / 2 + Y * s];
  }

  let hot = '';
  const hinted = new Set();
  function setHot(next) {
    if (next === hot) return;
    hot = next;
    section.dataset.hot = next;
    // The first time the lanterns or the steles become clickable, they glow once in turn, so it is
    // clear they can be pressed (then only hover lights them).
    for (const kind of ['lanterns', 'steles']) {
      if (!next.includes(kind) || hinted.has(kind) || reduced()) continue;
      hinted.add(kind);
      section.classList.add(`is-hint-${kind}`);
      setTimeout(() => section.classList.remove(`is-hint-${kind}`), kind === 'steles' ? 3200 : 2600);
    }
    if (!next.includes('lanterns') && openLantern) hideLantern(openLantern, false);
  }

  function placeLanterns(f) {
    const hs = cam.hotspots;
    for (const l of lanterns) {
      const pt = hs[l.side === 'l' ? 'lantern_l' : 'lantern_r'];
      if (!pt) continue;
      const [x0, y0] = project(f, pt[0] - LANTERN_BOX.du, pt[1] - LANTERN_BOX.up);
      const [x1, y1] = project(f, pt[0] + LANTERN_BOX.du, pt[1] + LANTERN_BOX.down);
      const w = Math.max(44, x1 - x0), h = Math.max(56, y1 - y0);
      const x = (x0 + x1) / 2 - w / 2, y = (y0 + y1) / 2 - h / 2;
      l.box = { x, y, w, h };
      Object.assign(l.button.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    }
    if (openLantern) placePanel(openLantern);
  }

  // Hit boxes reach halfway to the neighbours (never overlapping, as wide as the garden allows, up to
  // 60 px) and always cover the stele itself; the drawn outline is the stele's own box.
  let steleRects = [];
  function placeSteles(f) {
    const st = cam.steles || [];
    const n = Math.min(st.length, steleUi.length);
    const boxes = [];
    for (let i = 0; i < n; i++) {
      const s = st[i];
      const [x0, y0] = project(f, s.u - s.halfWidth, s.vTop);
      const [x1, y1] = project(f, s.u + s.halfWidth, s.vBottom);
      boxes.push({ x0, y0, x1, y1, cx: (x0 + x1) / 2 });
    }
    steleRects = boxes;
    for (let i = 0; i < steleUi.length; i++) {
      const { li } = steleUi[i];
      const b = boxes[i];
      li.classList.toggle('is-extra', !b);
      if (!b) { li.classList.remove('is-placed'); continue; }
      const prev = boxes[i - 1], next = boxes[i + 1];
      const pitchL = prev ? (b.cx - prev.cx) / 2 : (next ? (next.cx - b.cx) / 2 : 30);
      const pitchR = next ? (next.cx - b.cx) / 2 : pitchL;
      const hl = Math.min(b.x0, b.cx - Math.min(pitchL, 30)), hr = Math.max(b.x1, b.cx + Math.min(pitchR, 30));
      const ht = b.y0 - 30, hb = b.y1 + 6;
      Object.assign(li.style, { left: `${hl}px`, top: `${ht}px`, width: `${hr - hl}px`, height: `${hb - ht}px` });
      li.style.setProperty('--sl', `${b.x0 - hl}px`);
      li.style.setProperty('--st', `${b.y0 - ht}px`);
      li.style.setProperty('--sw', `${b.x1 - b.x0}px`);
      li.style.setProperty('--sh', `${b.y1 - b.y0}px`);
      li.classList.add('is-placed');
    }
  }

  // ---------------------------------------------------------------- loop
  let raf = 0, live = null;
  const liveCanvas = section.querySelector('[data-rules-live]');
  function loop(now) {
    raf = 0;
    if (!scene?.manifest) return schedule();
    const still = section.classList.contains('is-static');
    const v = !still && scene.renderer?.video;
    watchVideo(v || null);
    const key = `${scene.variant}`;
    if (key !== camKey) {
      camKey = key; cam = null;
      camera(scene.variant).then((c) => { if (camKey === key) { cam = c; dirty = true; } });
    }
    const f = cam && v ? frameNow() : -1;
    if (f >= 0 && cam.camera[f]) {
      const p = f / (cam.frames - 1);
      const layer = cam.camera[f][3];
      const next = [];
      if (layer === 'A' && p >= LANTERN_P[0] && p <= LANTERN_P[1]) next.push('lanterns');
      if (layer === 'B' && p >= STELE_P[0] && p <= STELE_P[1]) next.push('steles');
      setHot(next.join(' '));
      if (dirty || f !== loop.f) {
        dirty = false; loop.f = f;
        if (hot.includes('lanterns')) placeLanterns(f);
        if (hot.includes('steles')) placeSteles(f);
      }
    } else setHot('');
    updateWayfinding(still);
    // Ambient world (rules-live.js): world time keeps moving whichever way the page scrolls.
    if (!live && liveCanvas && window.TeaRulesLive && !still) live = window.TeaRulesLive.attach(liveCanvas);
    if (live) {
      if (still) { live.destroy(); live = null; }
      else live.draw(now, { frame: f, cam, project: f >= 0 && cam ? (u, vv) => project(f, u, vv) : null, theme: section.dataset.sceneTheme || 'day', view, visible: visibleStage(), active: lanternActive() });
    }
    schedule();
  }
  loop.f = -1;
  const lanternActive = () => (openLantern ? openLantern.side : '');
  let onScreen = true;
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) schedule(); }).observe(section);
  const visibleStage = () => onScreen && !document.hidden && !rubbingOpen();
  function schedule() { if (!raf && visibleStage()) raf = requestAnimationFrame(loop); }
  document.addEventListener('visibilitychange', schedule);

  // ---------------------------------------------------------------- rubbing hand-off
  const rubbingOpen = () => Boolean(window.TeaRulesRubbing?.isOpen());
  function openRubbing(i) {
    const R = window.TeaRulesRubbing;
    if (!R || !video || !steleRects[i]) return false;
    const list = items.slice(0, steleRects.length).map((li) => ({
      title: li.querySelector('b')?.textContent.trim() || '',
      body: li.querySelector(':scope > span:not(.rules-stele-shape)')?.innerHTML || '',
    }));
    R.open({
      index: i, items: list, rects: steleRects.map((b) => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 })),
      image: video, size: cam.size, view: { ...view }, theme: section.dataset.sceneTheme || 'day',
      isRubbed: (j) => rubbed.has(j), onRubbed: markRubbed,
      onClose: (j) => { (steleUi[j]?.hit || steleUi[i].hit).focus({ preventScroll: true }); schedule(); },
    });
    return true;
  }

  // #rule-3 opens the third stele directly: glide to the garden, wait for its frame, open.
  async function openFromHash() {
    const m = /^#rule-(\d+)$/.exec(location.hash);
    if (!m) return;
    const i = Number(m[1]) - 1;
    if (!(i >= 0 && i < items.length)) return;
    if (rubbingOpen()) { window.TeaRulesRubbing.go(i); return; }
    const t0 = performance.now();
    while (!scene?.manifest && performance.now() - t0 < 4000) await new Promise((r) => setTimeout(r, 50));
    if (!scene || section.classList.contains('is-static')) { items[i].scrollIntoView({ block: 'center' }); items[i].tabIndex = -1; items[i].focus({ preventScroll: true }); return; }
    scrollTo({ top: scene.scrollAt(0.77), behavior: 'instant' });
    while (performance.now() - t0 < 8000) {
      await new Promise(requestAnimationFrame);
      // Open once the picture on screen is the garden stop (Scene.moving can stay set after the last tick).
      const settled = cam && Math.abs(frameNow() - Math.round(scene.progress() * (cam.frames - 1))) <= 1;
      if (hot.includes('steles') && steleRects[i] && settled) { openRubbing(i); return; }
    }
  }
  addEventListener('hashchange', openFromHash);

  // Wait for scroll-scene.js to register this section's scene.
  (function find() {
    scene = window.TeaScrollScene?.scenes.find((s) => s.section === section) || null;
    if (!scene) { setTimeout(find, 60); return; }
    schedule();
    openFromHash();
  })();
})();
