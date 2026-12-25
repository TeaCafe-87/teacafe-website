/* TeaCafe cursor smoke: the mouse leaves one thin wisp in the painting, as if a finger had crossed wet ink.
 *
 * A small stable-fluids simulation (advection, swirl, pressure projection) moves an ink buffer. That buffer
 * never holds a colour: xy = how far this spot's ink was carried (screen uv), a = how strong it is. Colours
 * are looked up in the picture on screen right now, so day/night, the film and the birds carry over by
 * themselves. Ink is laid only along the stretch the mouse travelled. All decay is per second, not per frame.
 *
 * The canvas is transparent except for the wisp, so the page around it is untouched. Nine seconds after the
 * last move it stops drawing. Mouse only; without WebGL2 or float targets nothing happens.
 *
 *   const fluid = TeaInkFluid.attach(canvas, { video, overlay?, held?, paint?, active? });   // or null
 *   const fluid = TeaInkFluid.attach(canvas, { ink: () => [r, g, b, a] });   // plain paper: thin ink in this colour (0..1)
 *   fluid.reset();      // the picture is about to move: fade the smoke out within half a second
 *   fluid.destroy();
 *
 * video    <video> (object-fit: cover), or a <canvas> that already shows the whole picture in the same box
 * overlay  <canvas> of moving things drawn over it
 * held     () => <canvas> of the picture before a film change while it fades out on top, or null
 * paint    () => void, brings a <canvas> `video` up to date before each frame
 * active   () => bool, false while the picture moves or is covered */
(function (global) {
  'use strict';

  const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;
  const HEAD = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
`;
  // Distance, in canvas heights, from this pixel to the stretch the mouse just travelled.
  const SEG = `uniform vec2 uA, uB; uniform float uAspect;
float seg(){ vec2 k = vec2(uAspect, 1.), p = vUv * k, a = uA * k, ab = uB * k - a;
  return length(p - a - ab * clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-7), 0., 1.)); }
`;

  const FRAG = {
    // The picture on screen: film under the premultiplied overlay, under the previous picture while that fades.
    scene: `uniform sampler2D uVideo, uOverlay, uHeldPic; uniform vec4 uCover; uniform float uHasOverlay, uHeld;
      void main(){ vec3 film = texture(uVideo, vUv * uCover.xy + uCover.zw).rgb; vec4 live = texture(uOverlay, vUv) * uHasOverlay;
        o = vec4(mix(live.rgb + film * (1. - live.a), texture(uHeldPic, vUv).rgb, uHeld), 1.); }`,
    advect: `uniform sampler2D uVel; uniform vec2 uTexel; uniform float uDt, uDrag;
      void main(){ vec2 v = texture(uVel, vUv - uDt * texture(uVel, vUv).xy * uTexel).xy * exp(-uDt / uDrag);
        float s = length(v); o = vec4(s > 240. ? v * (240. / s) : v, 0., 1.); }`,
    force: `${SEG} uniform sampler2D uVel; uniform vec2 uForce; uniform float uRadius;
      void main(){ float d = seg(); o = vec4(texture(uVel, vUv).xy + uForce * exp(-d * d / (uRadius * uRadius)), 0., 1.); }`,
    curl: `uniform sampler2D uVel; uniform vec2 uTexel;
      void main(){ float l = texture(uVel, vUv - vec2(uTexel.x, 0.)).y, r = texture(uVel, vUv + vec2(uTexel.x, 0.)).y;
        float b = texture(uVel, vUv - vec2(0., uTexel.y)).x, t = texture(uVel, vUv + vec2(0., uTexel.y)).x;
        o = vec4(.5 * (r - l - t + b), 0., 0., 1.); }`,
    swirl: `uniform sampler2D uVel, uCurl; uniform vec2 uTexel; uniform float uDt, uSwirl;
      void main(){ float l = texture(uCurl, vUv - vec2(uTexel.x, 0.)).x, r = texture(uCurl, vUv + vec2(uTexel.x, 0.)).x;
        float b = texture(uCurl, vUv - vec2(0., uTexel.y)).x, t = texture(uCurl, vUv + vec2(0., uTexel.y)).x;
        vec2 f = .5 * vec2(abs(t) - abs(b), abs(r) - abs(l)); f /= length(f) + 1e-4; f *= uSwirl * texture(uCurl, vUv).x; f.y *= -1.;
        o = vec4(texture(uVel, vUv).xy + f * uDt, 0., 1.); }`,
    divergence: `uniform sampler2D uVel; uniform vec2 uTexel;
      void main(){ float l = texture(uVel, vUv - vec2(uTexel.x, 0.)).x, r = texture(uVel, vUv + vec2(uTexel.x, 0.)).x;
        float b = texture(uVel, vUv - vec2(0., uTexel.y)).y, t = texture(uVel, vUv + vec2(0., uTexel.y)).y;
        o = vec4(.5 * (r - l + t - b), 0., 0., 1.); }`,
    pressure: `uniform sampler2D uPressure, uDiv; uniform vec2 uTexel;
      void main(){ float l = texture(uPressure, vUv - vec2(uTexel.x, 0.)).x, r = texture(uPressure, vUv + vec2(uTexel.x, 0.)).x;
        float b = texture(uPressure, vUv - vec2(0., uTexel.y)).x, t = texture(uPressure, vUv + vec2(0., uTexel.y)).x;
        o = vec4(.25 * (l + r + b + t - texture(uDiv, vUv).x), 0., 0., 1.); }`,
    project: `uniform sampler2D uPressure, uVel; uniform vec2 uTexel;
      void main(){ float l = texture(uPressure, vUv - vec2(uTexel.x, 0.)).x, r = texture(uPressure, vUv + vec2(uTexel.x, 0.)).x;
        float b = texture(uPressure, vUv - vec2(0., uTexel.y)).x, t = texture(uPressure, vUv + vec2(0., uTexel.y)).x;
        o = vec4(texture(uVel, vUv).xy - .5 * vec2(r - l, t - b), 0., 1.); }`,
    smoke: `${SEG} uniform sampler2D uVel, uInk; uniform vec2 uTexel; uniform float uDt, uWidth, uOn, uHold, uThin;
      void main(){ vec2 q = vUv - uDt * texture(uVel, vUv).xy * uTexel, x = 1.2 / vec2(textureSize(uInk, 0));
        vec4 k = texture(uInk, q), s = .25 * (texture(uInk, q + vec2(x.x, 0.)) + texture(uInk, q - vec2(x.x, 0.)) + texture(uInk, q + vec2(0., x.y)) + texture(uInk, q - vec2(0., x.y)));
        k = mix(k, s, 1. - exp(-uDt * uThin));
        float a = max(k.a - uDt / uHold, uOn * smoothstep(uWidth, uWidth * .25, seg()));
        o = a < .01 ? vec4(0.) : vec4(k.xy + q - vUv, 0., a); }`,
    show: `uniform sampler2D uScene, uInk; uniform float uAspect, uFade;
      vec3 at(vec2 p){ return texture(uScene, p).rgb; }
      void main(){ vec4 k = texture(uInk, vUv); float a = smoothstep(.03, .45, k.a) * uFade, r = .006 * smoothstep(0., .03, length(k.xy));
        vec2 p = vUv + k.xy, x = vec2(r / uAspect, 0.), y = vec2(0., r);
        o = vec4(.2 * (at(p) + at(p + x) + at(p - x) + at(p + y) + at(p - y)) * a, a); }`,
    // Plain paper has no picture to carry: the wisp itself is thin ink, fuller where the flow has folded it.
    tint: `uniform sampler2D uInk; uniform vec4 uTint; uniform float uFade;
      void main(){ vec4 k = texture(uInk, vUv); float a = smoothstep(.03, .6, k.a) * (.35 + .65 * smoothstep(0., .035, length(k.xy))) * uFade * uTint.a;
        o = vec4(uTint.rgb * a, a); }`,
  };

  // width, radius: px; drag, hold: seconds; tuned by eye with the owner's trial page.
  const K = { width: 19, radius: 13, push: 26, swirl: 4, drag: 1.3, hold: 10, thin: .35 };
  const STEP = 11;      // ms: fast screens still take at most ~90 steps a second
  const IDLE = 9000;    // ms after the last move until drawing stops
  const FADE = 500;     // ms for the smoke to go once the picture moves
  // Text, controls and cards: the mouse over these leaves no smoke.
  const EXCLUDE = 'a, button, input, textarea, select, label, summary, [role="button"], [role="slider"], dialog, form, nav, article, figure, table, h1, h2, h3, h4, p, li, dl, code, .scene-cue, .chart-wrap, .topbar, .topbar-peek, .pop-panel, .site-footer, .toast, [data-featured-section]';

  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => lessMotion.matches || document.documentElement.dataset.motion === 'reduced';

  function attach(canvas, opts) {
    if (!mouse.matches) return null;
    const media = opts.video, isCanvas = media instanceof HTMLCanvasElement;
    const mediaReady = () => (opts.ink ? true : isCanvas ? media.width > 1 : media.readyState >= 2);

    /* ---- WebGL, set up once motion is allowed ---- */
    let gl = null, dead = false, programs, tex;
    function init() {
      gl = canvas.getContext('webgl2', { antialias: false, depth: false });
      if (!gl || !gl.getExtension('EXT_color_buffer_float')) { dead = true; return; }
      const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const vs = compile(gl.VERTEX_SHADER, VERT);
      programs = {};
      for (const [name, body] of Object.entries(FRAG)) {
        const p = gl.createProgram();
        gl.attachShader(p, vs);
        gl.attachShader(p, compile(gl.FRAGMENT_SHADER, HEAD + body));
        gl.bindAttribLocation(p, 0, 'aPos');
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[ink-fluid] disabled:', gl.getProgramInfoLog(p)); dead = true; return; }
        const u = {};
        for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
        programs[name] = { p, u };
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      tex = { video: texture(), overlay: texture(), held: texture() };
    }
    function texture() {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }

    /* ---- buffers, sized to the canvas box ---- */
    let B = null, low = false;
    function allocate(keep) {   // keep: carry the smoke over into the smaller buffers
      const old = B, w = canvas.clientWidth, h = canvas.clientHeight, long = Math.max(w, h), scale = low ? .65 : 1;
      const made = [];
      const target = (tw, th, half = true) => {
        const t = { tex: texture(), fb: gl.createFramebuffer(), w: Math.max(1, Math.round(tw)), h: Math.max(1, Math.round(th)) };
        gl.texStorage2D(gl.TEXTURE_2D, 1, half ? gl.RGBA16F : gl.RGBA8, t.w, t.h);   // starts at zero
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
        made.push(t);
        return t;
      };
      const pair = (tw, th) => ({ read: target(tw, th), write: target(tw, th), swap() { [this.read, this.write] = [this.write, this.read]; } });
      const dpr = Math.min(devicePixelRatio || 1, 1.5) * scale, sim = 320 / long, k = Math.min(1, 1400 / long) * scale;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      B = {
        w, h, made, simW: Math.round(w * sim), simH: Math.round(h * sim), scene: target(canvas.width, canvas.height, false),
        vel: pair(w * sim, h * sim), pressure: pair(w * sim, h * sim), curl: target(w * sim, h * sim), div: target(w * sim, h * sim), ink: pair(w * k, h * k),
      };
      if (old && keep) for (const name of ['vel', 'ink']) {
        const a = old[name].read, b = B[name].read;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.fb);
        gl.blitFramebuffer(0, 0, a.w, a.h, 0, 0, b.w, b.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      }
      release(old);
    }
    const release = (buffers) => buffers?.made.forEach((t) => { gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); });

    function run(name, out, uniforms) {
      const { p, u } = programs[name];
      gl.useProgram(p);
      let unit = 0;
      for (const [key, value] of Object.entries(uniforms)) {
        const loc = u[key];
        if (loc == null) continue;
        if (value instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, value); gl.uniform1i(loc, unit++); }
        else if (typeof value === 'number') gl.uniform1f(loc, value);
        else if (value.length === 2) gl.uniform2fv(loc, value);
        else gl.uniform4fv(loc, value);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
      gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    /* ---- the picture ---- */
    // uv(canvas) -> uv(film) for object-fit: cover with the element's object-position; y points up in both.
    function cover() {
      if (isCanvas) return [1, 1, 0, 0];
      const vw = media.videoWidth || 16, vh = media.videoHeight || 9, s = Math.max(B.w / vw, B.h / vh), dw = vw * s, dh = vh * s;
      const [px, py] = getComputedStyle(media).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
      return [B.w / dw, B.h / dh, -(B.w - dw) * px / dw, ((B.h - dh) * py + dh - B.h) / dh];
    }
    function upload(to, image, premultiply) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
      gl.bindTexture(gl.TEXTURE_2D, to);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    }
    let seen = false;    // the film has been read at least once; while the next one loads, its last frame stays
    function drawScene() {
      opts.paint?.();
      if (mediaReady()) { upload(tex.video, media, false); seen = true; }
      const live = opts.overlay, hasOverlay = live && !live.hidden && live.width > 1;
      if (hasOverlay) upload(tex.overlay, live, true);
      const held = opts.held?.();
      if (held) upload(tex.held, held, false);
      run('scene', B.scene, { uVideo: tex.video, uOverlay: tex.overlay, uHeldPic: tex.held, uCover: cover(), uHasOverlay: hasOverlay ? 1 : 0, uHeld: held ? Number(getComputedStyle(held).opacity) : 0 });
    }

    /* ---- the mouse ---- */
    let last = null, segments = [], lastInput = 0, rest = 0;
    let raf = 0, before = 0, previous = 0, fade = 1, fading = false, slow = { n: 0, ms: 0 };
    function onMove(e) {
      if (e.pointerType !== 'mouse' || dead) return;
      const now = performance.now();
      if (now < rest || fading || reduced() || (opts.active && !opts.active()) || e.target?.closest?.(EXCLUDE)) { last = null; return; }
      if (!gl) init();
      if (dead || !(seen || mediaReady())) return;
      const box = canvas.getBoundingClientRect(), points = e.getCoalescedEvents?.() || [];
      if (!box.width) return;
      if (!points.length) points.push(e);
      points.forEach((p, i) => {
        const x = p.clientX - box.left, y = p.clientY - box.top, t = p.timeStamp || now;
        if (last && t - last.t < 90) {
          const far = Math.hypot(x - last.x, y - last.y);
          if (!far || (far < 12 && i < points.length - 1)) return;   // a 1000 Hz mouse: join the tiny steps
          segments.push({ ax: last.x, ay: last.y, bx: x, by: y, dt: Math.max(t - last.t, 4) / 1000 });
        }
        last = { x, y, t };
      });
      lastInput = now;
      if (!raf && segments.length) start(now);
    }
    function start(now) {
      if (!B || B.w !== canvas.clientWidth || B.h !== canvas.clientHeight) allocate();
      fade = 1; before = previous = now; slow = { n: 0, ms: 0 };
      canvas.classList.add('is-stirred');
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      cancelAnimationFrame(raf); raf = 0;
      fading = false; last = null; segments = [];
      if (!B) return;
      canvas.classList.remove('is-stirred');
      gl.clearColor(0, 0, 0, 0);
      for (const t of [null, B.vel.read.fb, B.pressure.read.fb, B.ink.read.fb]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t); gl.clear(gl.COLOR_BUFFER_BIT); }
    }
    // Two seconds below 40 frames a second: a smaller picture first, then no smoke at all.
    function watch(gap) {
      if (gap > 250) return;            // the tab was away
      slow.n++; slow.ms += gap;
      if (slow.ms < 2000) return;
      const tooSlow = slow.ms / slow.n > 25;
      slow = { n: 0, ms: 0 };
      if (!tooSlow) return;
      if (low) { dead = true; fading = true; } else { low = true; allocate(true); }
    }

    function frame(now) {               // a hidden tab gets no frames, so nothing is computed there
      raf = requestAnimationFrame(frame);
      watch(now - previous); previous = now;
      if (now - before < STEP) return;
      const passed = (now - before) / 1000, dt = Math.min(passed, 1 / 30); before = now;
      if (fading) fade -= passed * 1000 / FADE;
      if (fade <= 0 || now - lastInput > IDLE) { stop(); return; }

      const { vel, pressure, curl, div, ink, simW, simH, w, h } = B, texel = [1 / simW, 1 / simH], aspect = w / h;
      if (!opts.ink) drawScene();
      run('advect', vel.write, { uVel: vel.read.tex, uTexel: texel, uDt: dt, uDrag: K.drag }); vel.swap();
      const list = segments.splice(0), line = (s) => ({ uA: [s.ax / w, 1 - s.ay / h], uB: [s.bx / w, 1 - s.by / h], uAspect: aspect });
      for (const s of list) {
        const fx = (s.bx - s.ax) / w * simW / s.dt, fy = (s.ay - s.by) / h * simH / s.dt, v = Math.hypot(fx, fy) || 1;
        const push = K.push * (1 - Math.exp(-v / 160)) / v * Math.min(1, s.dt * 60);   // a flick pushes no harder than a quick stroke
        run('force', vel.write, { ...line(s), uVel: vel.read.tex, uForce: [fx * push, fy * push], uRadius: K.radius / h }); vel.swap();
      }
      run('curl', curl, { uVel: vel.read.tex, uTexel: texel });
      run('swirl', vel.write, { uVel: vel.read.tex, uCurl: curl.tex, uTexel: texel, uDt: dt, uSwirl: K.swirl }); vel.swap();
      run('divergence', div, { uVel: vel.read.tex, uTexel: texel });
      for (let i = 0; i < 14; i++) { run('pressure', pressure.write, { uPressure: pressure.read.tex, uDiv: div.tex, uTexel: texel }); pressure.swap(); }
      run('project', vel.write, { uPressure: pressure.read.tex, uVel: vel.read.tex, uTexel: texel }); vel.swap();
      (list.length ? list : [null]).forEach((s, i) => {
        run('smoke', ink.write, { ...(s ? line(s) : { uA: [9, 9], uB: [9, 9], uAspect: aspect }), uVel: vel.read.tex, uInk: ink.read.tex, uTexel: texel, uDt: i ? 0 : dt, uWidth: K.width / h, uOn: s ? 1 : 0, uHold: K.hold, uThin: K.thin });
        ink.swap();
      });
      if (opts.ink) run('tint', null, { uInk: ink.read.tex, uTint: opts.ink(), uFade: fade });
      else run('show', null, { uScene: B.scene.tex, uInk: ink.read.tex, uAspect: aspect, uFade: fade });
    }

    const onMotion = () => { if (reduced()) stop(); };
    const onLost = () => { dead = true; cancelAnimationFrame(raf); raf = 0; canvas.classList.remove('is-stirred'); };
    const motion = new MutationObserver(onMotion);
    motion.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    lessMotion.addEventListener('change', onMotion);
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('resize', stop, { passive: true });
    canvas.addEventListener('webglcontextlost', onLost);
    if (!reduced()) init();             // compile now rather than on the first move
    return {
      reset() { rest = performance.now() + FADE; last = null; segments = []; if (raf) fading = true; },
      destroy() {
        stop();
        dead = true;
        motion.disconnect();
        lessMotion.removeEventListener('change', onMotion);
        removeEventListener('pointermove', onMove);
        removeEventListener('resize', stop);
        canvas.removeEventListener('webglcontextlost', onLost);
        gl?.getExtension('WEBGL_lose_context')?.loseContext();   // free GPU buffers now, not at GC
      },
    };
  }

  global.TeaInkFluid = { attach };
})(window);
