const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const pathPage = (location.pathname.split("/").pop() || "index.html").toLowerCase();
const page = pathPage.includes('.') ? pathPage : `${pathPage}.html`;

// Site map: categories of [label, href]. Only finished pages are listed; a category without pages is not
// shown (居民中心 joins with its first page). Four pages to a column, up to two columns (site.css). One entry per page: in-page sections are reached on the page itself.
const DISCORD_INVITE = "https://discord.gg/FHCSjfD9Fq";
const SUPPORT_EMAIL = "support@teacafe.xyz";
const SITE_NAV = [
  ["探索暖居", [["首頁", "/"], ["規則", "/rules"]]],
  ["遊戲百科", [["百科全書", "/wiki"], ["職業指南", "/careers"], ["月映茶行", "/market"]]],
  ["玩家社群", [["公告", "/news"], ["玩家論壇", "/forum"], ["玩家相冊", "/gallery"], ["感謝支持", "/supporters"]]],
];
const herePath = location.pathname.replace(/(\/index)?\.html$/, "").replace(/(.)\/$/, "$1") || "/";
// .ink-link + .ink-mark: the one selection effect, see the frame section of site.css.
const mark = (content) => `<span class="ink-mark">${content}</span>`;
const pageLink = ([label, href]) => `<a class="ink-link" href="${href}"${href === herePath ? ' aria-current="page"' : ""}>${mark(label)}</a>`;
const outLink = (label, className = "", name = "") => `<a class="ink-link ${className}" href="${DISCORD_INVITE}" target="_blank" rel="noopener noreferrer"${name && ` aria-label="${name}"`}>${mark(label)}</a>`;
const navGroup = ([name, items]) => {
  const current = items.some(([, href]) => href === herePath) ? " data-current" : "";
  return `<div class="nav-group" role="group" aria-label="${name}"><button class="nav-cat ink-link" type="button" aria-controls="site-nav" aria-expanded="false"${current}>${mark(name)}</button><b class="nav-title"${current}>${name}</b><div class="nav-menu">${items.map(pageLink).join("")}</div></div>`;
};
const tool = (name, panel, hook, art) => `<button class="tool ink-link" type="button" ${hook} aria-controls="${panel}" aria-expanded="false" aria-label="${name}">${mark(art)}</button>`;

// Line icons from /assets/icons.svg (see the .icon style in site.css).
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="/assets/icons.svg#i-${name}"/></svg>`;

const header = $("[data-header]");
if (header) {
  header.innerHTML = `<header class="topbar topbar-hidden">
    <a class="brand" href="/"><img class="brand-icon" src="/image/brand/teacafe-icon-192.png" alt=""><b>茶咖暖居</b></a>
    ${tool("選單", "site-nav", 'data-nav-toggle', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16"/><path d="M4 12h16"/><path d="M4 17.5h16"/></svg>').replace('class="tool', 'class="nav-toggle tool')}
    <nav class="site-nav" id="site-nav" aria-label="主要導覽">${SITE_NAV.map(navGroup).join("")}</nav>
    <div class="top-tools">
      ${outLink('<span class="icon-discord"></span>', "tool tool-discord", "Discord")}
      ${tool("音量", "volume-panel", "data-music-toggle", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3Z"/><path class="speaker-on" d="M16 8a6 6 0 0 1 0 8m2-11a10 10 0 0 1 0 14"/><path class="speaker-off" d="m16 9 5 6m0-6-5 6"/></svg>')}
      <div class="pop-panel" id="volume-panel" role="group" aria-label="音量">
        <div class="pop-row"><span>背景音樂</span><div class="pop-options" id="music-seg" role="group" aria-label="背景音樂"></div></div>
        <div class="pop-row"><span>音量 <span data-music-value></span>%</span><div data-volume-bars></div></div>
      </div>
      ${tool("設定", "settings-panel", "data-settings", icon("sliders"))}
      <div class="pop-panel" id="settings-panel" role="group" aria-label="設定">
        <div class="pop-row"><span>日夜</span><div class="pop-options" id="theme-seg" role="group" aria-label="日夜"></div></div>
        <div class="pop-row"><span>動態效果</span><div class="pop-options" id="motion-seg" role="group" aria-label="動態效果"></div></div>
        <div class="pop-row"><span>開場動畫</span><div class="pop-options" id="intro-seg" role="group" aria-label="開場動畫"></div></div>
        <div class="pop-row"><span>文字大小</span><div class="pop-options" id="text-size-seg" role="group" aria-label="文字大小"></div></div>
        <div class="pop-row"><span>文字樣式</span><div class="pop-options" id="font-style-seg" role="group" aria-label="文字樣式"></div></div>
      </div>
      ${tool("我的", "account-panel", "data-avatar", icon("user"))}
      <div class="pop-panel" id="account-panel" role="group" aria-label="我的" data-account-menu></div>
    </div>
  </header>
  <button class="topbar-peek" type="button" data-topbar-peek aria-label="顯示導覽列"></button>`;
}

const footer = $("[data-footer]");
if (footer) {
  // 服務條款, 隱私權政策 and Cookie 設定 go before Discord once /legal exists.
  footer.innerHTML = `<footer class="site-footer">
    <a class="brand" href="#top" data-to-top aria-label="回到頁面頂端"><img class="brand-icon" src="/image/brand/teacafe-icon-192.png" alt=""><b>茶咖暖居</b></a>
    <nav class="footer-links" aria-label="頁尾">${outLink("Discord")}<a class="ink-link" href="mailto:${SUPPORT_EMAIL}">${mark(SUPPORT_EMAIL)}</a></nav>
  </footer>`;
  // The footer seal returns to the top of this page (the home page glides, see home-journey.js).
  footer.querySelector("[data-to-top]")?.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
}

// Stylesheets are linked in each page head in cascade order: base.css, page CSS, site.css.
document.body.insertAdjacentHTML("beforeend", '<div class="toast" id="toast" role="status"></div>');

const toast = (message, hold = 1900) => {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => el.classList.remove("show"), hold);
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

/* ---- Menu sheet and the three small panels: one open at a time ----
   With a mouse the menu opens on a category and closes shortly after the pointer leaves the sheet; the panels
   open and close by click. Touch and keyboard toggle everything by its button. A press outside or Esc closes.
   While something is open html[data-frame-open] tells the page scripts (journey-nav.js, rules-screen.js,
   wiki-reader.js, scroll-scene.js) to leave wheel and keys alone. */
const root = document.documentElement;
const topbar = $(".topbar");
const siteNav = $("#site-nav");
const frameButtons = $$("[aria-controls]", topbar || document.createElement("i"));
const buttonOf = (box) => frameButtons.find((button) => button.getAttribute("aria-controls") === box.id && button.offsetParent);
let openBox = null, returnFocus = null, hovered = false, leaveTimer = 0;
function setFrame(box, from = null) {
  if (!topbar || box === openBox || (box && !document.body.classList.contains("site-nav-reveal"))) return;
  clearTimeout(leaveTimer);
  openBox = box;
  returnFocus = from;
  hovered = false;
  if (box) window.teaShowTopbar?.();
  topbar.classList.toggle("nav-open", box === siteNav);
  $$(".pop-panel", topbar).forEach((panel) => panel.classList.toggle("is-open", panel === box));
  frameButtons.forEach((button) => button.setAttribute("aria-expanded", String(button.getAttribute("aria-controls") === box?.id)));
  root.toggleAttribute("data-frame-open", Boolean(box));
  if (!box) { siteNav.scrollTop = 0; dispatchEvent(new Event("teacafe-frame-closed")); }
}
frameButtons.forEach((button) => button.addEventListener("click", (event) => {
  const box = document.getElementById(button.getAttribute("aria-controls"));
  if (hovered && box === siteNav && event.detail) return; // the mouse already opened it by pointing
  setFrame(openBox === box ? null : box, button);
}));
$$(".nav-group", siteNav || document.createElement("i")).forEach((group, i, groups) => {
  const activate = () => groups.forEach((other) => other.toggleAttribute("data-active", other === group));
  group.addEventListener("pointerenter", activate);
  group.addEventListener("focusin", activate);
  $(".nav-cat", group).addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse" || openBox === siteNav) return;
    setFrame(siteNav);
    hovered = openBox === siteNav;
  });
});
siteNav?.addEventListener("pointerenter", () => clearTimeout(leaveTimer));
siteNav?.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse" && hovered) leaveTimer = setTimeout(setFrame, 200, null); });
siteNav?.addEventListener("click", (event) => { if (event.target.closest("a")) setFrame(null); });
matchMedia("(min-width: 961px)").addEventListener("change", () => setFrame(null));
// Pressing or tabbing to anything outside the open box closes it (its own button toggles it instead).
const leave = (event) => {
  if (openBox && !openBox.contains(event.target) && !event.target.closest?.(`[aria-controls="${openBox.id}"]`)) setFrame(null);
};
document.addEventListener("pointerdown", leave, true);
document.addEventListener("focusin", leave);
// The page behind stays still. A box taller than the window scrolls by itself (overscroll-behavior: contain).
const scrollsInside = (target) => openBox.contains(target) && openBox.scrollHeight > openBox.clientHeight;
const holdPage = (event) => {
  if (openBox && event.cancelable && !event.ctrlKey && !(event.touches?.length > 1) && !scrollsInside(event.target)) event.preventDefault();
};
addEventListener("wheel", holdPage, { passive: false });
addEventListener("touchmove", holdPage, { passive: false });
document.addEventListener("keydown", (event) => {
  if (openBox && !event.defaultPrevented && !scrollsInside(event.target)
    && (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(event.key) || (event.key === " " && !event.target.closest("button")))) event.preventDefault();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (openBox) { // back to the button that opened it, or to where the visitor was
    const back = returnFocus;
    event.preventDefault();
    setFrame(null);
    if (back === document.body) document.activeElement.blur(); else back?.focus();
    return;
  }
  // A page's own dialog, open modal panel (e.g. the Wiki reader) or camera flight handles its own Esc.
  if (document.querySelector('dialog[open], [aria-modal="true"]:not(dialog):not([inert])') || root.hasAttribute("data-journey-flying")) return;
  event.preventDefault();
  openByScript($("#settings-panel"));
}, { capture: true });
function openByScript(box) {
  const from = document.activeElement;
  setFrame(box, from);
  if (openBox === box) buttonOf(box)?.focus({ preventScroll: true });
}

// Volume bars: a row of bars slides beneath a fixed centre and rises into a gentle peak there.
// The value itself is written beside them.
window.TeaVolumeBars = function (host, { min = 0, max = 100, value = 0, step = 5, onInput } = {}) {
  const BAR_GAP = 7;                       // px between bar centres (3px bar + 4px gap in site.css)
  const BAR_WIDTH = 3;
  const BAR_COUNT = max - min + 1;         // one bar per value, so the centre always settles on a bar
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
  host.append(track);

  let current = clampValue(Number(value) || 0);
  let raf = 0, tweenRaf = 0;

  function paint() {
    raf = 0;
    const centre = host.clientWidth / 2;
    // Bars are positioned by their left edge; shift by half a bar so the bar meets the centre.
    const offset = centre - BAR_WIDTH / 2 - ((current - min) / (max - min)) * SPAN;
    const swell = host.clientWidth * .2;
    track.style.transform = `translateX(${offset.toFixed(2)}px)`;
    for (let i = 0; i < BAR_COUNT; i++) {
      const dx = offset + BAR_WIDTH / 2 + i * BAR_GAP - centre;
      const peak = Math.exp(-(dx * dx) / (2 * swell * swell));
      bars[i].style.height = (8 + 26 * peak).toFixed(1) + "px";
      bars[i].style.opacity = (0.45 + 0.55 * peak).toFixed(2);
    }
    host.setAttribute("aria-valuenow", String(Math.round(current)));
    host.setAttribute("aria-valuetext", Math.round(current) + "%");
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

  let dragId = null, startX = 0, startVal = 0, moved = false;
  host.addEventListener("pointerdown", (event) => {
    dragId = event.pointerId;
    try { host.setPointerCapture(dragId); } catch {}
    startX = event.clientX;
    startVal = current;
    moved = false;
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
    setValue(next, { animate: true });
  });
  if (typeof ResizeObserver === "function") new ResizeObserver(queuePaint).observe(host);
  paint();
  return { set: (v) => setValue(v, { notify: false }), get: () => Math.round(current) };
};

// A row of plain-text choices; the chosen one carries the ink stroke (aria-pressed).
function buildSegment(host, options, value, choose) {
  if (!host) return;
  host.replaceChildren(...options.map(([key, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ink-link";
    button.innerHTML = mark(label);
    button.setAttribute("aria-pressed", String(key === value));
    button.addEventListener("click", () => {
      for (const other of host.children) other.setAttribute("aria-pressed", String(other === button));
      choose(key);
    });
    return button;
  }));
}
const onOff = [["on", "開"], ["off", "關"]];

const musicValue = $("[data-music-value]");
function renderMusic() {
  $("[data-music-toggle]")?.classList.toggle("is-muted", !musicOn || musicVol === 0);
  if (musicValue) musicValue.textContent = String(musicVol);
}
renderMusic();
buildSegment($("#music-seg"), onOff, musicOn ? "on" : "off", (value) => {
  musicOn = value === "on";
  localStorage.setItem("teacafe-music-on", String(musicOn));
  renderMusic();
  if (musicOn) { audioUnlocked = true; startMusic(); } else stopMusic();
});
const volumeHost = $("[data-volume-bars]");
if (volumeHost) window.TeaVolumeBars(volumeHost, {
  value: musicVol,
  onInput: (value) => {
    musicVol = value;
    localStorage.setItem("teacafe-music-vol", String(value));
    musicAudio.volume = value / 100;
    renderMusic();
  }
});

// Every setting applies at once and is remembered. intro-gate.js applies day/night and motion before the first paint.
const savedScale = localStorage.getItem("teacafe-text-size");
const textScale = ["normal", "125", "150", "200"].includes(savedScale) ? savedScale : savedScale === "large" ? "125" : "normal";
const fontStyle = localStorage.getItem("teacafe-font-style") === "pixel" ? "pixel" : "normal";
root.dataset.textSize = textScale;
root.dataset.fontStyle = fontStyle;
buildSegment($("#text-size-seg"), [["normal", "標準"], ["125", "125%"], ["150", "150%"], ["200", "200%"]], textScale, (value) => {
  root.dataset.textSize = value;
  localStorage.setItem("teacafe-text-size", value);
});
buildSegment($("#font-style-seg"), [["normal", "一般"], ["pixel", "像素"]], fontStyle, (value) => {
  root.dataset.fontStyle = value;
  localStorage.setItem("teacafe-font-style", value);
});
buildSegment($("#motion-seg"), onOff, root.dataset.motion === "reduced" ? "off" : "on", (value) => {
  if (value === "off") root.dataset.motion = "reduced"; else delete root.dataset.motion;
  localStorage.setItem("teacafe-motion", value === "off" ? "reduced" : "full");
});
buildSegment($("#intro-seg"), onOff, localStorage.getItem("teacafe-intro-enabled") === "false" ? "off" : "on", (value) => {
  localStorage.setItem("teacafe-intro-enabled", String(value === "on"));
});
// Later changes of day and night fade (base.css); the theme the page opens with must be styled first.
void getComputedStyle(document.body).color;
root.dataset.themeFade = "";
// The home film (home-journey.js) and page scenes (scroll-scene.js) read the same key and listen for the event.
const savedTheme = localStorage.getItem("teacafe-theme");
buildSegment($("#theme-seg"), [["auto", "自動"], ["day", "白天"], ["night", "黑夜"]], ["day", "night"].includes(savedTheme) ? savedTheme : "auto", (value) => {
  localStorage.setItem("teacafe-theme", value);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Taipei", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  document.body.classList.toggle("theme-night", value === "night" || (value === "auto" && (hour >= 18 || hour < 6)));
  dispatchEvent(new Event("teacafe-theme"));
});

// One server address for every place that shows or copies it; the status API may replace it.
let serverAddress = "teacafe.xyz";
function setServerAddress(address) {
  serverAddress = address;
  $$("[data-server-address]").forEach((place) => { place.textContent = address; });
  $$('[data-copy="SERVER_IP"][aria-label]').forEach((button) => button.setAttribute("aria-label", "複製伺服器位址 " + address));
}
// Only buttons copy: on the Wiki, [data-copy] marks text the copy editor may change.
$$('button[data-copy]').forEach((button) => button.addEventListener("click", async () => {
  const value = button.dataset.copy === "SERVER_IP" ? serverAddress : button.dataset.copy;
  try {
    await navigator.clipboard.writeText(value);
    toast("已拓下 " + value + "・可直接貼上");
    button.dispatchEvent(new Event("teacafe-copied"));
  } catch {
    toast("複製失敗，請手動複製", 10000);
    const text = document.createElement("b");
    text.textContent = value;
    $("#toast").append(text);
    getSelection().selectAllChildren(text); // already selected: Ctrl+C or a long press copies it
  }
}));

// Live status, refreshed every minute. The player scroll (卷一) unrolls with a head per player.
function renderPlayerScroll(state, players = [], online = 0) {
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
  if (empty) empty.textContent = { online: online ? "玩家名單暫無法取得" : "山中暫無旅人，等你來", offline: "山門暫閉，稍後再來", unknown: "暫時看不見山中的動靜" }[state] || "";
  window.dispatchEvent(new CustomEvent("teacafe-players", { detail: { state, count: players.length } }));
}
async function loadServerStatus() {
  const status = $("[data-server-status]");
  if (!status) return;
  status.classList.remove("status-loading", "status-offline", "status-online");
  try {
    const response = await fetch("/api/server/status", { headers: { Accept: "application/json" }, cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (data.address) setServerAddress(data.address);
    if (!response.ok && data.online !== false) throw new Error("status");
    if (data.online) {
      status.textContent = "● 線上";
      status.classList.add("status-online");
      $("[data-server-players]").textContent = `${data.players.online} / ${data.players.max}`;
      $("[data-server-version]").textContent = data.version || "26.3";
      renderPlayerScroll("online", Array.isArray(data.players?.list) ? data.players.list : [], data.players.online);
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
    $("[data-server-players]").textContent = "-- / --";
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
  renderAccountMenu();
  return authState;
}
const loginHref = () => "/api/auth/login?return=" + encodeURIComponent(location.pathname + location.search);
async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  location.reload();
}
// 我的: Discord login, or who is signed in, the admin link (officials only; the server checks every request) and logout.
function renderAccountMenu() {
  const menu = $("[data-account-menu]");
  if (!menu) return;
  if (!authState.authenticated) {
    menu.innerHTML = `<div class="pop-row"><span>尚未登入</span><a class="pop-login" href="${loginHref()}">以 Discord 登入</a></div>`;
    return;
  }
  const user = authState.user || {};
  menu.innerHTML = `<div class="pop-row pop-user"><img alt="" hidden><b></b></div>
    ${authState.is_official ? `<a class="ink-link" href="/admin">${mark("管理後台")}</a>` : ""}
    <button type="button" class="ink-link">${mark("登出")}</button>`;
  $("b", menu).textContent = authName(user);
  const photo = $("img", menu);
  if (user.avatar_url) { photo.src = user.avatar_url; photo.hidden = false; }
  $("button", menu).addEventListener("click", logout);
}
const authReady = loadAuth();

// Signed out: Discord login. Signed in: the 我的 panel.
async function openAuth(event) {
  event?.preventDefault();
  await authReady;
  if (!authState.authenticated) { location.href = loginHref(); return; }
  openByScript($("[data-account-menu]"));
}
// Shared read-only auth state for front-end components.
window.TeaCafeAuth = { ready: authReady, open: openAuth, getState: () => authState };
window.addEventListener('teacafe-toast', (event) => toast(String(event.detail || '')));
$$('.auth-required').forEach((button) => button.addEventListener("click", async (event) => {
  event.preventDefault();
  await authReady;
  if (!authState.authenticated) { openAuth(event); return; }
  toast("目前尚未開放購買");
}));

// The topbar appears after the opening reveal. Pages without a scene (journey-nav.js handles those)
// tuck it away on the way down and bring it back on the way up, near the top edge, on keyboard
// focus, or from the thin line it leaves behind; it stays while a menu or panel is open.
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
    const engaged = () => topbar.matches(':hover, :focus-within') || document.querySelector('dialog[open], [data-frame-open]');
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

// A failed request offers a retry; an empty answer (also before D1 is connected) means no news yet.
async function loadNews() {
  const list = $("[data-news-list]");
  if (!list) return;
  list.setAttribute("aria-busy", "true");
  try {
    const api = await fetch('/api/news', { headers: { Accept: 'application/json' } });
    if (!api.ok) throw new Error('news');
    const data = await api.json();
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
    article.innerHTML = "<time>公告</time><div><h3>暫時無法讀取公告</h3></div><button class='mc-button compact-button' type='button'>重試</button>";
    $("button", article).addEventListener("click", (event) => { event.currentTarget.disabled = true; loadNews(); });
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
