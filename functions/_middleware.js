// Temporary password gate in front of the whole site (pages, assets and /api).
// To remove it: delete this file and set dist/_routes.json back to { "include": ["/api/*"], "exclude": [] }.
// _routes.json skips /assets/scenes/* so the 900 wiki frames don't each cost a Functions request.
const PASSWORD = '970221';
const COOKIE = 'tc_gate';

const cookieOf = request => (request.headers.get('Cookie') || '')
  .split(/;\s*/).find(part => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.pathname === '/__gate' && request.method === 'POST') {
    const { code } = await request.json().catch(() => ({}));
    if (code !== PASSWORD) return new Response(null, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    // Session cookie: closing the browser asks for the password again.
    return new Response(null, { status: 204, headers: {
      'Cache-Control': 'no-store',
      'Set-Cookie': `${COOKIE}=${PASSWORD}; Path=/; HttpOnly; Secure; SameSite=Lax`
    } });
  }
  if (cookieOf(request) === PASSWORD) return next();
  return new Response(GATE_PAGE, { status: 401, headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex'
  } });
}

const GATE_PAGE = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#000000">
<title>請輸入密碼</title>
<style>
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body { display: grid; place-items: center; overflow: hidden; color: #fff; font: 16px/1.5 system-ui, sans-serif;
    background: radial-gradient(ellipse at 50% 45%, #161616 0%, #080808 55%, #000 100%); }

  /* Gears turning in the background; meshed gears share a module and keep their teeth in step. */
  .gears { position: fixed; inset: 0; pointer-events: none; animation: fade 2s ease; transition: opacity .6s .1s; }
  .gears svg { position: absolute; overflow: visible; will-change: transform; }
  .gear { fill: url(#metal); fill-rule: evenodd; stroke: rgba(255,255,255,.09); }
  .ghost .gear { fill: none; stroke: rgba(255,255,255,.07); }
  .hub { fill: none; stroke: rgba(255,255,255,.08); }
  .vignette { position: fixed; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, transparent 35%, rgba(0,0,0,.7) 100%); }

  main { position: relative; display: grid; justify-items: center; gap: 22px; padding: 40px 40px 28px; border-radius: 18px;
    background: linear-gradient(180deg, rgba(24,24,24,.85), rgba(10,10,10,.85));
    border: 1px solid rgba(255,255,255,.08);
    box-shadow: 0 30px 80px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.05);
    -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
    animation: enter .9s cubic-bezier(.2,.7,.2,1); }
  label { color: #8f8f8f; font-size: 13px; letter-spacing: .24em; }
  .slots { position: relative; display: flex; gap: 10px; }
  .slot { width: 46px; height: 58px; border-radius: 10px; display: grid; place-items: center;
    background: linear-gradient(180deg, #1b1b1b, #0d0d0d); border: 1px solid #333;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.06), inset 0 -3px 8px rgba(0,0,0,.6), 0 2px 8px rgba(0,0,0,.5);
    transition: border-color .2s, box-shadow .2s; }
  .slot::before, .slot::after { content: ""; grid-area: 1 / 1; }
  .slot::after { width: 10px; height: 10px; border-radius: 50%; background: #fff; transform: scale(0); transition: transform .2s cubic-bezier(.3,1.6,.5,1); }
  .slot.filled { border-color: #555; }
  .slot.filled::after { transform: scale(1); }
  .slot.current { border-color: #cfcfcf; box-shadow: inset 0 1px 0 rgba(255,255,255,.08), 0 0 0 3px rgba(255,255,255,.06), 0 0 20px rgba(255,255,255,.07); }
  .slot.current::before { width: 1.5px; height: 22px; background: #fff; animation: blink 1s steps(1) infinite; }
  /* The real input sits invisibly on top of the boxes, so a tap opens the number pad. */
  input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; border: 0; font-size: 16px; caret-color: transparent; }
  .msg { min-height: 1.5em; margin: -6px 0 0; color: #ff6b6b; font-size: 13px; letter-spacing: .12em; }

  .err .slots { animation: shake .4s; }
  .err .slot { border-color: #a94442; }
  .err .slot::after { background: #ff6b6b; }
  .ok .slot { border-color: #eee; }
  .ok main { opacity: 0; transform: scale(1.03); transition: opacity .45s .3s, transform .7s .3s; }
  .ok .gears { opacity: 0; }

  @keyframes fade { from { opacity: 0; } }
  @keyframes enter { from { opacity: 0; transform: translateY(10px); } }
  @keyframes blink { 50% { opacity: 0; } }
  @keyframes shake { 20%, 60% { transform: translateX(-8px); } 40%, 80% { transform: translateX(8px); } }
  @media (max-width: 420px) {
    main { padding: 32px 20px 22px; }
    .slots { gap: 8px; }
    .slot { width: 40px; height: 52px; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation: none !important; transition: none !important; }
  }
</style>
</head>
<body>
<svg width="0" height="0" style="position: absolute" aria-hidden="true">
  <defs><radialGradient id="metal"><stop offset="0" stop-color="#1e1e1e"/><stop offset="1" stop-color="#0c0c0c"/></radialGradient></defs>
</svg>
<div class="gears" aria-hidden="true"></div>
<div class="vignette" aria-hidden="true"></div>
<main>
  <label for="code">輸入六位數密碼</label>
  <div class="slots">
    <span class="slot"></span><span class="slot"></span><span class="slot"></span>
    <span class="slot"></span><span class="slot"></span><span class="slot"></span>
    <input id="code" inputmode="numeric" autocomplete="off" maxlength="6" autofocus>
  </div>
  <p class="msg" role="alert"></p>
</main>
<script>
  const LENGTH = 6;
  const SECONDS_PER_TOOTH = 2.4;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = document.querySelector('.gears');
  let spins = [];

  const circle = (cx, cy, r) => 'M' + (cx + r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx - r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx + r) + ' ' + cy + 'Z';
  // N teeth, module m: pitch radius R = m * N / 2, so gears with the same m mesh at distance R1 + R2.
  const gearShape = (N, m) => {
    const R = m * N / 2, tip = R + m, root = R - 1.25 * m, step = 2 * Math.PI / N;
    const pt = (r, a) => (r * Math.cos(a)).toFixed(1) + ' ' + (r * Math.sin(a)).toFixed(1);
    let d = '';
    for (let i = 0; i < N; i++) {
      const a = i * step;
      d += (i ? 'L' : 'M') + pt(root, a - .3 * step) + 'L' + pt(tip, a - .16 * step) + 'L' + pt(tip, a + .16 * step) + 'L' + pt(root, a + .3 * step);
    }
    d += 'Z' + circle(0, 0, +Math.max(R * .12, 5).toFixed(1));
    if (N >= 18) {
      const rim = root - 1.6 * m, hub = R * .32, mid = (rim + hub) / 2, r = +((rim - hub) * .38).toFixed(1), k = N >= 36 ? 6 : 5;
      for (let i = 0; i < k; i++) d += circle(+(mid * Math.cos(i * 2 * Math.PI / k)).toFixed(1), +(mid * Math.sin(i * 2 * Math.PI / k)).toFixed(1), r);
    }
    return { d, R, size: tip + 2 };
  };
  // Positions in px. mesh: [index of the gear it bites into, direction in degrees].
  const layout = (W, H, u) => [
    { N: 40, m: 10, x: 90 * u, y: H - 80 * u },
    { N: 18, m: 10, mesh: [0, -40] },
    { N: 12, m: 10, mesh: [1, -100] },
    { N: 32, m: 10, x: W - 120 * u, y: 100 * u, dir: -1 },
    { N: 14, m: 10, mesh: [3, 150] },
    { N: 60, m: 8, x: W - 160 * u, y: H + 40 * u, ghost: true },
    { N: 24, m: 6, x: 180 * u, y: 150 * u, ghost: true, dir: -1 }
  ];
  const build = () => {
    spins.forEach(spin => spin.cancel());
    spins = [];
    stage.textContent = '';
    const W = innerWidth, H = innerHeight, u = Math.max(W, H) / 1600;
    const gears = layout(W, H, u);
    gears.forEach(g => {
      const shape = gearShape(g.N, g.m);
      g.R = shape.R;
      if (g.mesh) {
        const p = gears[g.mesh[0]], phi = g.mesh[1], rad = phi * Math.PI / 180, dist = (p.R + g.R) * u;
        g.x = p.x + dist * Math.cos(rad);
        g.y = p.y + dist * Math.sin(rad);
        g.dir = -p.dir;
        g.angle = phi + 180 - (p.angle - phi) * p.N / g.N + 180 / g.N;
      } else {
        g.dir = g.dir || 1;
        g.angle = 0;
      }
      const s = shape.size, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', [-s, -s, 2 * s, 2 * s].join(' '));
      svg.setAttribute('width', 2 * s * u);
      svg.setAttribute('height', 2 * s * u);
      svg.style.left = (g.x - s * u) + 'px';
      svg.style.top = (g.y - s * u) + 'px';
      if (g.ghost) svg.classList.add('ghost');
      svg.innerHTML = '<path class="gear" vector-effect="non-scaling-stroke" d="' + shape.d + '"/>'
        + (g.ghost ? '' : '<circle class="hub" vector-effect="non-scaling-stroke" r="' + (g.R * .32).toFixed(1) + '"/>');
      stage.appendChild(svg);
      const from = 'rotate(' + g.angle + 'deg)', to = 'rotate(' + (g.angle + g.dir * 360) + 'deg)';
      if (still) svg.style.transform = from;
      else spins.push(svg.animate([{ transform: from }, { transform: to }], { duration: g.N * SECONDS_PER_TOOTH * 1000, iterations: Infinity }));
    });
  };
  build();
  let resizeTimer;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(build, 150); });

  const input = document.getElementById('code');
  const slots = document.querySelectorAll('.slot');
  const msg = document.querySelector('.msg');
  const paint = () => slots.forEach((slot, i) => {
    slot.classList.toggle('filled', i < input.value.length);
    slot.classList.toggle('current', i === input.value.length && document.activeElement === input);
  });
  input.addEventListener('input', async () => {
    input.value = input.value.replace(/[^0-9]/g, '').slice(0, LENGTH);
    msg.textContent = '';
    paint();
    if (input.value.length < LENGTH) return;
    input.readOnly = true;
    const res = await fetch('/__gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: input.value })
    }).catch(() => null);
    if (res && res.ok) {
      spins.forEach(spin => spin.updatePlaybackRate(8));
      document.body.classList.add('ok');
      return setTimeout(() => location.reload(), 800);
    }
    msg.textContent = res ? '密碼錯誤' : '連線失敗，請再試一次';
    document.body.classList.add('err');
    setTimeout(() => {
      document.body.classList.remove('err');
      input.value = '';
      input.readOnly = false;
      paint();
      input.focus();
    }, 450);
  });
  input.addEventListener('focus', paint);
  input.addEventListener('blur', paint);
  document.addEventListener('click', () => input.focus());
  paint();
</script>
</body>
</html>
`;
