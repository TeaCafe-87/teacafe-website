/* Rules page: the live world over the rules-01 film (World Time, never reversed by scrolling).
 *
 * The film is a still painting under a moving camera; whatever moves on its own is drawn here,
 * on a canvas over the <video>, every animation frame while the stage is on screen:
 *   both    three mist bands drifting across the stage; denser while passing the gate (p .40-.555)
 *   day     a white crane now and then, high above the morning mist
 *   night   the lanterns and the pavilion lamp breathe and flicker (camera.json hotspots), a few
 *           stars and a halo round the moon over the summit sky
 *
 *   const live = TeaRulesLive.attach(canvas)
 *   live.draw(now, { frame, cam, project(u, v) -> [x, y] | null, theme, view: { w, h }, visible, active })
 *   live.destroy()
 * rules-scene.js owns the loop and the camera; this file only paints.
 */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  function blob(rgb) {          // one soft mist puff, tinted per theme
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(128, 48, 0, 128, 48, 128);
    grad.addColorStop(0, `rgba(${rgb}, .55)`); grad.addColorStop(0.5, `rgba(${rgb}, .22)`); grad.addColorStop(1, `rgba(${rgb}, 0)`);
    g.setTransform(1, 0, 0, 0.375, 0, 30);
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    return c;
  }

  function attach(canvas) {
    const ctx = canvas.getContext('2d');
    const puffs = { day: blob('250, 246, 236'), night: blob('132, 152, 184') };
    // Bands: height (fraction of the stage), speed (px/s at 1000 px wide), puff scale, alpha.
    const bands = [
      { y: 0.34, speed: 7, scale: 1.0, alpha: 0.35, seed: 0.13 },
      { y: 0.6, speed: 11, scale: 1.4, alpha: 0.4, seed: 0.51 },
      { y: 0.84, speed: 16, scale: 1.9, alpha: 0.5, seed: 0.87 },
    ];
    const stars = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 0.6180339) % 1), y: ((i * 0.4142135) % 1) * 0.5, r: 0.5 + ((i * 7) % 5) / 5, ph: i * 1.7 }));
    let w = 0, h = 0, dpr = 1, nextCrane = 6000 + Math.random() * 6000, cranes = [];

    function size(view) {
      const d = Math.min(devicePixelRatio || 1, 1.5);
      if (view.w === w && view.h === h && d === dpr) return;
      w = view.w; h = view.h; dpr = d;
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
    }

    function mist(t, night, gate) {
      const puff = night ? puffs.night : puffs.day;
      for (const b of bands) {
        const pw = 520 * b.scale * (w / 1000 + 0.4), ph = pw * 0.375;
        const n = Math.ceil(w / (pw * 0.55)) + 2;
        const shift = (t / 1000) * b.speed * (w / 1000);
        ctx.globalAlpha = clamp(b.alpha * (night ? 0.8 : 1) * (1 + gate * 1.4), 0, 0.95);
        for (let i = 0; i < n; i++) {
          const x = ((i * pw * 0.55 + shift + b.seed * w) % (n * pw * 0.55)) - pw;
          const y = h * b.y + Math.sin(t / 7000 + i * 1.9 + b.seed * 9) * ph * 0.18 - ph / 2;
          ctx.drawImage(puff, x, y, pw, ph);
        }
      }
      if (gate > 0) {               // the gate: fog closes over the hand-over through the doorway
        ctx.globalAlpha = gate * 0.42;
        ctx.fillStyle = night ? 'rgb(30, 44, 68)' : 'rgb(244, 239, 228)';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.globalAlpha = 1;
    }

    // A crane: white body, dark flight feathers, red crown; wings beat slowly as it glides.
    function crane(c, t) {
      const age = (t - c.born) / c.life;
      if (age >= 1) return false;
      const x = c.x0 + (c.x1 - c.x0) * age, y = c.y + Math.sin(age * TAU * 1.4) * c.s * 0.6;
      const beat = Math.sin((t - c.born) / 260 + c.ph);
      const s = c.s, dir = c.x1 > c.x0 ? 1 : -1;
      ctx.save();
      ctx.translate(x, y); ctx.scale(dir, 1);
      ctx.globalAlpha = smooth(age * 8) * smooth((1 - age) * 8) * 0.9;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(38, 42, 46, .85)'; ctx.lineWidth = Math.max(1, s * 0.07);
      ctx.beginPath(); ctx.moveTo(-s * 0.9, 0); ctx.lineTo(-s * 1.5, s * 0.08); ctx.stroke();              // legs trailing
      ctx.fillStyle = 'rgba(247, 244, 236, .95)';
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.7, s * 0.16, 0, 0, TAU); ctx.fill();                     // body
      ctx.beginPath(); ctx.moveTo(s * 0.6, -s * 0.04); ctx.quadraticCurveTo(s * 1.0, -s * 0.12, s * 1.25, -s * 0.06); ctx.stroke();   // neck
      ctx.fillStyle = '#b8402f'; ctx.beginPath(); ctx.arc(s * 1.25, -s * 0.07, s * 0.06, 0, TAU); ctx.fill();   // crown
      for (const side of [-1, 1]) {   // wings
        const lift = beat * s * 0.9 * side;
        ctx.fillStyle = 'rgba(247, 244, 236, .95)';
        ctx.beginPath(); ctx.moveTo(-s * 0.2, 0); ctx.quadraticCurveTo(s * 0.1, -lift * 0.9, s * 0.5, -lift); ctx.lineTo(s * 0.25, 0); ctx.fill();
        ctx.strokeStyle = 'rgba(30, 33, 37, .8)'; ctx.lineWidth = Math.max(1, s * 0.09);
        ctx.beginPath(); ctx.moveTo(s * 0.32, -lift * 0.8); ctx.lineTo(s * 0.5, -lift); ctx.stroke();       // black tips
      }
      ctx.restore();
      return true;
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
      const tr = cam?.transitions?.[0] || { from: 0.4, to: 0.555 };
      const gate = p > tr.from && p < tr.to ? Math.sin(Math.PI * (p - tr.from) / (tr.to - tr.from)) : 0;
      const c = cam && f >= 0 ? cam.camera[f] : null;

      if (night && c && st.project) {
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
        const lamps = c[3] === 'A' ? ['lantern_l', 'lantern_r'] : ['pavilion'];
        for (const [i, key] of lamps.entries()) {
          const pt = cam.hotspots?.[key];
          if (!pt) continue;
          const lift = key === 'pavilion' ? 0.004 : -0.012;    // lamp head sits a little above the point
          const [x, y] = st.project(pt[0], pt[1] + lift);
          if (x < -200 || y < -200 || x > w + 200 || y > h + 200) continue;
          const r = Math.abs(st.project(pt[0] + (key === 'pavilion' ? 0.02 : 0.03), pt[1])[0] - x);
          const open = st.active && key === (st.active === 'l' ? 'lantern_l' : 'lantern_r');
          glow(x, y, clamp(r, 18, 260) * (open ? 1.7 : 1), t, i * 2.3 + (key === 'pavilion' ? 5 : 0), open ? 1.25 : 0.9);
        }
      }

      mist(t, night, gate);

      if (!night) {
        if (t > nextCrane && (p < 0.14 || p > 0.6) && cranes.length < 3) {
          const ltr = Math.random() < 0.5, n = Math.random() < 0.35 ? 2 : 1;
          for (let i = 0; i < n; i++) {
            const s = clamp(w * 0.016, 10, 22) * (1 - i * 0.18);
            cranes.push({ born: t + i * 420, life: 16000 + Math.random() * 6000, x0: ltr ? -60 : w + 60, x1: ltr ? w + 60 : -60,
              y: h * (0.12 + Math.random() * 0.16) + i * s * 1.8, s, ph: Math.random() * TAU });
          }
          nextCrane = t + 18000 + Math.random() * 16000;
        }
        cranes = cranes.filter((cr) => t < cr.born || crane(cr, t));
      }
    }

    function destroy() { canvas.width = canvas.height = 0; }
    return { draw, destroy };
  }

  window.TeaRulesLive = { attach };
})();
