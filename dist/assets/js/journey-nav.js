/* TeaCafe journey navigation, shared by the home film and the scroll-scene pages.
 *
 *   TeaJourneyNav({ stops, page?, free?, paused?, pinTopbar? }) -> { glide, go, peekTopbar, updateTopbar, gliding }
 *
 * One scroll gesture = the next stop. A wheel notch, a swipe or Arrow/Page/Space glides to the
 * next stop (stops() -> ascending scroll Y). The glide is a timed scroll, so whatever the page
 * drives from scroll position (the home film, a scene's frames, its copy) plays the move between
 * stops in sync. A gesture during a glide extends it toward the following stop, so a continuous
 * scroll flows through without halting. Decaying wheel deltas (trackpad inertia) are ignored, so
 * one flick never skips several stops. page(dir) may return an intermediate target first (a
 * section taller than the screen is paged through). free(dir) marks text to read: inside a section taller than
 * the screen it returns the scroll Y where that section ends (else null), and up to there the wheel,
 * a finger and the keys scroll as on any page; the edge holds until a new gesture. While paused() is true nothing is
 * intercepted (an open reader scrolls natively). Text fields, dialogs and the scrollbar always
 * work normally. Reduced motion: glides become instant jumps.
 *
 * Topbar: shown for a moment when the page opens, then it tucks into a thin ink line at the top
 * edge, on the first screen too (the same rule as app.js on pages without this file). It peeks again
 * on the way back up, when the pointer comes near the top, when the line is clicked or tapped (touch
 * has no hover), or when keyboard focus enters it, and stays while the pointer is on it, it holds
 * keyboard focus, a menu is open or pinTopbar() is true.
 */
(() => {
  'use strict';
  const root = document.documentElement;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => motionQuery.matches || root.dataset.motion === 'reduced';
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const maxY = () => root.scrollHeight - innerHeight;

  window.TeaJourneyNav = function TeaJourneyNav(opts) {
    const paused = opts.paused || (() => false);

    function nextTarget(dir) {
      const paged = opts.page ? opts.page(dir) : null;
      if (paged != null) return paged;
      const list = opts.stops().map((y) => clamp(Math.round(y), 0, maxY())), y = scrollY;
      return dir > 0 ? (list.find((s) => s > y + 8) ?? y) : ([...list].reverse().find((s) => s < y - 8) ?? y);
    }

    let gliding = false, freeRun = false, glideTo = 0, glideRaf = 0, lastIntent = 0, onDone = null;
    // Within a section (text to text) stays brisk; a longer move lets the camera be watched.
    const durationFor = (dist) => (dist <= innerHeight * 1.35
      ? clamp(650 + dist * 0.42, 800, 1500)
      : clamp(2200 + dist * 0.62, 3800, 7200));
    function finish() { gliding = freeRun = false; const f = onDone; onDone = null; f?.(); }
    function glide(to, { chained = false, duration, ease, done } = {}) {
      to = clamp(Math.round(to), 0, maxY());
      const from = scrollY, dist = to - from;
      cancelAnimationFrame(glideRaf);
      freeRun = false;
      onDone = done || null;
      if (Math.abs(dist) < 2 || reduced()) { if (Math.abs(dist) >= 2) scrollTo({ top: to, behavior: 'instant' }); finish(); return; }
      gliding = true;
      glideTo = to;
      const span = duration || durationFor(Math.abs(dist));
      const curve = ease || (chained ? easeOut : easeInOut); // a chained glide is already moving: no slow start
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / span);
        scrollTo({ top: from + dist * curve(k), behavior: 'instant' });
        if (k < 1) glideRaf = requestAnimationFrame(step);
        else finish();
      };
      glideRaf = requestAnimationFrame(step);
    }
    function stop() { cancelAnimationFrame(glideRaf); gliding = freeRun = false; onDone = null; }
    function go(dir) {
      if (dir < 0) peekTopbar();
      if (gliding && Math.sign(glideTo - scrollY) === dir) {
        const y = scrollY;                                   // extend: plan from where this glide was heading
        scrollTo({ top: glideTo, behavior: 'instant' });
        const next = freeTo(dir) == null ? nextTarget(dir) : glideTo;   // arriving at text to read: stop there
        scrollTo({ top: y, behavior: 'instant' });
        if (next !== glideTo) glide(next, { chained: true });
        return;
      }
      glide(nextTarget(dir), { chained: gliding });
    }
    const blocked = (target) => paused() || document.querySelector('dialog[open], [data-frame-open]')
      || (target instanceof Element && target.closest('input, textarea, select, [contenteditable], dialog'));
    const intent = (dir) => {
      const now = performance.now();
      if (now - lastIntent < 300) return;                    // one step per beat, however fast the wheel spins
      lastIntent = now;
      go(dir);
    };

    /* Free scrolling inside a tall section. A step eases a little (a wheel notch is a jump otherwise);
     * steps add up from where the last one was heading. */
    const freeTo = (dir) => (opts.free ? opts.free(dir) : null);
    let edgeAt = -1e9;
    function freeBy(delta, ms) {
      const dir = Math.sign(delta), limit = freeTo(dir);
      if (gliding && !freeRun) return true;                  // still arriving
      if (limit == null) return freeRun;                     // the last step is on its way to the edge
      const from = freeRun && Math.sign(glideTo - scrollY) === dir ? glideTo : scrollY;
      const to = (limit - from - delta) * dir < 40 ? limit : from + delta;   // never leaves a sliver for the next step
      if (dir < 0) peekTopbar();
      if (to === limit) edgeAt = performance.now();
      glide(to, { duration: ms, ease: easeOut });
      freeRun = gliding;
      return true;
    }
    // The push that reached the edge ends there: turning the page takes a new one (or keeping at it).
    const atEdge = (now, quiet) => quiet < 200 && now - edgeAt < 700;

    // Wheel: a fresh push (a pause, or deltas holding or growing) is intent; decaying deltas are inertia.
    let wheelSum = 0, wheelAt = 0, lastDelta = 0;
    addEventListener('wheel', (event) => {
      if (event.ctrlKey || blocked(event.target)) return;
      event.preventDefault();
      const now = performance.now();
      const delta = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY;
      const fresh = now - wheelAt > 160 || Math.abs(delta) >= Math.abs(lastDelta) || Math.sign(delta) !== Math.sign(lastDelta);
      const quiet = now - wheelAt;
      wheelAt = now;
      lastDelta = delta;
      const free = gliding ? freeRun : freeTo(Math.sign(delta)) != null;
      if (delta && free) { wheelSum = 0; freeBy(delta, 180); return; }
      if (!fresh || atEdge(now, quiet)) return;
      wheelSum = Math.sign(wheelSum) === Math.sign(delta) ? wheelSum + delta : delta;
      if (Math.abs(wheelSum) >= 24) { wheelSum = 0; intent(Math.sign(delta)); }
    }, { passive: false });

    let touchY = null, drag = null;      // drag: a finger moving the text of a tall section
    addEventListener('touchstart', (event) => {
      touchY = event.touches.length === 1 && !blocked(event.target) ? event.touches[0].clientY : null;
      drag = null;
      if (touchY !== null && freeRun) stop();     // a finger down catches the text
    }, { passive: true });
    addEventListener('touchmove', (event) => {
      if (touchY === null) return;
      if (event.cancelable) event.preventDefault();
      const y = event.touches[0].clientY, now = performance.now(), dy = (drag ? drag.y : touchY) - y;
      if (!dy || gliding || (!drag && Math.abs(dy) < 6)) return;
      const limit = freeTo(Math.sign(dy));
      if (!drag && limit == null) return;                    // already at the edge: this swipe turns the page
      const ms = drag ? Math.max(1, now - drag.at) : 16;
      drag = { y, at: now, v: (drag ? drag.v * 0.6 : 0) + (dy / ms) * (drag ? 0.4 : 1) };
      if (limit != null) scrollTo({ top: dy > 0 ? Math.min(scrollY + dy, limit) : Math.max(scrollY + dy, limit), behavior: 'instant' });
    }, { passive: false });
    addEventListener('touchend', (event) => {
      if (touchY === null) return;
      const dy = touchY - event.changedTouches[0].clientY;
      touchY = null;
      if (!drag) { if (Math.abs(dy) > 36) intent(Math.sign(dy)); return; }
      if (performance.now() - drag.at < 80 && Math.abs(drag.v) > 0.15) freeBy(drag.v * 320, 900);   // let go moving: it coasts
    }, { passive: true });
    addEventListener('touchcancel', () => { touchY = null; });

    addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || blocked(event.target)) return;
      const down = ['ArrowDown', 'PageDown'].includes(event.key) || (event.key === ' ' && !event.shiftKey);
      const up = ['ArrowUp', 'PageUp'].includes(event.key) || (event.key === ' ' && event.shiftKey);
      if (!down && !up && event.key !== 'Home' && event.key !== 'End') return;
      if (event.target instanceof Element && event.target.closest('button, a, summary') && event.key === ' ') return;
      event.preventDefault();
      if (event.key === 'Home') { peekTopbar(); glide(0); }
      else if (event.key === 'End') glide(maxY());
      else {
        const dir = down ? 1 : -1;
        const step = event.key.startsWith('Arrow') ? 90 : innerHeight * 0.8;
        if (gliding ? freeRun : freeTo(dir) != null) freeBy(dir * step, 220);
        else if (!event.repeat || performance.now() - edgeAt > 700) intent(dir);
      }
    });

    /* ---- Topbar ---- */
    const topbar = document.querySelector('.topbar');
    let peekUntil = 0, topbarTimer = 0, pointerOver = false, lastY = scrollY;
    function peekTopbar() { peekUntil = performance.now() + 2600; updateTopbar(); }
    function updateTopbar() {
      if (!topbar || document.body.classList.contains('site-intro-pending')) return;
      // The menu, a topbar panel, a dialog or a page panel (pinTopbar) keep it in place.
      const engaged = pointerOver || topbar.matches(':has(:focus-visible)')   // not :hover or :focus-within: a tap or click leaves both behind
        || document.querySelector('dialog[open], [data-frame-open]') || (opts.pinTopbar && opts.pinTopbar());
      const show = engaged || performance.now() < peekUntil;
      topbar.classList.toggle('topbar-hidden', !show);
      clearTimeout(topbarTimer);
      if (show) topbarTimer = setTimeout(updateTopbar, Math.max(400, peekUntil - performance.now() + 50));
    }
    addEventListener('scroll', () => {
      const up = scrollY < lastY;
      lastY = scrollY;
      if (!up) peekUntil = 0;
      if (up && scrollY < innerHeight * 0.55) peekTopbar(); else updateTopbar();   // back at the first screen, also by native scrolling
    }, { passive: true });
    addEventListener('teacafe-intro-finished', peekTopbar);
    topbar?.addEventListener('focusout', () => setTimeout(updateTopbar, 600));
    topbar?.addEventListener('focusin', updateTopbar);
    addEventListener('teacafe-frame-closed', () => setTimeout(updateTopbar, 600));     // the menu or a panel closed
    document.addEventListener('close', () => setTimeout(updateTopbar, 600), true);     // a dialog closed
    // The pointer nearing the top edge, or a click/tap on the ink line, brings a hidden bar back.
    root.addEventListener('mouseleave', () => { pointerOver = false; });
    addEventListener('pointermove', (event) => {
      pointerOver = event.pointerType === 'mouse' && !!topbar && event.clientY < (topbar.classList.contains('topbar-hidden') ? 48 : topbar.offsetHeight);
      if (event.pointerType === 'mouse' && event.clientY < 48 && topbar?.classList.contains('topbar-hidden')) peekTopbar();
    }, { passive: true });
    document.querySelector('[data-topbar-peek]')?.addEventListener('click', peekTopbar);

    return { glide, go, stop, peekTopbar, updateTopbar, gliding: () => gliding };
  };
})();
