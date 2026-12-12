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
<title>請輸入密碼</title>
<style>
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body { display: grid; place-items: center; background: #000; color: #fff; font: 16px/1.5 system-ui, sans-serif; }
  main { display: grid; justify-items: center; gap: 24px; }
  label { color: #8a8a8a; font-size: 14px; letter-spacing: .08em; }
  .slots { position: relative; display: flex; gap: 16px; }
  .slot { width: 56px; height: 56px; border: 1.5px solid #666; border-radius: 50%; display: grid; place-items: center; transition: border-color .15s; }
  .slot.filled::after { content: ""; width: 14px; height: 14px; border-radius: 50%; background: #fff; }
  .slot.current { border-color: #fff; }
  /* The real input sits invisibly on top of the circles, so a tap opens the number pad. */
  input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; border: 0; font-size: 16px; caret-color: transparent; }
  .msg { min-height: 1.5em; margin: 0; color: #ff6b6b; font-size: 14px; }
  .shake { animation: shake .35s; }
  @keyframes shake { 20%, 60% { transform: translateX(-8px); } 40%, 80% { transform: translateX(8px); } }
  @media (prefers-reduced-motion: reduce) { .shake { animation: none; } }
</style>
</head>
<body>
<main>
  <label for="code">輸入四位數密碼</label>
  <div class="slots">
    <span class="slot"></span><span class="slot"></span><span class="slot"></span><span class="slot"></span>
    <input id="code" inputmode="numeric" autocomplete="off" maxlength="4" autofocus>
  </div>
  <p class="msg" role="alert"></p>
</main>
<script>
  const input = document.getElementById('code');
  const slots = document.querySelectorAll('.slot');
  const box = document.querySelector('.slots');
  const msg = document.querySelector('.msg');
  const paint = () => slots.forEach((slot, i) => {
    slot.classList.toggle('filled', i < input.value.length);
    slot.classList.toggle('current', i === input.value.length && document.activeElement === input);
  });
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
    if (res && res.ok) return location.reload();
    input.readOnly = false;
    input.value = '';
    paint();
    input.focus();
    msg.textContent = res ? '密碼錯誤' : '連線失敗，請再試一次';
    box.classList.remove('shake');
    void box.offsetWidth;
    box.classList.add('shake');
  });
  input.addEventListener('focus', paint);
  input.addEventListener('blur', paint);
  document.addEventListener('click', () => input.focus());
  paint();
</script>
</body>
</html>
`;
