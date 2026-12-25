/* Candle chart on the tea shop wall. market.js hands it candles; it owns the window onto them.
 * Drag sideways to move through time. Zoom: drag up or down with a mouse, pinch, the two buttons, or + and -.
 * One finger up or down still scrolls the page. */
window.TeaChart = (() => {
  'use strict';
  const MIN = 12; // fewest candles in view
  // A view is { count, back }: how many candles show, and how many newer ones lie to the right. Fractions
  // are kept so slow drags add up.
  const clampView = (view, total) => {
    const count = Math.max(Math.min(MIN, total), Math.min(total, view.count));
    return { count, back: Math.max(0, Math.min(total - count, view.back)) };
  };
  // `at` is the place that stays put while zooming, 0 at the left edge and 1 at the right.
  const zoomView = (view, total, factor, at) => {
    const next = clampView({ count: view.count * factor, back: view.back }, total);
    return clampView({ count: next.count, back: view.back + (view.count - next.count) * (1 - at) }, total);
  };
  if (typeof document === 'undefined') return { clampView, zoomView };

  const canvas = document.getElementById('chart'), wrap = canvas.parentElement, tip = document.getElementById('chartTip'), latest = document.getElementById('chartLatest');
  const zoomButtons = [...document.querySelectorAll('[data-zoom]')];
  const number = (n) => new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 }).format(Number(n) || 0);
  const stamp = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const clock = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false });
  let candles = [], name = '', view = null, hover = -1, box = null;

  const start = () => candles.length - view.back - view.count;
  const x = (i) => box.left + (i - start() + .5) * box.step;

  function draw() {
    const rect = canvas.getBoundingClientRect(), W = rect.width, H = rect.height, dpr = devicePixelRatio || 1;
    wrap.classList.toggle('has-candles', candles.length > 0);
    if (!W || !candles.length) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const style = getComputedStyle(canvas), color = (token) => style.getPropertyValue(token).trim();
    const ink = color('--tc-ink'), muted = color('--tc-muted'), line = color('--tc-line'), up = color('--tc-green'), down = color('--tc-accent');
    const size = 12 * (parseFloat(style.getPropertyValue('--text-scale')) || 1), g = canvas.getContext('2d');
    g.scale(dpr, dpr); g.font = `${size}px ${color('--tc-mono')}`; g.textBaseline = 'middle';

    // First view: as many of the newest candles as stay readable.
    const gutter = g.measureText('0000.00').width + 10;
    view = clampView(view || { count: (W - gutter) / 7, back: 0 }, candles.length);
    box = { left: 0, width: W - gutter, step: (W - gutter) / view.count };
    const first = Math.max(0, Math.floor(start())), last = Math.min(candles.length, Math.ceil(candles.length - view.back)), seen = candles.slice(first, last);
    const top = size * 1.5, floor = H - size * 2, volumeTop = top + (floor - top) * .8, bottom = volumeTop - size;
    let low = Math.min(...seen.map((c) => c.low)), high = Math.max(...seen.map((c) => c.high));
    const room = (high - low) * .06 || 1; low -= room; high += room;
    const y = (price) => bottom - (price - low) / (high - low) * (bottom - top);

    g.fillStyle = muted; g.strokeStyle = line; g.lineWidth = 1;
    const rows = Math.max(2, Math.min(5, Math.floor((bottom - top) / (size * 2.6)) + 1));
    for (let i = 0; i < rows; i++) {
      const at = Math.round(top + (bottom - top) * i / (rows - 1)) + .5;
      g.beginPath(); g.moveTo(0, at); g.lineTo(box.width, at); g.stroke();
      g.fillText((high - (high - low) * i / (rows - 1)).toFixed(2), box.width + 8, at);
    }
    g.save(); g.beginPath(); g.rect(0, 0, box.width, H); g.clip();
    const most = Math.max(...seen.map((c) => c.volume)), body = Math.max(1, Math.min(18, box.step * .7));
    for (let i = first; i < last; i++) {
      const c = candles[i], at = x(i), a = y(c.open), b = y(c.close);
      g.fillStyle = g.strokeStyle = c.close > c.open ? up : c.close < c.open ? down : muted;
      g.beginPath(); g.moveTo(at, y(c.high)); g.lineTo(at, y(c.low)); g.stroke();
      g.fillRect(at - body / 2, Math.min(a, b), body, Math.max(1.5, Math.abs(a - b)));
      if (c.volume) { const h = c.volume / most * (floor - volumeTop); g.globalAlpha = .35; g.fillRect(at - body / 2, floor - h, body, h); g.globalAlpha = 1; }
    }
    g.strokeStyle = ink; g.lineWidth = 1.25; g.lineJoin = 'round'; g.beginPath();
    for (let i = Math.max(0, first - 1); i < Math.min(candles.length, last + 1); i++) {
      const five = candles.slice(Math.max(0, i - 4), i + 1);
      g.lineTo(x(i), y(five.reduce((sum, c) => sum + c.close, 0) / five.length));
    }
    g.stroke();
    if (hover >= first && hover < last) { g.strokeStyle = muted; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x(hover), top); g.lineTo(x(hover), floor); g.stroke(); g.setLineDash([]); }
    g.restore();

    g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Math.round(floor) + .5); g.lineTo(box.width, Math.round(floor) + .5); g.stroke();
    g.fillStyle = muted;
    const labels = Math.max(2, Math.min(5, Math.floor(box.width / (size * 9))));
    for (let k = 0; k < labels; k++) {
      const i = Math.max(first, Math.min(last - 1, Math.round(start() + (view.count - 1) * k / (labels - 1))));
      g.textAlign = k === 0 ? 'left' : k === labels - 1 ? 'right' : 'center';
      g.fillText((k ? clock : stamp).format(candles[i].time), k === 0 ? 0 : k === labels - 1 ? box.width : x(i), H - size * .8);
    }
    g.textAlign = 'left'; g.fillStyle = ink; g.fillText(`MA5 · ${name}`, 0, size * .1 + size / 2);
    if (!most) { g.fillStyle = muted; g.fillText('這段時間沒有成交量', 0, volumeTop + size); }

    latest.hidden = view.back < 1;
    for (const button of zoomButtons) button.disabled = button.dataset.zoom === 'in' ? view.count <= Math.min(MIN, candles.length) : view.count >= candles.length;
  }

  function point(event) { // the candle under the pointer, and its card
    const rect = canvas.getBoundingClientRect(), px = event.clientX - rect.left, i = Math.floor(start() + px / box.step), c = candles[i];
    if (!c || px > box.width) return leave();
    hover = i; draw();
    tip.replaceChildren(...[`${name} · ${stamp.format(c.time)}`, `開 ${number(c.open)}　高 ${number(c.high)}`, `低 ${number(c.low)}　收 ${number(c.close)}`, `成交量 ${number(c.volume)} 股`].map((text) => { const row = document.createElement('div'); row.textContent = text; return row; }));
    tip.style.display = 'block';
    // Beside the pointer, on whichever side has room, so it never covers the candle it describes.
    const w = tip.offsetWidth, h = tip.offsetHeight, right = px + 16 + w <= rect.width;
    tip.style.left = `${right ? px + 16 : Math.max(0, px - 16 - w)}px`;
    tip.style.top = `${Math.max(0, Math.min(rect.height - h, event.clientY - rect.top - h / 2))}px`;
  }
  function leave() { tip.style.display = 'none'; if (hover >= 0) { hover = -1; draw(); } }
  const zoom = (factor, at = 1) => { if (!candles.length) return; leave(); view = zoomView(view, candles.length, factor, at); draw(); };
  const move = (by) => { if (!candles.length) return; leave(); view = clampView({ count: view.count, back: view.back + by }, candles.length); draw(); };

  const pointers = new Map();
  let moved = false, axis = '';
  const place = (px) => Math.max(0, Math.min(1, (px - canvas.getBoundingClientRect().left) / box.width));
  canvas.addEventListener('pointerdown', (event) => {
    if (!candles.length || (event.pointerType === 'mouse' && event.button)) return;
    canvas.setPointerCapture(event.pointerId); pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, x0: event.clientX, y0: event.clientY });
    if (pointers.size === 1) { moved = false; axis = ''; } else moved = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!candles.length) return;
    const p = pointers.get(event.pointerId);
    if (!p) { if (event.pointerType === 'mouse') point(event); return; }
    const dx = event.clientX - p.x, dy = event.clientY - p.y, ends = [...pointers.values()];
    if (ends.length > 1) {
      const gap = () => Math.max(20, Math.hypot(ends[0].x - ends[1].x, ends[0].y - ends[1].y)), before = gap();
      p.x = event.clientX; p.y = event.clientY;
      return zoom(before / gap(), place((ends[0].x + ends[1].x) / 2));
    }
    if (!moved) { // which way a drag goes is settled once, after a few pixels
      const ax = Math.abs(event.clientX - p.x0), ay = Math.abs(event.clientY - p.y0);
      if (Math.max(ax, ay) < 5) return;
      moved = true; axis = ay > ax && event.pointerType === 'mouse' ? 'zoom' : 'move';
    }
    p.x = event.clientX; p.y = event.clientY;
    if (axis === 'zoom') zoom(Math.exp(dy / 160), place(p.x0)); else move(dx / box.step);
  });
  canvas.addEventListener('pointerup', (event) => { if (pointers.delete(event.pointerId) && !moved) point(event); });
  canvas.addEventListener('pointercancel', (event) => pointers.delete(event.pointerId));
  canvas.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') leave(); });
  canvas.addEventListener('wheel', (event) => { // plain wheel scrolls the page; a trackpad pinch arrives as ctrl + wheel
    if (!candles.length) return;
    if (event.ctrlKey) { event.preventDefault(); zoom(Math.exp(event.deltaY / 100), place(event.clientX)); }
    else if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) { event.preventDefault(); move(-event.deltaX / box.step); }
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    const act = { ArrowLeft: () => move(view.count / 8), ArrowRight: () => move(-view.count / 8), '+': () => zoom(.75), '=': () => zoom(.75), '-': () => zoom(1 / .75), End: () => move(-Infinity) }[event.key];
    if (act && candles.length && !event.ctrlKey && !event.metaKey) { event.preventDefault(); act(); }
  });
  for (const button of zoomButtons) button.addEventListener('click', () => zoom(button.dataset.zoom === 'in' ? .7 : 1 / .7, view?.back < 1 ? 1 : .5));
  latest.addEventListener('click', () => { move(-Infinity); canvas.focus({ preventScroll: true }); });
  new ResizeObserver(draw).observe(wrap);
  addEventListener('teacafe-theme', () => setTimeout(draw, 850)); // once the colours have faded

  return {
    set(list, label) {
      if (label !== name) { view = null; leave(); }
      name = label;
      candles = list.map((c) => ({ time: Number(c.time || c.bucket), open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close), volume: Number(c.volume) || 0 }));
      draw();
    },
  };
})();
