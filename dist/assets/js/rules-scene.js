/* Rules page (rules-01): the seal, and the camera that the live layer (rules-live.js) draws with.
 *
 * The film is a 2D camera flying over one still painting. camera.json (tools/rules-video/render.py)
 * gives each frame's camera [cx, cy, w, layer] and painting coordinates (u, v) for the lanterns and
 * the pavilion; a point lands on the video at
 *   x = (u - cx) / w * W + W/2,   y = (v - cy) * paintingAspect / w * W + H/2
 * and then on screen through the same object-fit: cover as the <video>. The frame used is the one
 * actually presented (requestVideoFrameCallback), so the lamp glow never drifts from the picture
 * while scrubbing fast. Day and night films share one camera, so a theme switch keeps every position.
 *
 *   卷二  the machine rules sit on the mist; the two lanterns light up with the "lanterns" beat.
 *   卷三  the stone tablet is normal page flow (scroll-scene.js dwell); nothing to do here.
 *   seal  the summit's stamp, remembered in localStorage (a ritual, not a consent record).
 *
 * The copy stays plain HTML (admin-editable, readable without JS). Static scenes (reduced motion,
 * Save-Data, film error) get the stacked page and no live layer.
 */
(() => {
  'use strict';
  const section = document.querySelector('.rules-scene');
  if (!section) return;
  const root = document.documentElement;
  const stage = section.querySelector('.scroll-scene-stage');
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reducedQuery.matches || root.dataset.motion === 'reduced';
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* storage blocked: the ritual just isn't remembered */ } },
  };
  section.dataset.rulesJs = '';

  // ---------------------------------------------------------------- 卷四: the seal
  const SEAL_KEY = 'teacafe-rules-sealed';
  const seal = section.querySelector('[data-rules-seal]');
  const pass = seal?.closest('.rules-pass');
  function setSealed(on, animate) {
    if (!seal) return;
    seal.setAttribute('aria-pressed', String(on));
    pass.classList.toggle('is-sealed', on);
    seal.classList.remove('is-stamping');
    if (animate && !reduced()) { void seal.offsetWidth; seal.classList.add('is-stamping'); }
  }
  if (seal) {
    setSealed(store.get(SEAL_KEY) === '1', false);
    seal.addEventListener('click', () => {         // a second press stamps again
      store.set(SEAL_KEY, '1');
      setSealed(true, true);
    });
    seal.addEventListener('animationend', (e) => { if (e.animationName === 'rules-stamp') seal.classList.remove('is-stamping'); });
  }

  // ---------------------------------------------------------------- film, camera, frame on screen
  const cameras = {};
  let scene = null, cam = null, camKey = '', video = null, presented = -1, rvfcId = 0;
  const view = { w: 0, h: 0 };
  function measure() { const r = stage.getBoundingClientRect(); view.w = r.width; view.h = r.height; }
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
      const onFrame = (_, meta) => { presented = Math.round(meta.mediaTime * fps); rvfcId = v.requestVideoFrameCallback(onFrame); };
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
  // 0..1: how lit the lanterns are, from the "lanterns" beat at the frame on screen.
  function lanternGlow(p) {
    const beat = scene.manifest.beats.find((b) => b.id === 'lanterns');
    if (!beat || !window.TeaScrollScene) return 0;
    const { enter, leave } = window.TeaScrollScene.beatState(p, beat);
    return enter * (1 - leave);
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
      camera(scene.variant).then((c) => { if (camKey === key) cam = c; });
    }
    const f = cam && v ? frameNow() : -1;
    const ok = f >= 0 && cam.camera[f];
    // Ambient world (rules-live.js): world time keeps moving whichever way the page scrolls.
    if (!live && liveCanvas && window.TeaRulesLive && !still) live = window.TeaRulesLive.attach(liveCanvas);
    if (live) {
      if (still) { live.destroy(); live = null; }
      else live.draw(now, { frame: ok ? f : -1, cam, project: ok ? (u, vv) => project(f, u, vv) : null, theme: section.dataset.sceneTheme || 'day', view, visible: visibleStage(), lanternGlow: ok ? lanternGlow(f / (cam.frames - 1)) : 0 });
    }
    schedule();
  }
  let onScreen = true;
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) schedule(); }).observe(section);
  const visibleStage = () => onScreen && !document.hidden;
  function schedule() { if (!raf && visibleStage()) raf = requestAnimationFrame(loop); }
  document.addEventListener('visibilitychange', schedule);

  // Wait for scroll-scene.js to register this section's scene.
  (function find() {
    scene = window.TeaScrollScene?.scenes.find((s) => s.section === section) || null;
    if (!scene) { setTimeout(find, 60); return; }
    schedule();
  })();
})();
