/* Rules page: the live world over the rules-01 film (World Time, never reversed by scrolling).
 *
 * The film is a still painting under a moving camera; what moves on its own is drawn here, on a
 * canvas over the <video>, every animation frame while the stage is on screen:
 *   day     the home page's flock: the ink birds cut from the home painting (journey-sprites.png,
 *           boxes in journey-live.json), drifting across the high sky with beating wings
 *   night   the lanterns and the pavilion lamp breathe and flicker (camera.json hotspots), a few
 *           stars and a halo round the moon over the summit sky
 *   both    the two lanterns light up with the "lanterns" beat (lanternGlow 0..1): by day a warm glow
 *           comes up from nothing; by night the lit lamps' halo grows
 * No mist layer: the painting has its own, and a third moving layer muddied the ink cursor and the
 * hotspots.
 *
 *   const live = TeaRulesLive.attach(canvas)
 *   live.draw(now, { frame, cam, project(u, v) -> [x, y] | null, theme, view: { w, h }, visible, lanternGlow })
 *   live.destroy()
 * rules-scene.js owns the loop and the camera; this file only paints.
 */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const wrap = (x, a, span) => a + ((((x - a) % span) + span) % span);

  // The home flock, loaded once per page: [{ dx, dy, w, h, rect, flap, phase, bob }] around its centre.
  let flockData = null;
  function loadFlock() {
    if (flockData) return flockData;
    const img = new Image();
    img.decoding = 'async';
    img.src = '/assets/video/journey-sprites.png';
    flockData = Promise.all([
      fetch('/assets/video/journey-live.json', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)),
      img.decode().then(() => img),
    ]).then(([live, im]) => {
      const src = live?.birds || [];
      if (!src.length) return null;
      const cx = src.reduce((s, b) => s + (b.box[0] + b.box[2]) / 2, 0) / src.length;
      const cy = src.reduce((s, b) => s + (b.box[1] + b.box[3]) / 2, 0) / src.length;
      let seed = 7;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const birds = src.map((b) => ({
        dx: (b.box[0] + b.box[2]) / 2 - cx, dy: (b.box[1] + b.box[3]) / 2 - cy,
        w: b.box[2] - b.box[0], h: b.box[3] - b.box[1], rect: b.rect,
        flap: 1.1 + r() * 0.9, phase: r() * TAU, bob: r() * TAU,
      }));
      const span = Math.max(...birds.map((b) => Math.abs(b.dx))) * 2 + 40;
      return { img: im, birds, span };
    }).catch(() => null);
    return flockData;
  }

  function attach(canvas) {
    const ctx = canvas.getContext('2d');
    const stars = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 0.6180339) % 1), y: ((i * 0.4142135) % 1) * 0.5, r: 0.5 + ((i * 7) % 5) / 5, ph: i * 1.7 }));
    let w = 0, h = 0, dpr = 1, flock = null;
    loadFlock().then((f) => { flock = f; });

    function size(view) {
      const d = Math.min(devicePixelRatio || 1, 1.5);
      if (view.w === w && view.h === h && d === dpr) return;
      w = view.w; h = view.h; dpr = d;
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
    }

    // Same drawing as the home film (journey-live.js drawBirds), in screen space: the flock drifts
    // right to left across the top of the sky, wraps, and fades in and out at the edges.
    function birds(t, p) {
      if (!flock) return;
      // Only where the frame has open sky at the top: the stele garden and the summit.
      const sky = smooth((p - 0.6) / 0.08);
      if (sky < 0.02) return;
      const k = clamp(w / 1600, 0.45, 1.2) * 2.1;      // painting px -> screen px
      const spanX = w + flock.span * k * 2;
      const x0 = wrap(w + flock.span * k - (t / 1000) * 14 * (w / 1000 + 0.5), -flock.span * k, spanX);
      const y0 = h * 0.17;
      for (const b of flock.birds) {
        const x = x0 + b.dx * k * 1.25, y = y0 + b.dy * k * 1.25 + Math.sin(t / 1000 * 0.55 + b.bob) * 2.2;
        if (x < -40 || x > w + 40) continue;
        const edge = smooth((x + 40) / (w * 0.12)) * smooth((w + 40 - x) / (w * 0.12));
        const wing = 0.62 + 0.38 * Math.cos((t / 1000) * TAU * b.flap + b.phase);
        const bw = b.w * k, bh = b.h * k;
        ctx.save();
        ctx.globalAlpha = sky * edge * 0.92;
        ctx.translate(x, y); ctx.scale(1, wing);
        const [rx, ry, rw, rh] = b.rect;
        ctx.drawImage(flock.img, rx, ry, rw, rh, -bw / 2, -bh / 2, bw, bh);
        ctx.restore();
      }
    }

    function glow(x, y, r, t, seed, strength) {
      const flicker = 0.82 + 0.1 * Math.sin(t / 900 + seed) + 0.08 * Math.sin(t / 113 + seed * 3) * Math.sin(t / 377 + seed);
      const rr = r * (1 + 0.08 * Math.sin(t / 1700 + seed));
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, `rgba(255, 206, 128, ${0.55 * flicker * strength})`);
      g.addColorStop(0.35, `rgba(255, 168, 84, ${0.22 * flicker * strength})`);
      g.addColorStop(1, 'rgba(255, 150, 70, 0)');
      ctx.fillStyle = g; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }

    function draw(t, st) {
      if (!st.visible) return;
      size(st.view);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const night = st.theme === 'night';
      const cam = st.cam, f = st.frame;
      const p = cam && f >= 0 ? f / (cam.frames - 1) : 0;
      const c = cam && f >= 0 ? cam.camera[f] : null;
      const lit = st.lanternGlow || 0;
      if (!night) {
        birds(t, p);
        if (lit > 0.01 && c && c[3] === 'A' && st.project) lamps(t, ['lantern_l', 'lantern_r'], cam, st, () => [1.3 + 0.4 * lit, 1.6 * lit]);   // warm light reads faintly on paper: larger, stronger
        return;
      }
      if (!c || !st.project) return;
      if (p > 0.86) {                         // summit sky: stars, and a halo round the moon
        const a = smooth((p - 0.86) / 0.1);
        ctx.fillStyle = '#f4ecd8';
        for (const s of stars) {
          ctx.globalAlpha = a * (0.35 + 0.35 * Math.sin(t / 1300 + s.ph));
          ctx.beginPath(); ctx.arc(s.x * w * 0.62, s.y * h, s.r, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        const sun = cam.hotspots?.sun;
        if (sun && c[3] === 'B') {
          const [mx, my] = st.project(sun[0], sun[1]);
          const r = Math.abs(st.project(sun[0] + 0.05, sun[1])[0] - mx);
          const g = ctx.createRadialGradient(mx, my, r * 0.3, mx, my, r * (1.3 + 0.05 * Math.sin(t / 2400)));
          g.addColorStop(0, `rgba(236, 228, 200, ${0.22 * a})`); g.addColorStop(1, 'rgba(236, 228, 200, 0)');
          ctx.fillStyle = g; ctx.fillRect(mx - r * 1.5, my - r * 1.5, r * 3, r * 3);
        }
      }
      lamps(t, c[3] === 'A' ? ['lantern_l', 'lantern_r'] : ['pavilion'], cam, st,
        (key) => (key === 'pavilion' ? [1, 0.9] : [1 + 0.7 * lit, 0.9 + 0.35 * lit]));
    }

    // size(key) -> [radius scale, strength] for each lamp in `keys`.
    function lamps(t, keys, cam, st, size) {
      for (const [i, key] of keys.entries()) {
        const pt = cam.hotspots?.[key];
        if (!pt) continue;
        const lift = key === 'pavilion' ? 0.004 : -0.012;    // lamp head sits a little above the point
        const [x, y] = st.project(pt[0], pt[1] + lift);
        if (x < -200 || y < -200 || x > w + 200 || y > h + 200) continue;
        const r = Math.abs(st.project(pt[0] + (key === 'pavilion' ? 0.02 : 0.03), pt[1])[0] - x);
        const [k, strength] = size(key);
        glow(x, y, clamp(r, 18, 260) * k, t, i * 2.3 + (key === 'pavilion' ? 5 : 0), strength);
      }
    }

    function destroy() { canvas.width = canvas.height = 0; }
    return { draw, destroy };
  }

  window.TeaRulesLive = { attach };
})();
