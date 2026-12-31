/* The picture at the foot of a page answers to touch: grass and hanging things sway, water rings, lamps
 * brighten at night, fog parts. The <img> stays the picture; a canvas over it is drawn only while something moves,
 * so a still page costs nothing, and without WebGL2 or with reduced motion there is only the picture.
 *
 *   <div data-life="board"><img day><img class="is-night"></div>
 *
 * Places are in pixels of a 1600-wide copy of the picture, y down. A redrawn picture needs new places here.
 * hang (swings whole) / cloth (its lower edge moves) / grow: [x, y of the fixed end, half width, length, softness up to 1]
 * still: outlines of posts and other hard things beside them, which never bend
 * water: outline of the water; lamps: [x, y, radius]; fog: true */
(() => {
  'use strict';
  const PLACES = {
    board: {
      hang: [[1508, 158, 60, 122, 1]],
      cloth: [[1240, 192, 38, 80, .3], [1313, 187, 38, 84, .3], [1392, 183, 46, 108, .3], [1265, 281, 46, 56, .3]],
      grow: [[1530, 410, 48, 100, .8], [1112, 410, 48, 68, .8], [160, 338, 100, 60, .5], [515, 400, 45, 40, .7]],
      still: [[1447, 135, 1475, 135, 1475, 405, 1447, 405], [1178, 165, 1203, 165, 1203, 400, 1178, 400]],
      lamps: [[1508, 208, 80]],
    },
    pavilion: {
      grow: [[75, 322, 90, 128, 1], [228, 345, 38, 50, .8]],
      lamps: [[1311, 222, 60]],
      water: [150, 408, 215, 384, 315, 352, 420, 306, 1190, 306, 1200, 322, 1420, 330, 1600, 364, 1600, 408],
    },
    corridor: {
      grow: [[1240, 600, 88, 165, .45], [1088, 425, 55, 84, .6], [1158, 468, 52, 92, .4], [1120, 345, 34, 58, .6], [1010, 620, 50, 34, .8]],
      still: [[1130, 345, 1180, 295, 1260, 240, 1600, 0, 1600, 624, 1343, 624, 1318, 580, 1280, 536, 1336, 530, 1338, 440, 1268, 440,
        1266, 444, 1250, 440, 1250, 412, 1229, 412, 1214, 403, 1207, 392, 1197, 388, 1186, 376, 1140, 372, 1130, 350]],
      lamps: [[1470, 286, 90], [1307, 309, 60], [1238, 323, 44]],
      water: [0, 462, 940, 462, 1000, 482, 1100, 508, 1050, 552, 940, 624, 0, 624],
    },
    cottage: {
      grow: [[60, 392, 48, 100, .9], [225, 400, 44, 52, .9], [1428, 366, 40, 66, .7], [690, 372, 46, 44, .8], [385, 398, 34, 30, .9]],
      still: [[86, 327, 152, 327, 152, 395, 86, 395], [147, 360, 187, 360, 187, 398, 147, 398], [1000, 60, 1408, 60, 1408, 345, 1000, 345]],
      lamps: [[1206, 233, 90], [1346, 230, 80], [1148, 260, 70]],
    },
    hut: {
      hang: [[1073, 186, 28, 118, 1]],
      grow: [[130, 383, 125, 225, .8], [322, 368, 75, 130, .8], [462, 403, 65, 108, .8], [1542, 360, 36, 55, .7], [770, 455, 60, 36, .8]],
      lamps: [[1280, 220, 80]],
    },
    stall: {
      cloth: [[1150, 122, 104, 132, .6]],
      grow: [[125, 406, 104, 138, .6], [313, 393, 58, 86, .7], [423, 418, 48, 62, .8], [820, 294, 260, 52, .3], [960, 212, 165, 48, .2]],
      still: [[1232, 143, 1251, 143, 1245, 264, 1226, 264], [1103, 100, 1119, 100, 1119, 140, 1106, 166, 1103, 166], [1103, 226, 1122, 210, 1122, 280, 1103, 280]],
      lamps: [[1290, 183, 80]],
    },
    desk: {
      grow: [[1480, 300, 108, 245, .35], [80, 335, 42, 65, .9], [268, 338, 38, 52, .9], [985, 338, 40, 42, .8]],
      still: [[1000, 200, 1408, 200, 1408, 300, 1452, 300, 1452, 330, 1000, 330]],
      lamps: [[1054, 293, 80]],
    },
    path: {
      grow: [[150, 440, 132, 152, .6], [1430, 330, 152, 290, .3], [1168, 424, 38, 72, .7], [345, 453, 40, 45, .9], [700, 490, 42, 32, .9], [1448, 408, 52, 40, .9]],
      still: [[1092, 140, 1137, 140, 1137, 415, 1092, 415]],
      lamps: [[1200, 249, 80]], fog: true,
    },
  };
  const SWAYS = 10, RINGS = 8, LAMPS = 3, W = 1600;
  const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv; void main(){ vUv = vec2(aPos.x, -aPos.y) * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;
  const FRAG = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uDay, uNight, uGround, uClear; uniform vec4 uCover; uniform vec2 uSize; uniform float uDark, uFog, uTime;
uniform vec4 uSway[${SWAYS}]; uniform float uBend[${SWAYS}]; uniform vec4 uRing[${RINGS}], uLamp[${LAMPS}];
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
void main(){
  vec2 uv = vUv * uCover.xy + uCover.zw, p = uv * uSize, off = vec2(0.);
  for (int i = 0; i < ${SWAYS}; i++) {               // sway: xy fixed end, z half width (- cloth), w length (+ hangs, - grows)
    vec4 s = uSway[i]; if (s.z == 0.) continue;
    vec2 d = p - s.xy; float len = abs(s.w), t = d.y * sign(s.w) / len;
    float k = smoothstep(1., s.w > 0. ? .86 : .72, abs(d.x / s.z)) * smoothstep(0., .12, t) * smoothstep(1.12, .94, t);
    off += k * uBend[i] * (s.w > 0. && s.z > 0. ? vec2(-d.y, d.x) : vec2(-t * t * len, 0.));
  }
  // A post keeps its place, and nothing beside it borrows its picture.
  off *= 1. - texture(uGround, uv).g;
  if (texture(uGround, (p - off) / uSize).g > .5) {    // stop at the post's edge: the paper beside it stretches
    float near = 0., far = 1.;
    for (int i = 0; i < 6; i++) { float mid = (near + far) * .5; if (texture(uGround, (p - off * mid) / uSize).g > .5) far = mid; else near = mid; }
    off *= near;
  }
  float ink = 0., wet = texture(uGround, uv).r;
  if (wet > 0.) for (int i = 0; i < ${RINGS}; i++) {   // ring: xy centre, z age in seconds, w strength
    vec4 r = uRing[i]; if (r.w <= 0.) continue;
    vec2 d = (p - r.xy) * vec2(1., 3.6); float l = length(d), x = (l - r.z * 78.) / (9. + r.z * 7.);
    float wave = exp(-x * x) * sin(x * 3.4) * r.w * exp(-r.z * 1.1) * wet;
    off += d / max(l, 1.) * wave * vec2(5., 1.6); ink += wave;
  }
  vec2 q = (p - off) / uSize;
  vec3 c = mix(texture(uDay, q).rgb, texture(uNight, q).rgb, uDark);
  c *= 1. + ink * mix(.10, .45, uDark);
  float halo = 0.;                                    // at night a lamp shows through the fog
  for (int i = 0; i < ${LAMPS}; i++) { vec4 l = uLamp[i]; if (l.z == 0.) continue;
    float d = length(p - l.xy) / l.z; halo = max(halo, exp(-d * d) * uDark); c += c * exp(-d * d) * l.w * uDark * vec3(.32, .25, .2); }
  if (uFog > 0.) {
    float n = noise(p / vec2(260., 90.) + vec2(uTime * .05, 0.)) * .6 + noise(p / vec2(110., 46.) - vec2(uTime * .08, 0.)) * .4;
    float f = clamp(.44 + n * .6, 0., .92) * (1. - halo * .85) * smoothstep(0., .3, uv.y) * (1. - texture(uClear, uv).r);
    c = mix(c, mix(vec3(.949, .925, .867), vec3(.085, .125, .19), uDark), f * uFog);
  }
  o = vec4(c, 1.);
}`;

  const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => lessMotion.matches || document.documentElement.dataset.motion === 'reduced';

  function bring(scene, place) {
    const [day, dark] = scene.querySelectorAll('img'), canvas = document.createElement('canvas');
    const H = W * day.getAttribute('height') / day.getAttribute('width');
    const sways = [...(place.hang || []).map((s) => [...s, 1, 0]), ...(place.cloth || []).map((s) => [...s, 1, .14]), ...(place.grow || []).map((s) => [...s, -1, .28])]
      .map(([x, y, half, len, soft, dir, edge]) => {
        const pull = 2600 / (len + 30);
        // The edge of a place (that share of its half width) must be wider than the farthest bend, or the picture tears there.
        return { x, y, half, len, dir, edge, pull, soft: edge ? Math.min(soft, .85 * edge * half * Math.sqrt(pull) / len) : soft, bend: 0, speed: 0 };
      });
    const lamps = (place.lamps || []).map(([x, y, r]) => ({ x, y, r, lit: 0, to: 0 })), rings = [];
    let gl, u, dead = false, raf = 0, before = 0, time = 0, last = null, lastRing = null, seen = false, view = null;
    // Fog: a small picture of where it has been brushed away. It closes again by itself.
    const clear = document.createElement('canvas'), brush = clear.getContext('2d');
    clear.width = 200; clear.height = Math.round(200 * H / W);
    let cleared = 0;

    function texture(image, unit) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit < 2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (unit < 2) gl.generateMipmap(gl.TEXTURE_2D);
    }
    function init() {
      gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
      if (!gl) { dead = true; return; }
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
      }
      gl.bindAttribLocation(program, 0, 'aPos');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('[scene-life] disabled:', gl.getProgramInfoLog(program)); dead = true; return; }
      gl.useProgram(program);
      u = (name) => gl.getUniformLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      // Red: water. Green: what stays still.
      const ground = document.createElement('canvas'), pen = ground.getContext('2d');
      ground.width = 800; ground.height = Math.round(800 * H / W);
      pen.fillRect(0, 0, ground.width, ground.height);
      pen.globalCompositeOperation = 'lighter'; pen.scale(800 / W, 800 / W);
      for (const [colour, outlines] of [['#f00', place.water ? [place.water] : []], ['#0f0', place.still || []]]) for (const outline of outlines) {
        pen.fillStyle = colour; pen.beginPath();
        for (let i = 0; i < outline.length; i += 2) pen.lineTo(outline[i], outline[i + 1]);
        pen.fill();
      }
      [day, dark, ground, clear].forEach(texture);
      ['uDay', 'uNight', 'uGround', 'uClear'].forEach((name, i) => gl.uniform1i(u(name), i));
      gl.uniform2f(u('uSize'), W, H);
      gl.uniform1f(u('uFog'), place.fog ? 1 : 0);
      const names = ['uCover', 'uDark', 'uTime', 'uSway', 'uBend', 'uRing', 'uLamp'], at = Object.fromEntries(names.map((name) => [name, u(name)]));
      gl.uniform4fv(at.uSway, pack(sways, SWAYS, (s) => [s.x, s.y, s.edge === .14 ? -s.half : s.half, s.len * s.dir]));
      u = at;
      canvas.addEventListener('webglcontextlost', () => { dead = true; cancelAnimationFrame(raf); canvas.remove(); });
      scene.append(canvas);
    }
    const pack = (list, n, pick) => { const out = new Float32Array(n * 4); list.slice(0, n).forEach((item, i) => out.set(pick(item), i * 4)); return out; };

    // The part of the picture on screen (object-fit: cover), as uv = canvas * [0,1] + [2,3].
    function cover() {
      const w = scene.clientWidth, h = scene.clientHeight, s = Math.max(w / W, h / H);
      const [px, py] = getComputedStyle(day).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
      const kx = w / (W * s), ky = h / (H * s);
      return { w, h, s, uv: [kx, ky, (1 - kx) * px, (1 - ky) * py] };
    }
    function draw() {
      const night = Number(getComputedStyle(dark).opacity);
      gl.uniform4fv(u.uCover, view.uv);
      gl.uniform1f(u.uDark, night);
      gl.uniform1f(u.uTime, time);
      const bends = new Float32Array(SWAYS); sways.forEach((s, i) => { bends[i] = s.bend; });
      gl.uniform1fv(u.uBend, bends);
      gl.uniform4fv(u.uRing, pack(rings, RINGS, (r) => [r.x, r.y, r.age, r.power]));
      gl.uniform4fv(u.uLamp, pack(lamps, LAMPS, (l) => [l.x, l.y, l.r, l.lit]));
      if (place.fog) { gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, clear); }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function size() {
      view = cover();
      const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(view.w * dpr), h = Math.round(view.h * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    }
    const ready = () => day.complete && day.naturalWidth && dark.complete && dark.naturalWidth;
    function wake() {
      if (dead || raf || reduced() || !ready()) return;
      if (!gl) init();
      if (dead) return;
      size();
      before = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function frame(now) {
      const dt = Math.min((now - before) / 1000, 1 / 30); before = now; time += dt;
      let moving = false;
      for (const s of sways) {             // a damped spring: long things swing slower
        s.speed += (-s.pull * s.bend - (s.dir > 0 ? 1.1 : 1.9) * s.speed) * dt;
        s.bend += s.speed * dt;
        if (Math.abs(s.bend) + Math.abs(s.speed) * .2 > .002) moving = true; else s.bend = s.speed = 0;
      }
      for (const r of rings) r.age += dt;
      while (rings.length && rings[0].age > 4) rings.shift();
      for (const l of lamps) { l.lit += (l.to - l.lit) * Math.min(1, dt * 4); if (Math.abs(l.to - l.lit) > .004) moving = true; else l.lit = l.to; }
      if (cleared > 0) {
        cleared -= dt;
        // 8-bit alpha: fading by less than 1/255 a frame would never finish, so it is taken in steps.
        if (Math.floor(time * 12) !== Math.floor((time - dt) * 12)) { brush.fillStyle = 'rgba(0,0,0,.035)'; brush.fillRect(0, 0, clear.width, clear.height); }
        if (cleared <= 0) brush.clearRect(0, 0, clear.width, clear.height);
      }
      draw();
      canvas.classList.add('is-alive');
      if (moving || rings.length || cleared > 0) { raf = requestAnimationFrame(frame); return; }
      raf = 0;
      // Fog and a lamp kept lit stay on the canvas; otherwise the picture itself takes over.
      if (!place.fog && !lamps.some((l) => l.to)) canvas.classList.remove('is-alive');
    }

    const kick = (s, power) => { s.speed = Math.max(-s.soft, Math.min(s.soft, s.speed + power * s.soft)); };
    function ring(x, y, power) {
      if (!place.water || rings.length >= RINGS || !wet(x, y)) return false;
      rings.push({ x, y, age: 0, power });
      return true;
    }
    function wet(x, y) {
      let inside = false; const p = place.water;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
      return inside;
    }
    function wipe(x, y) {
      const k = clear.width / W, r = 190 * k, g = brush.createRadialGradient(x * k, y * k, 0, x * k, y * k, r);
      g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      brush.fillStyle = g; brush.fillRect(x * k - r, y * k - r, r * 2, r * 2);
      cleared = 9;
    }
    function touch(event) {
      if (reduced() || dead) return;
      const box = scene.getBoundingClientRect(), pressed = event.type === 'pointerdown';
      const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside || event.type === 'pointerleave') {
        last = lastRing = null;
        if (lamps.some((l) => l.to)) { for (const l of lamps) l.to = 0; wake(); }
        return;
      }
      if (!view || !raf) view = cover();
      const x = ((event.clientX - box.left) / box.width * view.uv[0] + view.uv[2]) * W, y = ((event.clientY - box.top) / box.height * view.uv[1] + view.uv[3]) * H;
      const now = event.timeStamp, dx = last && now - last.t < 120 ? x - last.x : 0;
      let stirred = false;
      for (const s of sways) {
        const reach = s.half + 14, top = s.dir > 0 ? s.y : s.y - s.len, near = Math.abs(x - s.x) < reach && y > top - 14 && y < top + s.len + 14;
        if (near && (pressed || dx)) { kick(s, pressed ? (x < s.x ? 1 : -1) * .9 : Math.max(-1, Math.min(1, dx / 40)) * .5); stirred = true; }
      }
      if (pressed || !lastRing || Math.hypot(x - lastRing.x, (y - lastRing.y) * 3) > 90) if (ring(x, y, pressed ? 1.3 : .7)) { lastRing = { x, y }; stirred = true; }
      for (const l of lamps) { const to = Math.hypot(x - l.x, y - l.y) < l.r * 1.6 ? 1 : 0; if (to !== l.to) { l.to = to; stirred = true; } }
      if (place.fog) { wipe(x, y); stirred = true; }
      last = { x, y, t: now };
      if (stirred) wake();
    }
    // One breath of wind as the picture comes into view, from left to right, shows that it can move.
    function breeze() {
      if (reduced()) return;
      for (const s of sways) setTimeout(() => { kick(s, .55); wake(); }, s.x * .5);
      if (place.water) setTimeout(() => { const x = Math.min(...place.water.filter((_, i) => i % 2 === 0)) + 620; if (ring(x, H - 50, .9)) wake(); }, 500);
    }

    addEventListener('pointermove', touch, { passive: true });
    scene.addEventListener('pointerdown', touch, { passive: true });
    document.documentElement.addEventListener('pointerleave', touch, { passive: true });
    const settle = () => {   // the page changed around the picture: day and night, its size, motion turned off
      if (!gl || dead) return;
      if (reduced()) { cancelAnimationFrame(raf); raf = 0; canvas.classList.remove('is-alive'); return; }
      if (canvas.classList.contains('is-alive')) { size(); draw(); }
      if (place.fog) wake();
    };
    new ResizeObserver(settle).observe(scene);
    addEventListener('teacafe-theme', () => { for (let t = 0; t <= 900; t += 60) setTimeout(settle, t); });
    new MutationObserver(settle).observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    new IntersectionObserver(([entry], watcher) => {
      if (!entry.isIntersecting || seen) return;
      seen = true; watcher.disconnect();
      Promise.all([day, dark].map((image) => { image.loading = 'eager'; return image.decode(); })).then(() => { if (place.fog) wake(); breeze(); }).catch(() => {});
    }, { threshold: .35 }).observe(scene);
  }

  for (const scene of document.querySelectorAll('[data-life]')) if (PLACES[scene.dataset.life]) bring(scene, PLACES[scene.dataset.life]);
})();
