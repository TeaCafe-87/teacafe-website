/* TeaCafe scroll journey: a fixed background film whose playback position follows scroll.
 * Scrolling down advances the camera, scrolling up reverses it, stopping holds the frame.
 * The film is never "played", only seeked, so no autoplay policy applies.
 *
 * Inner pages: one film (journey.mp4), progress = scroll through the [data-journey] block.
 * Home ([data-film-set]): the v2 four-act films, picked by orientation (portrait below 3:4) and
 * day/night (Taipei clock, or the visitor's setting), with the journey-live overlay (waterfall,
 * boat, birds) and the ink-fluid cursor effect. Progress there is anchored to content: every
 * [data-p="a,b"] element maps "top enters the viewport bottom" to film progress a and "bottom
 * leaves the viewport top" to b, so each act's text scrolls past while its half-blank frame
 * holds, however long the text is; the gaps between them carry the camera moves.
 * Reduced motion, missing video or load errors fall back to the still poster. */
(() => {
  'use strict';
  const journey = document.querySelector('[data-journey]');
  const video = journey && journey.querySelector('[data-journey-video]');
  if (!journey || !video) return;

  const root = document.documentElement;
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => motionQuery.matches || root.dataset.motion === 'reduced';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---- Film choice (home only) ---- */
  const V = '/assets/video/', REV = '?v=20261226'; // the films are cached for hours: bump REV whenever one is rendered again
  const filmSet = journey.hasAttribute('data-film-set');
  const poster = journey.querySelector('.journey-poster');
  const liveCanvas = journey.querySelector('[data-journey-live]');
  const fluidCanvas = journey.querySelector('[data-ink-fluid]');
  const taipeiHour = () => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  const isNight = () => {
    let pref = 'auto';
    try { pref = localStorage.getItem('teacafe-theme') || 'auto'; } catch {}
    if (pref === 'day' || pref === 'night') return pref === 'night';
    const h = taipeiHour();
    return h >= 18 || h < 6;
  };
  let base = '';
  const pickBase = () => (isNight() ? 'journey-night-' : 'journey-') + (innerWidth / innerHeight <= 0.75 ? 'portrait' : 'desktop');
  let live = null, fluid = null;

  /* A film change (day/night, or a turned screen) fades: the picture on screen is kept on a canvas over the
   * film until the next film shows the same moment, then fades out. If that film fails, the picture stays. */
  let held = null, change = 0, cameraReady = null;
  const holding = () => held && !held.hidden;
  function hold() {
    if (!playing || reduced()) return;
    if (!held) {
      held = document.createElement('canvas');
      held.className = 'journey-held';
      held.hidden = true;
      (liveCanvas || video).after(held);
      held.addEventListener('transitionend', drop);
    }
    // Changed again halfway: what is left of the older picture stays mixed in.
    const left = held.hidden ? 0 : Number(getComputedStyle(held).opacity);
    if (video.readyState >= 2) {
      const w = video.clientWidth, h = video.clientHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
      if (!left) { held.width = Math.round(w * dpr); held.height = Math.round(h * dpr); }
      const ctx = held.getContext('2d'), s = Math.max(held.width / video.videoWidth, held.height / video.videoHeight);
      const fw = video.videoWidth * s, fh = video.videoHeight * s;   // centred cover, like the film's CSS
      ctx.globalAlpha = 1 - left;
      ctx.drawImage(video, (held.width - fw) / 2, (held.height - fh) / 2, fw, fh);
      if (liveCanvas && !liveCanvas.hidden && liveCanvas.width) ctx.drawImage(liveCanvas, 0, 0, held.width, held.height);
    } else if (!left) return;
    held.hidden = false;
    held.classList.remove('is-leaving');
  }
  function drop() {
    if (!held) return;
    held.hidden = true;
    held.classList.remove('is-leaving');
    held.width = held.height = 0;
  }
  // The new film is at the right moment and its live layer has its camera: let the old picture go.
  function release() {
    const mine = change, ready = new Promise((done) => video.addEventListener('seeked', done, { once: true }));
    Promise.all([ready, cameraReady]).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (mine === change && holding()) held.classList.add('is-leaving');
    })));
  }

  function chooseFilm() {
    if (!filmSet) return;
    const next = pickBase();
    document.body.classList.toggle('theme-night', next.includes('night'));
    if (next === base) return;
    if (base || holding()) { hold(); change++; }
    base = next;
    if (poster) poster.src = V + base + '-start.jpg';
    video.src = V + base + '.mp4' + REV;
    const camera = V + base + '.camera.json' + REV;
    if (live) cameraReady = live.setCamera(camera).catch(() => {});
    else if (liveCanvas && window.TeaJourneyLive) {
      live = window.TeaJourneyLive.attach(video, liveCanvas, {
        camera, live: V + 'journey-live.json' + REV, sprites: V + 'journey-sprites.png', spritesNight: V + 'journey-sprites-night.png',
      });
    }
  }
  chooseFilm();

  // Home loader (intro-gate.js): fonts, the poster and the first film frame fill the seal ring;
  // once all three are in, the opening plays, so the page appears complete and in the right theme.
  if (filmSet && window.teaIntro && !window.teaIntro.done) {
    const ready = { fonts: false, poster: false, film: false };
    const tick = (key) => {
      if (ready[key]) return;
      ready[key] = true;
      const n = Object.values(ready).filter(Boolean).length;
      window.teaIntro.progress(n / 3);
      if (n === 3) setTimeout(() => window.teaIntro.go(), 450); // let the ring visibly close first
    };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => tick('fonts'));
    if (!poster || (poster.complete && poster.naturalWidth)) tick('poster');
    else { poster.addEventListener('load', () => tick('poster'), { once: true }); poster.addEventListener('error', () => tick('poster'), { once: true }); }
    if (video.readyState >= 2) tick('film');
    else { video.addEventListener('loadeddata', () => tick('film'), { once: true }); video.addEventListener('error', () => tick('film'), { once: true }); }
    window.teaIntro.progress(0.08);
  }
  if (fluidCanvas && window.TeaInkFluid) {
    fluid = window.TeaInkFluid.attach(fluidCanvas, {
      video, overlay: liveCanvas, held: () => (holding() ? held : null),
      active: () => !raf && !journey.classList.contains('journey-done'),
    });
    addEventListener('scroll', () => fluid?.reset(), { passive: true });
  }

  /* ---- Scroll -> film progress ---- */
  let anchors = [];            // [scrollY, p] pairs, ascending
  function measure() {
    const marks = [...journey.querySelectorAll('[data-p]')];
    const vh = innerHeight;
    anchors = [];
    for (const el of marks) {
      const [a, b] = el.dataset.p.split(',').map(Number);
      const top = el.getBoundingClientRect().top + scrollY;
      anchors.push([top - vh, a], [top + el.offsetHeight, b]);
    }
    anchors.sort((x, y) => x[0] - y[0]);
  }
  const progress = () => {
    if (!anchors.length) {
      const rect = journey.getBoundingClientRect();
      const span = rect.height - innerHeight;
      return span > 60 ? clamp(-rect.top / span, 0, 1) : 0;
    }
    const y = scrollY;
    if (y <= anchors[0][0]) return clamp(anchors[0][1], 0, 1);
    for (let i = 1; i < anchors.length; i++) {
      const [y1, p1] = anchors[i];
      if (y <= y1) {
        const [y0, p0] = anchors[i - 1];
        return clamp(p0 + (p1 - p0) * ((y - y0) / Math.max(y1 - y0, 1)), 0, 1);
      }
    }
    return clamp(anchors[anchors.length - 1][1], 0, 1);
  };

  let duration = 0;          // seconds of film
  let target = 0;            // where scroll wants the film to be
  let current = 0;           // where we have asked the decoder to be
  let raf = 0;
  let playing = false;       // metadata ready and scrubbing active
  let lastSeekAt = 0;

  const still = () => {
    journey.classList.remove('journey-live');
    journey.classList.add('journey-still');
    playing = false;
  };

  // Chase the target time with a light ease so fast flicks stay fluid, and
  // never queue a new seek while the decoder is still working on one.
  function frame(now) {
    raf = 0;
    if (!playing) return;
    const delta = target - current;
    if (Math.abs(delta) < 0.018) {
      if (current !== target && !video.seeking) {
        current = target;
        video.currentTime = current;
      }
      return; // settled: hold this frame until the next scroll
    }
    if (!video.seeking || now - lastSeekAt > 120) {
      current += delta * 0.24;
      lastSeekAt = now;
      video.currentTime = current;
    }
    raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && playing) raf = requestAnimationFrame(frame); };

  function onScroll() {
    // past the journey: the archive covers the viewport, stop compositing
    const rect = journey.getBoundingClientRect();
    journey.classList.toggle('journey-done', rect.bottom < -8);
    if (!playing) return;
    target = progress() * duration;
    wake();
  }

  function start() {
    if (reduced()) { still(); return; }
    duration = Math.max((video.duration || 0) - 0.05, 0);
    if (!duration) { still(); return; }
    video.pause();
    playing = true;
    journey.classList.remove('journey-still');
    journey.classList.add('journey-live');
    target = progress() * duration;
    current = change ? target : clamp(video.currentTime, 0, duration);   // a changed film opens where the last one was
    if (holding()) release();
    if (change) video.currentTime = current;
    wake();
  }

  video.addEventListener('loadedmetadata', start);
  video.addEventListener('error', () => { base = ''; still(); });   // the next chooseFilm() tries again
  if (video.readyState >= 1) start();

  const relayout = () => { chooseFilm(); measure(); onScroll(); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', relayout, { passive: true });
  addEventListener('load', relayout);
  addEventListener('teacafe-theme', relayout);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { measure(); onScroll(); }).observe(journey);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { chooseFilm(); onScroll(); } });

  const syncMotion = () => { if (reduced()) { drop(); still(); } else if (!playing && video.readyState >= 1) start(); };
  motionQuery.addEventListener ? motionQuery.addEventListener('change', syncMotion) : motionQuery.addListener(syncMotion);
  new MutationObserver(syncMotion).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  measure();
  onScroll();

  /* ---- Home: one scroll gesture = the next scroll (卷) ----
   * A wheel notch, a swipe or Arrow/Page/Space glides to the next stop: the hero, then each scene
   * centred in its act's blank half, then the page end. The glide is a timed scroll, so the film
   * plays the camera move between acts. Only a change of scroll glides: a scene taller than the
   * screen scrolls normally (free) from its first line to its last.
   * The scrollbar, anchor links and text fields keep working normally. */
  if (!filmSet || !window.TeaJourneyNav) return;
  const scenes = [...journey.querySelectorAll('.act .scene')];
  const featured = document.querySelector('[data-featured-section]');
  const blocks = () => (featured && !featured.hidden ? [...scenes, featured] : scenes);
  const docTop = (el) => el.getBoundingClientRect().top + scrollY;
  const maxY = () => document.documentElement.scrollHeight - innerHeight;
  // Where a block rests: [first, last] scroll Y. The same place twice when all of it fits on the screen.
  function rest(el) {
    const vh = innerHeight, top = docTop(el), h = el.offsetHeight;
    if (h <= vh * 0.94) { const y = clamp(Math.round(el === featured ? top : top + h / 2 - vh / 2), 0, maxY()); return [y, y]; }
    // Taller: from its title just under the topbar (which peeks on the way up) to its last line.
    const edge = el === featured ? 0 : vh * 0.08, bar = el === featured ? 0 : (document.querySelector('.topbar')?.offsetHeight || 0) + 14;
    return [top - Math.max(edge, bar), top + h - vh + edge].map((y) => clamp(Math.round(y), 0, maxY()));
  }
  function stops() {
    const list = [0, ...blocks().flatMap(rest), maxY()];
    return list.map((y) => clamp(Math.round(y), 0, maxY())).filter((y, i, a) => i === 0 || y > a[i - 1] + 8);
  }
  // Gestures, glides and the topbar: journey-nav.js (shared with the scroll-scene pages).
  const nav = window.TeaJourneyNav({
    stops,
    free(dir) {   // inside a scene taller than the screen: how far it may scroll before the next one
      const y = scrollY, cur = blocks().map(rest).find(([a, b]) => b > a && y >= a - 2 && y <= b + 2);
      if (!cur) return null;
      const limit = cur[dir > 0 ? 1 : 0];
      return (limit - y) * dir > 2 ? limit : null;
    },
  });
  const { glide, peekTopbar } = nav;
  window.teaGlideTo = (y, duration) => glide(y, { duration });

  // In-page links (如何加入, the footer seal) go straight there; the slow film is for scrolling.
  const LINK_MS = 900;
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element && event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button !== 0) return;
    const id = decodeURIComponent(link.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    if (!target && id !== 'top') return;
    event.preventDefault();
    if (!target) { peekTopbar(); glide(0, { duration: LINK_MS }); return; }
    glide(rest(target)[0], { duration: LINK_MS });
    history.replaceState(null, '', '#' + encodeURIComponent(id));
  }, true);

})();
