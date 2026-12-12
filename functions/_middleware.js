// Temporary password gate in front of the whole site (pages, assets and /api).
// To remove it: delete this file and set dist/_routes.json back to { "include": ["/api/*"], "exclude": [] }.
// _routes.json skips /assets/scenes/* so the 900 wiki frames don't each cost a Functions request.
const PASSWORD = '0221';
const COOKIE = 'tc_gate';

const cookieOf = request => (request.headers.get('Cookie') || '')
  .split(/;\s*/).find(part => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.pathname === '/__gate' && request.method === 'POST') {
    const { code } = await request.json().catch(() => ({}));
    if (code !== PASSWORD) return new Response(null, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    return new Response(null, { status: 204, headers: {
      'Cache-Control': 'no-store',
      'Set-Cookie': `${COOKIE}=${PASSWORD}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`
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
  body { display: grid; place-items: center; overflow: hidden; background: #000; color: #fff; font: 16px/1.5 system-ui, sans-serif; }

  /* Background: a faint grid with light running along some of its lines. Lines sit at 50% +/- 40px + n * 80px. */
  .bg { position: fixed; inset: 0; pointer-events: none; overflow: hidden; animation: fade 1.6s ease;
    -webkit-mask: radial-gradient(ellipse at center, #000 15%, rgba(0,0,0,.5) 50%, transparent 85%);
            mask: radial-gradient(ellipse at center, #000 15%, rgba(0,0,0,.5) 50%, transparent 85%); }
  .grid { position: absolute; inset: 0;
    background: linear-gradient(rgba(255,255,255,.07) 1px, transparent 1px) center / 80px 80px,
                linear-gradient(90deg, rgba(255,255,255,.07) 1px, transparent 1px) center / 80px 80px; }
  .beam { position: absolute; opacity: 0; }
  .beam.x { left: 0; width: 260px; height: 1px; background: linear-gradient(90deg, transparent, rgba(255,255,255,.8), transparent); animation: run-x 8s linear infinite; }
  .beam.y { top: 0; width: 1px; height: 260px; background: linear-gradient(180deg, transparent, rgba(255,255,255,.8), transparent); animation: run-y 9s linear infinite; }
  .beam:nth-child(2) { top: calc(50% - 120px); }
  .beam:nth-child(3) { top: calc(50% + 200px); animation-duration: 11s; animation-delay: -5s; animation-direction: reverse; }
  .beam:nth-child(4) { left: calc(50% - 200px); animation-delay: -2s; }
  .beam:nth-child(5) { left: calc(50% + 280px); animation-duration: 12s; animation-delay: -7s; animation-direction: reverse; }
  @keyframes run-x { 0% { transform: translateX(-260px); opacity: 0; } 15%, 85% { opacity: 1; } 100% { transform: translateX(100vw); opacity: 0; } }
  @keyframes run-y { 0% { transform: translateY(-260px); opacity: 0; } 15%, 85% { opacity: 1; } 100% { transform: translateY(100vh); opacity: 0; } }

  /* Panel: black block with four corner marks. */
  main { --c: rgba(255,255,255,.4); position: relative; display: grid; justify-items: center; gap: 28px; padding: 48px 56px 36px;
    background-color: #000; background-repeat: no-repeat;
    background-image: linear-gradient(var(--c) 0 0), linear-gradient(var(--c) 0 0), linear-gradient(var(--c) 0 0), linear-gradient(var(--c) 0 0),
                      linear-gradient(var(--c) 0 0), linear-gradient(var(--c) 0 0), linear-gradient(var(--c) 0 0), linear-gradient(var(--c) 0 0);
    background-position: left top, left top, right top, right top, left bottom, left bottom, right bottom, right bottom;
    background-size: 18px 1px, 1px 18px, 18px 1px, 1px 18px, 18px 1px, 1px 18px, 18px 1px, 1px 18px;
    animation: enter .8s cubic-bezier(.2,.7,.2,1); }
  label { color: #8a8a8a; font-size: 13px; letter-spacing: .24em; }
  .slots { position: relative; display: flex; gap: 16px; }
  .slot { width: 56px; height: 56px; border: 1px solid #666; border-radius: 50%; display: grid; place-items: center; transition: border-color .2s, background-color .2s; }
  .slot::after { content: ""; width: 12px; height: 12px; border-radius: 50%; background: #fff; transform: scale(0); transition: transform .2s cubic-bezier(.3,1.6,.5,1); }
  .slot.filled { border-color: #bbb; }
  .slot.filled::after { transform: scale(1); }
  .slot.current { border-color: #fff; animation: pulse 1.6s ease-out infinite; }
  /* The real input sits invisibly on top of the circles, so a tap opens the number pad. */
  input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; border: 0; font-size: 16px; caret-color: transparent; }
  .bar { justify-self: stretch; height: 1px; margin-top: -10px; background: rgba(255,255,255,.12); }
  .bar::after { content: ""; display: block; height: 100%; background: #fff; transform: scaleX(calc(var(--n, 0) / 4)); transform-origin: left; transition: transform .3s cubic-bezier(.2,.7,.2,1); }
  .msg { min-height: 1.5em; margin: -12px 0 0; color: #ff6b6b; font-size: 13px; letter-spacing: .12em; }

  .err .slots { animation: shake .4s; }
  .err .slot { border-color: #ff6b6b; }
  .err .slot::after, .err .bar::after { background: #ff6b6b; }
  .ok .slot { border-color: #fff; background-color: #fff; }
  .ok main { opacity: 0; transform: scale(1.04); transition: opacity .4s .2s, transform .6s .2s; }
  .ok .bg { opacity: 0; transition: opacity .5s .1s; }

  @keyframes fade { from { opacity: 0; } }
  @keyframes enter { from { opacity: 0; transform: translateY(8px); } }
  @keyframes pulse { from { box-shadow: 0 0 0 0 rgba(255,255,255,.3); } to { box-shadow: 0 0 0 10px rgba(255,255,255,0); } }
  @keyframes shake { 20%, 60% { transform: translateX(-8px); } 40%, 80% { transform: translateX(8px); } }
  @media (max-width: 420px) {
    main { padding: 40px 24px 28px; }
    .slots { gap: 12px; }
    .slot { width: 52px; height: 52px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .beam { display: none; }
    *, *::after { animation: none !important; transition: none !important; }
  }
</style>
</head>
<body>
<div class="bg" aria-hidden="true">
  <div class="grid"></div>
  <span class="beam x"></span><span class="beam x"></span><span class="beam y"></span><span class="beam y"></span>
</div>
<main>
  <label for="code">輸入四位數密碼</label>
  <div class="slots">
    <span class="slot"></span><span class="slot"></span><span class="slot"></span><span class="slot"></span>
    <input id="code" inputmode="numeric" autocomplete="off" maxlength="4" autofocus>
  </div>
  <div class="bar" aria-hidden="true"></div>
  <p class="msg" role="alert"></p>
</main>
<script>
  const input = document.getElementById('code');
  const slots = document.querySelectorAll('.slot');
  const msg = document.querySelector('.msg');
  const paint = () => {
    const n = input.value.length;
    document.body.style.setProperty('--n', n);
    slots.forEach((slot, i) => {
      slot.classList.toggle('filled', i < n);
      slot.classList.toggle('current', i === n && document.activeElement === input);
    });
  };
  input.addEventListener('input', async () => {
    input.value = input.value.replace(/[^0-9]/g, '').slice(0, 4);
    msg.textContent = '';
    paint();
    if (input.value.length < 4) return;
    input.readOnly = true;
    const res = await fetch('/__gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: input.value })
    }).catch(() => null);
    if (res && res.ok) {
      document.body.classList.add('ok');
      return setTimeout(() => location.reload(), 600);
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
