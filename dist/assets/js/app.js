const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const pathPage = (location.pathname.split("/").pop() || "index.html").toLowerCase();
const page = pathPage.includes('.') ? pathPage : `${pathPage}.html`;

// Site map: four categories of [label, href, flag]. "soon" = page not built yet (shown, not linked);
// "admin" = officials only (unhidden by loadAuth; the server still checks every admin request).
// One entry per page: in-page sections (a job, the Wiki search) are reached on the page itself.
const DISCORD_INVITE = "https://discord.gg/FHCSjfD9Fq";
const SITE_NAV = [
  ["探索暖居", [["首頁", "/"], ["規則", "/rules"], ["如何加入", "/#join"], ["關於我們", "/about", "soon"]]],
  ["遊戲百科", [["百科全書", "/wiki"], ["職業指南", "/careers"], ["指令指南", "/wiki/commands", "soon"]]],
  ["玩家社群", [["公告", "/news"], ["玩家論壇", "/forum"], ["玩家相冊", "/gallery"], ["月映茶行", "/market"], ["感謝支持", "/supporters"]]],
  ["居民中心", [["個人資料", "/resident/profile", "soon"], ["遊戲資訊", "/resident/game", "soon"], ["儲值與訂單", "/resident/orders", "soon"], ["客服中心", "/resident/support", "soon"], ["通知中心", "/resident/notifications", "soon"], ["我的內容", "/resident/content", "soon"], ["管理後台", "/admin", "admin"]]],
];
const herePath = location.pathname.replace(/(\/index)?\.html$/, "").replace(/(.)\/$/, "$1") || "/";
const navLink = ([label, href, flag]) => flag === "soon"
  ? `<span class="nav-link is-soon" aria-disabled="true">${label}<small>即將開放</small></span>`
  : `<a class="nav-link" href="${href}"${flag === "admin" ? " data-official-link hidden" : ""}${href === herePath ? ' aria-current="page"' : ""}>${label}</a>`;

// Line icons from /assets/icons.svg (see the .icon style in site.css).
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="/assets/icons.svg#i-${name}"/></svg>`;

const header = $("[data-header]");
if (header) {
  header.innerHTML = `<header class="topbar topbar-hidden">
    <button class="nav-toggle" type="button" data-nav-toggle aria-controls="site-nav" aria-expanded="false" aria-label="開啟選單"><span aria-hidden="true"></span></button>
    <a class="brand" href="/"><img class="brand-icon" src="/image/brand/teacafe-icon-192.png" alt=""><span><b>茶咖暖居</b><small>TEACAFE</small></span></a>
    <nav class="site-nav" id="site-nav" aria-label="主要導覽">${SITE_NAV.map(([name, items]) => `<details class="nav-group"${items.some(([, href]) => href === herePath) ? " data-current" : ""}><summary class="nav-cat">${name}</summary><div class="nav-menu">${items.map(navLink).join("")}</div></details>`).join("")}<a class="nav-discord" href="${DISCORD_INVITE}" target="_blank" rel="noopener noreferrer">加入 Discord</a></nav>
    <div class="top-tools">
      <a class="discord-invite" href="${DISCORD_INVITE}" target="_blank" rel="noopener noreferrer" aria-label="加入茶咖暖居 Discord 伺服器" title="加入 Discord 伺服器"><img src="/image/discord.svg" alt=""></a>
      <details class="top-pop">
        <summary class="topbar-music-toggle" data-music-toggle aria-label="背景音樂與音量" title="背景音樂"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="speaker-body" d="M3 9v6h4l5 4V5L7 9H3Z"/><path class="speaker-on" d="M16 8a6 6 0 0 1 0 8m2-11a10 10 0 0 1 0 14"/><path class="speaker-off" d="m16 9 5 6m0-6-5 6"/></svg></summary>
        <div class="pop-panel pop-volume">
          <div class="pop-row"><div class="prm-text"><b>背景音樂</b><small>山居吟 · 龔一</small></div><button type="button" class="prm-switch" data-music-switch role="switch" aria-checked="true" aria-label="背景音樂"><span class="prm-knob"></span></button></div>
          <div class="pop-row pop-col"><div class="prm-text"><b>音量</b><small class="num"><span data-music-value>18</span>%</small></div><div class="prm-volume" data-volume-bars></div></div>
        </div>
      </details>
      <button class="mc-nav settings-button" data-settings aria-label="設定" title="設定">${icon("sliders")}</button>
      <details class="top-pop">
        <summary class="avatar-button" data-avatar aria-label="帳號選單" title="帳號"><img alt="" hidden>${icon("user")}</summary>
        <div class="pop-panel pop-account" data-account-menu></div>
      </details>
    </div>
  </header>
  <div class="nav-scrim" data-nav-scrim hidden></div>
  <button class="topbar-peek" type="button" data-topbar-peek aria-label="顯示導覽列"></button>`;
}

const footer = $("[data-footer]");
if (footer) {
  footer.innerHTML = `<footer class="site-footer">
    <a class="brand" href="#top" data-to-top aria-label="回到頁面頂端"><img class="brand-icon" src="/image/brand/teacafe-icon-192.png" alt=""><span><b>茶咖暖居</b><small>TEACAFE</small></span></a>
    <nav class="footer-nav" aria-label="網站地圖">${SITE_NAV.map(([name, items]) => [name, items.filter(([, href, flag]) => !flag && !href.includes("#"))]).filter(([, items]) => items.length).map(([name, items]) => `<div><b>${name}</b>${items.map(navLink).join("")}</div>`).join("")}</nav>
  </footer>`;
  // The footer seal returns to the top of this page (the home page glides, see home-journey.js).
  footer.querySelector("[data-to-top]")?.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
}

// Stylesheets are linked in each page head in cascade order: base.css, page CSS, site.css.
document.body.insertAdjacentHTML("beforeend", `
<div class="toast" id="toast" role="status"></div>
<dialog id="settings" class="prm" aria-label="網站設定"><form method="dialog" class="prm-sheet">
  <header class="prm-head"><h2>設定</h2><button class="prm-x" value="close" aria-label="關閉設定" type="submit">×</button></header>
  <div class="prm-body">
  <section class="prm-group" aria-labelledby="prm-audio-h">
    <h3 id="prm-audio-h">音訊</h3>
    <div class="prm-row"><div class="prm-text"><b>背景音樂</b><small>山居吟 · 龔一</small></div><button type="button" class="prm-switch" id="music-switch" data-music-switch role="switch" aria-checked="true" aria-label="背景音樂"><span class="prm-knob"></span></button></div>
    <div class="prm-row prm-col"><div class="prm-text"><b>音量</b><small class="num"><span id="music-value" data-music-value>18</span>%</small></div><div class="prm-volume" data-volume-bars></div></div>
  </section>
  <section class="prm-group" aria-labelledby="prm-ui-h">
    <h3 id="prm-ui-h">介面</h3>
    <div class="prm-row"><div class="prm-text"><b>文字大小</b><small>標題與內文按比例調整</small></div><div class="prm-seg" id="text-size-seg" role="group" aria-label="文字大小"></div></div>
    <div class="prm-row"><div class="prm-text"><b>文字樣式</b></div><div class="prm-seg" id="font-style-seg" role="group" aria-label="文字樣式"></div></div>
    <div class="prm-row"><div class="prm-text"><b>日夜</b><small>自動：台灣時間 18:00–06:00 為夜晚</small></div><div class="prm-seg" id="theme-seg" role="group" aria-label="日夜"></div></div>
    <div class="prm-row"><div class="prm-text"><b>開場動畫</b><small>每次開網站播放一次；新版本首次造訪仍會播放</small></div><button type="button" class="prm-switch" id="intro-switch" role="switch" aria-checked="true" aria-label="頁面開場動畫"><span class="prm-knob"></span></button></div>
  </section>
  <section class="prm-group" aria-labelledby="prm-acct-h">
    <h3 id="prm-acct-h">帳號</h3>
    <div class="prm-row"><div class="prm-text"><b>Discord</b><small data-settings-auth>未登入</small></div><button type="button" class="prm-btn" data-settings-discord>登入</button></div>
  </section>
  <nav class="prm-foot"><a class="prm-link" href="/">回到首頁</a><button value="close" class="prm-btn prm-btn-dark" type="submit">完成</button></nav>
  </div>
</form></dialog>`);

const toast = (message) => {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => el.classList.remove("show"), 1900);
};
const authResult = new URL(location.href);
const authNotice = { cancelled: "已取消 Discord 授權。", expired: "登入已過期，請重新嘗試。", failed: "Discord 登入暫時失敗，請稍後重試。" }[authResult.searchParams.get("auth")];
if (authNotice) {
  authResult.searchParams.delete("auth");
  history.replaceState(null, "", authResult.pathname + authResult.search + authResult.hash);
  queueMicrotask(() => toast(authNotice));
}

let resumeMusicTime = Math.max(0, Number(sessionStorage.getItem("teacafe-music-time")) || 0);
const musicAudio = new Audio("/audio/" + encodeURIComponent("山居吟.mp3"));
musicAudio.preload = "none";
musicAudio.loop = true;

let musicOn = localStorage.getItem("teacafe-music-on") !== "false";

let musicVol = Math.max(0, Math.min(100, Number(localStorage.getItem("teacafe-music-vol") ?? 18) || 0));
let audioUnlocked = false;
musicAudio.addEventListener("loadedmetadata", () => {
  if (resumeMusicTime > 0 && resumeMusicTime < musicAudio.duration - 1) musicAudio.currentTime = resumeMusicTime;
  resumeMusicTime = 0;
});
addEventListener("pagehide", () => {
  if (Number.isFinite(musicAudio.currentTime)) sessionStorage.setItem("teacafe-music-time", String(musicAudio.currentTime));
});

function startMusic() {
  musicAudio.volume = Math.max(0, Math.min(1, musicVol / 100));
  const promise = musicAudio.play();
  if (promise?.catch) promise.catch(() => {});
}
function stopMusic() {
  musicAudio.pause();
}
function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  if (musicOn) startMusic();
}
document.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
document.addEventListener("keydown", unlockAudio, { once: true });

// Functional interface settings.
const textScaleOptions = ["normal", "125", "150", "200"];
const savedScale = localStorage.getItem("teacafe-text-size");
let textScale = textScaleOptions.includes(savedScale) ? savedScale : savedScale === "large" ? "125" : "normal";
let pixelText = localStorage.getItem("teacafe-font-style") === "pixel";
function applyInterfaceSettings() {
  document.documentElement.dataset.textSize = textScale;
  document.documentElement.dataset.fontStyle = pixelText ? "pixel" : "normal";
  $$('#text-size-seg [data-value]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.value === textScale)));
  $$('#font-style-seg [data-value]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.value === (pixelText ? "pixel" : "normal"))));
}
applyInterfaceSettings();

const settings = $("#settings");
$("[data-settings]")?.addEventListener("click", () => settings.showModal());
settings?.addEventListener('click', (event) => { if (event.target === settings) settings.close(); });

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  // The menu closes first: the drawer, then an open category or topbar panel.
  if (closeNav()) { event.preventDefault(); return; }
  const openDialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (openDialog && openDialog !== settings) return;
  // A page's own open modal panel (e.g. the Wiki reader) or a camera flight handles its own Esc.
  if (document.querySelector('[aria-modal="true"]:not(dialog):not([inert])') || document.documentElement.hasAttribute('data-journey-flying')) return;
  event.preventDefault();
  if (settings.open) { settings.close(); return; }
  settings.showModal();
}, { capture: true });

// Volume bars: a fixed centre indicator with rolling digits over a row of bars
// that slides beneath it. Bars rise into a gentle peak around the indicator.
window.TeaVolumeBars = function (host, { min = 0, max = 100, value = 0, step = 5, onInput } = {}) {
  const BAR_GAP = 7;                       // px between bar centres (3px bar + 4px gap in site-ui.css)
  const BAR_WIDTH = 3;
  const BAR_COUNT = max - min + 1;         // one bar per value, so the stem always settles on a bar
  const SPAN = (BAR_COUNT - 1) * BAR_GAP;  // px length of the whole scale
  const unitsPerPx = (max - min) / SPAN;
  const clampValue = (v) => Math.min(max, Math.max(min, v));
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";

  host.classList.add("vol");
  host.tabIndex = 0;
  host.setAttribute("role", "slider");
  host.setAttribute("aria-label", "音量");
  host.setAttribute("aria-valuemin", String(min));
  host.setAttribute("aria-valuemax", String(max));
  host.setAttribute("aria-orientation", "horizontal");
  const track = document.createElement("div");
  track.className = "vol-track";
  const bars = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    const bar = document.createElement("span");
    bar.className = "vol-bar";
    track.append(bar);
    bars.push(bar);
  }
  const pin = document.createElement("div");
  pin.className = "vol-pin";
  const pill = document.createElement("div");
  pill.className = "vol-pill";
  const reels = [];
  for (let d = 0; d < 3; d++) {
    const digit = document.createElement("span");
    digit.className = "vol-digit";
    const reel = document.createElement("span");
    reel.className = "vol-reel";
    for (let n = 0; n < 10; n++) {
      const glyph = document.createElement("i");
      glyph.textContent = String(n);
      reel.append(glyph);
    }
    digit.append(reel);
    pill.append(digit);
    reels.push({ digit, reel });
  }
  const stem = document.createElement("span");
  stem.className = "vol-stem";
  pin.append(pill, stem);
  host.append(track, pin);

  let current = clampValue(Number(value) || 0);
  let shown = -1;
  let raf = 0, tweenRaf = 0, idleTimer = 0;

  function paintDigits() {
    const rounded = Math.round(current);
    if (rounded === shown) return;
    shown = rounded;
    const text = String(rounded).padStart(2, "0");
    const offset = 3 - text.length;
    reels.forEach(({ digit, reel }, index) => {
      const char = text[index - offset];
      digit.classList.toggle("off", char === undefined);
      if (char !== undefined) reel.style.transform = `translateY(-${Number(char)}em)`;
    });
    host.setAttribute("aria-valuenow", String(rounded));
    host.setAttribute("aria-valuetext", rounded + "%");
  }
  function paint() {
    raf = 0;
    const centre = host.clientWidth / 2;
    // Bars are positioned by their left edge; shift by half a bar so the bar centre meets the stem centre.
    const offset = centre - BAR_WIDTH / 2 - ((current - min) / (max - min)) * SPAN;
    track.style.transform = `translateX(${offset.toFixed(2)}px)`;
    for (let i = 0; i < BAR_COUNT; i++) {
      const dx = offset + BAR_WIDTH / 2 + i * BAR_GAP - centre;
      const peak = Math.exp(-(dx * dx) / (2 * 90 * 90));
      bars[i].style.height = (8 + 26 * peak).toFixed(1) + "px";
      bars[i].style.opacity = (0.3 + 0.7 * Math.exp(-(dx * dx) / (2 * 170 * 170))).toFixed(2);
    }
    paintDigits();
  }
  const queuePaint = () => { if (!raf) raf = requestAnimationFrame(paint); };

  function setValue(next, { animate = false, notify = true } = {}) {
    next = clampValue(next);
    cancelAnimationFrame(tweenRaf);
    const finish = () => { if (notify && onInput) onInput(Math.round(current)); };
    if (!animate || reduced()) { current = next; queuePaint(); finish(); return; }
    const from = current, t0 = performance.now(), duration = 320;
    const frame = (now) => {
      const k = Math.min(1, (now - t0) / duration);
      current = from + (next - from) * (1 - Math.pow(1 - k, 3));
      paint();
      if (k < 1) tweenRaf = requestAnimationFrame(frame);
      else finish();
    };
    tweenRaf = requestAnimationFrame(frame);
  }

  // The pin expands while adjusting and settles back into a short centre bar.
  function expand() {
    clearTimeout(idleTimer);
    host.classList.add("vol-live");
  }
  function scheduleCollapse() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => host.classList.remove("vol-live"), 1100);
  }

  let dragId = null, startX = 0, startVal = 0, moved = false;
  host.addEventListener("pointerdown", (event) => {
    dragId = event.pointerId;
    try { host.setPointerCapture(dragId); } catch {}
    startX = event.clientX;
    startVal = current;
    moved = false;
    expand();
    event.preventDefault();
  });
  host.addEventListener("pointermove", (event) => {
    if (dragId !== event.pointerId) return;
    const dx = event.clientX - startX;
    if (Math.abs(dx) > 3) moved = true;
    if (moved) setValue(startVal - dx * unitsPerPx);
  });
  const endDrag = (event) => {
    if (dragId !== event.pointerId) return;
    try { host.releasePointerCapture(dragId); } catch {}
    dragId = null;
    if (!moved) {
      const rect = host.getBoundingClientRect();
      const fromCentre = event.clientX - (rect.left + rect.width / 2);
      setValue(Math.round(startVal + fromCentre * unitsPerPx), { animate: true });
    } else setValue(Math.round(current), { animate: true }); // settle onto the nearest bar
    scheduleCollapse();
  };
  host.addEventListener("pointerup", endDrag);
  host.addEventListener("pointercancel", endDrag);
  host.addEventListener("keydown", (event) => {
    const moves = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: step * 2, PageDown: -step * 2 };
    let next = null;
    if (event.key in moves) next = Math.round(current) + moves[event.key];
    else if (event.key === "Home") next = min;
    else if (event.key === "End") next = max;
    if (next === null) return;
    event.preventDefault();
    expand();
    setValue(next, { animate: true });
    scheduleCollapse();
  });
  host.addEventListener("blur", () => host.classList.remove("vol-live"));
  if (typeof ResizeObserver === "function") new ResizeObserver(queuePaint).observe(host);
  paint();
  return { set: (v) => setValue(v, { notify: false }), get: () => Math.round(current) };
};

const musicSwitches = $$("[data-music-switch]");
const topbarMusic = $("[data-music-toggle]");
const setSwitch = (el, on) => el && el.setAttribute("aria-checked", String(Boolean(on)));
// One on/off state and one volume for the settings dialog and the topbar speaker panel.
function renderMusic() {
  musicSwitches.forEach((el) => setSwitch(el, musicOn));
  topbarMusic?.classList.toggle("is-muted", !musicOn || musicVol === 0);
}
function toggleMusic() {
  musicOn = !musicOn;
  localStorage.setItem("teacafe-music-on", String(musicOn));
  renderMusic();
  if (musicOn) { audioUnlocked = true; startMusic(); } else stopMusic();
}
renderMusic();
musicSwitches.forEach((el) => el.addEventListener("click", toggleMusic));
const musicValueOuts = $$("[data-music-value]");
musicValueOuts.forEach((el) => { el.textContent = String(musicVol); });
const volumeBars = window.TeaVolumeBars ? $$("[data-volume-bars]").map((host) => window.TeaVolumeBars(host, {
  value: musicVol,
  onInput: (value) => {
    musicVol = value;
    musicValueOuts.forEach((el) => { el.textContent = String(value); });
    volumeBars.forEach((bars) => { if (bars.get() !== value) bars.set(value); });
    localStorage.setItem("teacafe-music-vol", String(value));
    musicAudio.volume = value / 100;
    renderMusic();
  }
})) : [];
const introSwitch = $("#intro-switch");
let introEnabled = localStorage.getItem("teacafe-intro-enabled") !== "false";
setSwitch(introSwitch, introEnabled);
introSwitch?.addEventListener("click", () => {
  introEnabled = !introEnabled;
  localStorage.setItem("teacafe-intro-enabled", String(introEnabled));
  setSwitch(introSwitch, introEnabled);
});
function buildSegment(host, options, setter) {
  if (!host) return;
  host.replaceChildren(...options.map(([value, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.value = value;
    button.textContent = label;
    button.addEventListener("click", () => { setter(value); applyInterfaceSettings(); });
    return button;
  }));
}
buildSegment($("#text-size-seg"), [["normal", "標準"], ["125", "125%"], ["150", "150%"], ["200", "200%"]], (value) => {
  textScale = value;
  localStorage.setItem("teacafe-text-size", value);
});
buildSegment($("#font-style-seg"), [["normal", "一般"], ["pixel", "像素"]], (value) => {
  pixelText = value === "pixel";
  localStorage.setItem("teacafe-font-style", value);
});
// Site day/night (intro-gate.js applies it before first paint): the home film (home-journey.js) and
// page scenes (scroll-scene.js) read the same key and listen for the event.
const themeOptions = ["auto", "day", "night"];
const savedTheme = localStorage.getItem("teacafe-theme");
let homeTheme = themeOptions.includes(savedTheme) ? savedTheme : "auto";
const paintTheme = () => $$('#theme-seg [data-value]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === homeTheme)));
buildSegment($("#theme-seg"), [["auto", "自動"], ["day", "白天"], ["night", "夜晚"]], (value) => {
  homeTheme = value;
  localStorage.setItem("teacafe-theme", value);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Taipei", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  document.body.classList.toggle("theme-night", value === "night" || (value === "auto" && (hour >= 18 || hour < 6)));
  dispatchEvent(new Event("teacafe-theme"));
});
$("#theme-seg")?.addEventListener("click", paintTheme);
paintTheme();
applyInterfaceSettings();

$$('[data-copy]').forEach((button) => button.addEventListener("click", async () => {
  const value = button.dataset.copy === "SERVER_IP" ? "teacafe.xyz" : button.dataset.copy;
  try { await navigator.clipboard.writeText(value); toast("已拓下 " + value + "・可直接貼上"); }
  catch { toast(value); }
}));

// Live status, refreshed every minute. The player scroll (卷一) unrolls with a head per player.
function renderPlayerScroll(state, players = []) {
  const scroll = $("[data-player-scroll]");
  const heads = $("[data-online-player-heads]");
  if (!heads) return;
  heads.replaceChildren(...players.map((player) => {
    const figure = document.createElement("figure");
    figure.className = "player-head";
    const image = document.createElement("img");
    image.className = "online-player-head";
    image.src = `https://mc-heads.net/avatar/${encodeURIComponent(player.uuid)}/40`;
    image.alt = player.name ? `${player.name} 的頭像` : "玩家頭像";
    image.width = 40;
    image.height = 40;
    image.loading = "lazy";
    image.decoding = "async";
    figure.append(image);
    if (player.name) {
      const caption = document.createElement("figcaption");
      caption.textContent = player.name;
      figure.append(caption);
    }
    return figure;
  }));
  if (!scroll) return;
  scroll.dataset.state = state;
  const empty = scroll.querySelector("[data-player-empty]");
  if (empty) empty.textContent = { online: "山中暫無旅人，等你來", offline: "山門暫閉，稍後再來", unknown: "暫時看不見山中的動靜" }[state] || "";
  window.dispatchEvent(new CustomEvent("teacafe-players", { detail: { state, count: players.length } }));
}
async function loadServerStatus() {
  const status = $("[data-server-status]");
  if (!status) return;
  status.classList.remove("status-loading", "status-offline", "status-online");
  try {
    const response = await fetch("/api/server/status", { headers: { Accept: "application/json" }, cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok && data.online !== false) throw new Error("status");
    const address = $("[data-server-address]");
    if (address) address.textContent = data.address || "teacafe.xyz";
    if (data.online) {
      status.textContent = "● 線上";
      status.classList.add("status-online");
      $("[data-server-players]").textContent = `${data.players.online} / ${data.players.max}`;
      $("[data-server-version]").textContent = data.version || "26.3";
      renderPlayerScroll("online", Array.isArray(data.players?.list) ? data.players.list : []);
    } else {
      status.textContent = "● 離線";
      status.classList.add("status-offline");
      $("[data-server-players]").textContent = "0 / 0";
      $("[data-server-version]").textContent = "26.3";
      renderPlayerScroll("offline");
    }
  } catch {
    status.textContent = "狀態無法取得";
    status.classList.add("status-offline");
    renderPlayerScroll("unknown");
  }
}
loadServerStatus();
if ($("[data-server-status]")) setInterval(() => { if (!document.hidden) loadServerStatus(); }, 60000);

const TEACAFE_STARTED_AT = Date.parse("2026-08-07T00:00:00+08:00");
const uptimeEl = $("[data-server-uptime]");
const uptimeSeconds = () => Math.max(0, Math.floor((Date.now() - TEACAFE_STARTED_AT) / 1000));
function renderUptime(total) {
  const days = Math.floor(total / 86400);
  const hours = Math.floor(total % 86400 / 3600);
  const minutes = Math.floor(total % 3600 / 60);
  const seconds = total % 60;
  uptimeEl.textContent = `${days}天 ${String(hours).padStart(2, "0")}小時 ${String(minutes).padStart(2, "0")}分鐘 ${String(seconds).padStart(2, "0")}秒`;
}
if (uptimeEl) {
  // First paint counts up from a random earlier day to the real elapsed time, then ticks live.
  const tick = () => renderUptime(uptimeSeconds());
  let uptimeStarted = false;
  const beginUptime = () => {
    if (uptimeStarted) return;
    uptimeStarted = true;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";
    if (reduce) { tick(); setInterval(tick, 1000); return; }
    const from = Math.floor(uptimeSeconds() * (0.2 + Math.random() * 0.5));
    const started = performance.now();
    const duration = 2400;
    const frame = (now) => {
      const k = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - k, 4);
      renderUptime(Math.floor(from + (uptimeSeconds() - from) * eased));
      if (k < 1) requestAnimationFrame(frame);
      else setInterval(tick, 1000);
    };
    requestAnimationFrame(frame);
  };
  renderUptime(0);
  if ("IntersectionObserver" in window) {
    const uptimeWatch = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { uptimeWatch.disconnect(); beginUptime(); }
    }, { threshold: 0.4 });
    uptimeWatch.observe(uptimeEl);
  } else beginUptime();
}

let authState = { authenticated: false };
const authName = (user) => user?.global_name || user?.username || "Discord 使用者";
async function loadAuth() {
  try {
    const response = await fetch("/api/auth/me", { headers: { Accept: "application/json" } });
    authState = response.ok ? await response.json() : { authenticated: false };
  } catch {
    authState = { authenticated: false };
  }
  $$('[data-official-link]').forEach(link => { link.hidden = !authState.is_official; });
  const avatar = $('[data-avatar]');
  if (avatar) {
    const image = avatar.querySelector('img');
    if (authState.user?.avatar_url) { image.src = authState.user.avatar_url; image.hidden = false; }
    avatar.classList.toggle('is-signed-in', Boolean(authState.authenticated));
  }
  renderAccountMenu();
  return authState;
}
const loginHref = () => "/api/auth/login?return=" + encodeURIComponent(location.pathname + location.search);
async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  location.reload();
}
// The avatar opens a small account panel under it: who is signed in, the community level and the
// resident shortcuts (pages not built yet are listed as 即將開放), settings and logout.
function renderAccountMenu() {
  const menu = $("[data-account-menu]");
  if (!menu) return;
  const soon = (name, label) => `<span class="pop-item is-soon" aria-disabled="true">${icon(name)}${label}<small>即將開放</small></span>`;
  if (!authState.authenticated) {
    menu.innerHTML = `<div class="pop-head"><div><b>尚未登入</b><small>登入後可發文、留言與按讚</small></div></div>
      <a class="pop-primary" href="${loginHref()}"><img src="/image/discord.svg" alt="">以 Discord 登入</a>
      <div class="pop-list"><button type="button" class="pop-item" data-open-settings>${icon("sliders")}網站設定</button></div>`;
  } else {
    const user = authState.user || {};
    menu.innerHTML = `<div class="pop-head"><img class="pop-avatar" alt="" hidden><div><b data-account-name></b><small data-account-handle></small></div></div>
      <div class="pop-level"><span>社群等級</span><b class="num">Lv.0</b></div>
      <div class="pop-meter" role="img" aria-label="經驗 0 / 100"><span style="width:0%"></span></div>
      <small class="pop-note"><span class="num">0 / 100 EXP</span>・經驗累積即將開放</small>
      <div class="pop-list">
        ${soon("user", "個人資料")}${soon("bell", "通知中心")}${soon("file", "我的內容")}
        ${authState.is_official ? `<a class="pop-item" href="/admin">${icon("shield")}管理後台</a>` : ""}
        <button type="button" class="pop-item" data-open-settings>${icon("sliders")}網站設定</button>
        <button type="button" class="pop-item" data-logout>${icon("logout")}登出</button>
      </div>`;
    $("[data-account-name]", menu).textContent = authName(user);
    $("[data-account-handle]", menu).textContent = user.username ? "@" + user.username : "";
    const photo = $(".pop-avatar", menu);
    if (user.avatar_url) { photo.src = user.avatar_url; photo.hidden = false; }
  }
  $("[data-open-settings]", menu)?.addEventListener("click", () => { menu.closest("details")?.removeAttribute("open"); settings.showModal(); });
  $("[data-logout]", menu)?.addEventListener("click", logout);
}
const authReady = loadAuth();

// Signed out: Discord login. Signed in: the account panel under the avatar.
async function openAuth(event) {
  event?.preventDefault();
  await authReady;
  if (!authState.authenticated) { location.href = loginHref(); return; }
  window.teaShowTopbar?.();
  $("[data-avatar]")?.closest("details")?.setAttribute("open", "");
}
// Shared read-only auth state for front-end components.
window.TeaCafeAuth = { ready: authReady, open: openAuth, getState: () => authState };
authReady.then(() => {
  const stateOut = $("[data-settings-auth]");
  const authButton = $("[data-settings-discord]");
  if (stateOut) stateOut.textContent = authState.authenticated ? `已登入：${authName(authState.user)}` : "未登入";
  if (authButton) authButton.textContent = authState.authenticated ? "登出" : "登入";
});
window.addEventListener('teacafe-toast', (event) => toast(String(event.detail || '')));
$('[data-settings-discord]')?.addEventListener('click', async () => {
  await authReady;
  if (authState.authenticated) logout(); else location.href = loginHref();
});
$$('.auth-required').forEach((button) => button.addEventListener("click", async (event) => {
  event.preventDefault();
  await authReady;
  if (!authState.authenticated) { openAuth(event); return; }
  toast("目前尚未開放購買");
}));

// The topbar appears after the opening reveal. Pages without a scene (journey-nav.js handles those)
// tuck it away on the way down and bring it back on the way up, near the top edge, on keyboard
// focus, or from the thin line it leaves behind; it stays while a menu or panel is open.
const topbar = $(".topbar");
const topDetails = $$(".topbar details");
if (topbar) {
  const showTopbar = () => {
    if (document.querySelector('.site-intro') && !document.body.classList.contains('site-nav-reveal')) return;
    if (!topbar.classList.contains('topbar-hidden')) return;
    topbar.classList.remove('topbar-hidden');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced') return;
    topbar.classList.remove('nav-revealing');
    void topbar.offsetWidth;
    topbar.classList.add('nav-revealing');
  };
  topbar.addEventListener('animationend', event => {
    if (event.animationName === 'tea-nav-reveal') topbar.classList.remove('nav-revealing');
  });
  window.teaRevealTopbar = showTopbar;
  const revealed = () => document.body.classList.contains('site-nav-reveal');
  window.teaShowTopbar = () => { if (revealed()) topbar.classList.remove('topbar-hidden'); };
  addEventListener('DOMContentLoaded', () => {
    if (window.TeaJourneyNav) return;
    let lastY = scrollY;
    const engaged = () => topbar.matches(':hover, :focus-within, .nav-open') || topDetails.some((d) => d.open) || document.querySelector('dialog[open]');
    addEventListener('scroll', () => {
      if (!revealed()) return;
      const y = scrollY;
      if (Math.abs(y - lastY) < 6) return;
      const tuck = y > lastY && y > 120 && !engaged();
      topbar.classList.toggle('topbar-hidden', tuck);
      lastY = y;
    }, { passive: true });
    addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse' && event.clientY < 48) window.teaShowTopbar(); }, { passive: true });
    topbar.addEventListener('focusin', window.teaShowTopbar);
    $('[data-topbar-peek]')?.addEventListener('click', window.teaShowTopbar);
  });
}

// Categories and the topbar panels (volume, account): one open at a time. With a mouse on a wide
// screen a category opens on hover and closes when the pointer leaves; clicking it keeps it open
// until a click elsewhere, Esc, clicking it again, or pointing at another category. Touch and the
// phone drawer (<=960px) toggle on tap. The drawer: Esc and the scrim close it, focus stays inside,
// the page behind does not scroll, and picking a link closes it.
const siteNav = $("#site-nav");
const navToggle = $("[data-nav-toggle]");
const navScrim = $("[data-nav-scrim]");
const navGroups = $$(".nav-group");
const hoverMenus = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 961px)");
let navReturnFocus = null, pinnedGroup = null, hoverCloseTimer = 0;
const drawerOpen = () => Boolean(topbar?.classList.contains("nav-open"));
const closeTopDetails = (except) => topDetails.forEach((d) => { if (d !== except) d.removeAttribute("open"); });
function setDrawer(open) {
  if (!topbar || !navToggle || open === drawerOpen()) return;
  topbar.classList.toggle("nav-open", open);
  document.documentElement.classList.toggle("nav-drawer-open", open);
  navToggle.setAttribute("aria-expanded", String(open));
  navToggle.setAttribute("aria-label", open ? "關閉選單" : "開啟選單");
  if (navScrim) navScrim.hidden = !open;
  if (open) {
    navReturnFocus = document.activeElement;
    const start = navGroups.find((group) => group.hasAttribute("data-current")) || navGroups[0];
    closeTopDetails(start);
    start?.setAttribute("open", "");
    start?.querySelector("summary")?.focus();
  } else {
    closeTopDetails();
    if (siteNav?.contains(document.activeElement) || document.activeElement === document.body) navReturnFocus?.focus?.();
  }
}
// Returns true when something was closed (used by the Esc handler).
function closeNav() {
  if (drawerOpen()) { setDrawer(false); navToggle?.focus(); return true; }
  const open = topDetails.find((d) => d.open);
  if (!open) return false;
  pinnedGroup = null;
  open.removeAttribute("open");
  open.querySelector("summary")?.focus();
  return true;
}
navToggle?.addEventListener("click", () => setDrawer(!drawerOpen()));
navScrim?.addEventListener("click", () => setDrawer(false));
topDetails.forEach((d) => d.addEventListener("toggle", () => {
  if (d.open) closeTopDetails(d);
  if (!d.open && pinnedGroup === d) pinnedGroup = null;
}));
navGroups.forEach((group) => {
  const mouse = (event) => event.pointerType === "mouse" && hoverMenus.matches && !drawerOpen();
  group.addEventListener("pointerenter", (event) => {
    if (!mouse(event)) return;
    clearTimeout(hoverCloseTimer);
    if (pinnedGroup && pinnedGroup !== group) pinnedGroup = null;
    if (!group.open) group.setAttribute("open", "");
  });
  group.addEventListener("pointerleave", (event) => {
    if (!mouse(event) || pinnedGroup === group) return;
    clearTimeout(hoverCloseTimer);
    hoverCloseTimer = setTimeout(() => { if (pinnedGroup !== group) group.removeAttribute("open"); }, 200);
  });
  group.querySelector("summary")?.addEventListener("click", (event) => {
    if (!hoverMenus.matches || drawerOpen()) return;
    event.preventDefault();
    clearTimeout(hoverCloseTimer);
    if (pinnedGroup === group) { pinnedGroup = null; group.removeAttribute("open"); return; }
    pinnedGroup = group;
    group.setAttribute("open", "");
  });
});
siteNav?.addEventListener("click", (event) => {
  if (!event.target.closest("a[href]")) return;
  setDrawer(false);
  closeTopDetails();
});
document.addEventListener("click", (event) => {
  if (!drawerOpen() && !event.target.closest(".topbar details")) closeTopDetails();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Tab" || !drawerOpen()) return;
  const stops = [navToggle, ...$$("summary, a[href]:not([hidden])", siteNav).filter((el) => el.offsetParent !== null)];
  const at = stops.indexOf(document.activeElement);
  const next = at < 0 ? 0 : (at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length;
  event.preventDefault();
  stops[next].focus();
});
matchMedia("(min-width: 961px)").addEventListener("change", (event) => { if (event.matches) setDrawer(false); });

// D1 is the primary content source. Static JSON stays as a setup preview.
async function loadNews() {
  const list = $("[data-news-list]");
  if (!list) return;
  try {
    const api = await fetch('/api/news', { headers: { Accept: 'application/json' } });
    let data = api.ok ? await api.json() : null;
    if (!data?.configured) {
      const fallback = await fetch('/data/news.json', { cache: 'no-cache' });
      if (!fallback.ok) throw new Error('news');
      data = await fallback.json();
    }
    const all = Array.isArray(data.items) ? data.items : [];
    // Optional data-news-limit lets the home page show only the newest few; the news page sets none.
    const limit = Number(list.dataset.newsLimit) > 0 ? Number(list.dataset.newsLimit) : all.length;
    const items = all.slice(0, limit);
    if (!items.length) {
      const empty = document.createElement("article");
      empty.className = "notice-row";
      empty.innerHTML = "<time>公告</time><div><h3>目前還沒有公告</h3><p>有新消息時會更新在這裡，也會同步到 Discord。</p></div>";
      list.replaceChildren(empty);
      list.setAttribute("aria-busy", "false");
      return;
    }
    list.replaceChildren(...items.map((item) => {
      const article = document.createElement("article");
      article.className = "notice-row";
      const time = document.createElement("time");
      const date = new Date(item.published_at);
      time.dateTime = item.published_at || "";
      time.textContent = Number.isNaN(date.getTime()) ? "公告" : date.toLocaleDateString("zh-TW", { year: "numeric", month: "2-digit", day: "2-digit" });
      const copy = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = item.title || "公告";
      const body = document.createElement("p");
      body.textContent = item.body || "";
      copy.append(title, body);
      article.append(time, copy);
      if (item.discord_url) {
        const link = document.createElement("a");
        link.className = "mc-button compact-button";
        link.href = item.discord_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Discord 原文";
        article.append(link);
      }
      return article;
    }));
    list.setAttribute("aria-busy", "false");
  } catch {
    const article = document.createElement("article");
    article.className = "notice-row";
    article.innerHTML = "<time>公告</time><div><h3>暫時無法讀取公告</h3><p>請稍後重新整理。</p></div>";
    list.replaceChildren(article);
    list.setAttribute("aria-busy", "false");
  }
}
loadNews();

async function loadWikiUpdates() {
  const host = $('[data-wiki-updates]');
  if (!host) return;
  try {
    const response = await fetch('/api/wiki/entries', { headers: { Accept: 'application/json' } });
    if (!response.ok) return;
    const data = await response.json();
    if (!data.configured || !Array.isArray(data.entries) || !data.entries.length) return;
    host.replaceChildren();
    host.hidden = false;
    const title = document.createElement('h2'); title.textContent = '官方補充條目';
    host.append(title);
    for (const entry of data.entries) {
      const section = document.createElement('section'); section.className = 'wiki-live-entry';
      section.dataset.keywords = `${entry.title} ${entry.section} ${entry.summary} ${entry.body}`.toLowerCase();
      const heading = document.createElement('h3'); heading.textContent = entry.title;
      const summary = document.createElement('small'); summary.textContent = entry.summary || '';
      const body = document.createElement('p'); body.textContent = entry.body;
      section.append(heading, summary, body);
      if (entry.source_note) {
        const source = document.createElement('small'); source.textContent = `資料來源：${entry.source_note}`;
        section.append(source);
      }
      host.append(section);
    }
  } catch {}
}
loadWikiUpdates();

async function loadPassSummary() {
  const host = $('[data-pass-summary]');
  if (!host) return;
  try {
    const response = await fetch('/api/pass/summary');
    if (!response.ok) return;
    const data = await response.json();
    if (data.season) host.textContent = `${data.season.title} · 最高 ${data.season.max_level} 級 · 每級 ${data.season.xp_per_level} 經驗`;
  } catch {}
}
loadPassSummary();

const search = $("#wiki-search");
if (search) search.addEventListener("input", (event) => {
  const query = event.target.value.trim().toLowerCase();
  $$(".wiki-card").forEach((card) => {
    card.hidden = Boolean(query && !card.dataset.keywords.toLowerCase().includes(query) && !card.textContent.toLowerCase().includes(query));
  });
  $$(".wiki-live-entry,.site-custom-section").forEach((entry) => { entry.hidden = Boolean(query && !entry.dataset.keywords.includes(query)); });
});

if (page === "wiki.html") {
  const panel = $(".content-panel");
  let chapter = null;
  if (panel) {
    [...panel.childNodes].forEach((node) => {
      if (node.nodeType === 1 && node.matches("h2")) {
        chapter = document.createElement("section");
        chapter.className = "chapter-screen snap-screen";
        panel.append(chapter);
      }
      if (chapter) chapter.append(node);
    });
  }
  const chapterHeadings = $$('.content-panel .chapter-screen > h2[id]');
  const chapterLinks = $$('.wiki-page .sidebar-links a[href^="#"]');
  if (chapterHeadings.length && chapterLinks.length) {
    let activeId = '';
    const updateWikiIndex = () => {
      const readingLine = innerHeight * 0.34;
      let current = chapterHeadings[0];
      for (const heading of chapterHeadings) {
        if (heading.getBoundingClientRect().top <= readingLine) current = heading;
      }
      if (current.id === activeId) return;
      activeId = current.id;
      for (const link of chapterLinks) {
        const selected = link.getAttribute('href') === `#${activeId}`;
        link.classList.toggle('scroll-active', selected);
        if (selected) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    };
    addEventListener('scroll', updateWikiIndex, { passive: true });
    addEventListener('resize', updateWikiIndex, { passive: true });
    chapterLinks.forEach(link => link.addEventListener('click', () => setTimeout(updateWikiIndex, 350)));
    updateWikiIndex();
  }
}

// Keep the rule index pressed on the section closest to the reading position.
const ruleSections = $$('[data-rule-section]');
const ruleLinks = $$('[data-rule-link]');
if (ruleSections.length) {
  const updateRuleIndex = () => {
    const target = innerHeight * 0.32;
    let active = ruleSections[0];
    let distance = Infinity;
    ruleSections.forEach((section) => {
      const rect = section.getBoundingClientRect();
      const d = rect.top <= target && rect.bottom >= target ? 0 : Math.min(Math.abs(rect.top - target), Math.abs(rect.bottom - target));
      if (d < distance) { distance = d; active = section; }
    });
    ruleLinks.forEach((link) => {
      const selected = link.dataset.ruleLink === active.id;
      link.classList.toggle("scroll-active", selected);
      if (selected) link.setAttribute("aria-current", "location"); else link.removeAttribute("aria-current");
    });
  };
  addEventListener("scroll", updateRuleIndex, { passive: true });
  addEventListener("resize", updateRuleIndex, { passive: true });
  updateRuleIndex();
}

const motionScript = document.createElement('script');
motionScript.src = '/assets/js/motion.js?v=20261120';
document.body.append(motionScript);
