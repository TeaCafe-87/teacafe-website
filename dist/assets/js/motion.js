(() => {
  const root = document.documentElement;
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  // intro-gate.js (top of <body>) decides and runs the opening; this file reacts when it ends.
  const adminPage = document.body.classList.contains('moderation-page');
  const playIntro = document.body.classList.contains('site-intro-pending');
  let navRevealed = false;
  const revealNav = () => {
    if (navRevealed) return;
    navRevealed = true;
    document.body.classList.add('site-nav-reveal');
    if (window.teaRevealTopbar) window.teaRevealTopbar();
    else document.querySelector('.topbar')?.classList.remove('topbar-hidden');
  };
  const afterIntro = (played) => {
    if (!played) document.documentElement.dataset.introSkipped = 'true';
    revealNav();
    startKinetic();
    window.teaIntroResult = { played };
  };
  if (!window.teaIntro || window.teaIntro.done || !playIntro) queueMicrotask(() => afterIntro(Boolean(window.teaIntro?.done && playIntro)));
  else addEventListener('teacafe-intro-finished', (event) => afterIntro(event.detail.played), { once: true });

  // In-site links navigate natively: the opening curtain plays once per tab (intro-gate.js), so
  // page changes no longer close and reopen it.

  // Only section titles use masked motion. Upward scrolling keeps them visible;
  // they reset only after leaving below the viewport, ready for the next descent.
  const observer = !adminPage && !reduceMotion() && 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) entry.target.classList.add('kinetic-visible');
          else if (entry.boundingClientRect.top >= innerHeight - 2) entry.target.classList.remove('kinetic-visible');
        }
      }, { threshold: .08 })
    : null;

  // List rows and cards rise once, wherever they come from (page or script). Copy inside them never moves.
  const riser = !adminPage && !reduceMotion() && 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) if (entry.isIntersecting) {
          entry.target.classList.add('reveal-visible');
          riser.unobserve(entry.target);
        }
      }, { threshold: .08, rootMargin: '0px 0px 25px 0px' })
    : null;
  const RISE = 'main :is(.rise, .community-post, .news-row):not(.sk *)';
  function rise(element) {
    if (!riser || element.classList.contains('reveal-on-scroll')) return;
    element.classList.add('reveal-on-scroll');
    riser.observe(element);
  }

  const selector = 'main h2, main .title-line';
  function prepare(element) {
    if (!observer || element.dataset.kineticPrepared !== undefined || element.closest('dialog,[hidden]')) return;
    // Regions that reveal their own copy.
    if (element.closest('[data-reveal-scope],[data-reveal]')) return;
    // Keep rich text, links, and controls untouched.
    if (element.children.length || !element.textContent.trim() || element.hasAttribute('data-server-status')) return;
    const inner = document.createElement('span');
    inner.className = 'kinetic-inner';
    inner.textContent = element.textContent;
    element.replaceChildren(inner);
    element.dataset.kineticPrepared = '';
    element.classList.add('kinetic-mask', 'kinetic-ready');
    if (element.classList.contains('title-line')) {
      element.style.setProperty('--kinetic-delay', `${Math.min([...element.parentElement.children].indexOf(element), 3) * 130}ms`);
    }
    observer.observe(element);
  }
  let kineticStarted = false;
  function startKinetic() {
    if (!observer || kineticStarted) return;
    kineticStarted = true;
    document.querySelectorAll(selector).forEach(prepare);
    document.querySelectorAll(RISE).forEach(rise);
    const main = document.querySelector('main');
    if (main) new MutationObserver((records) => {
      // A list that is filled again (another category, a search) is simply there: often repeated, so not animated.
      const refilled = (record) => [...record.removedNodes].some((old) => old.classList?.contains('reveal-on-scroll'));
      for (const record of records) for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE || node.classList?.contains('kinetic-inner')) continue;
        if (node.matches(selector)) prepare(node);
        node.querySelectorAll(selector).forEach(prepare);
        if (refilled(record)) continue;
        if (node.matches(RISE)) rise(node);
        node.querySelectorAll(RISE).forEach(rise);
      }
    }).observe(main, { childList: true, subtree: true });
  }
  if (!playIntro) startKinetic();

  // Smooth in-page navigation remains available on the rules page, where its
  // original stylesheet disables CSS smooth scrolling to avoid scroll snapping.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || link.hasAttribute('data-home-more') || event.defaultPrevented || reduceMotion()) return;
    const id = decodeURIComponent(link.hash.slice(1));
    const target = id && document.getElementById(id);
    // A hidden target cannot be scrolled to: its page shows it on hashchange, which pushState would not fire.
    if (!target || target.closest('[hidden]')) return;
    event.preventDefault();
    history.pushState(null, '', `#${encodeURIComponent(id)}`);
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
})();
