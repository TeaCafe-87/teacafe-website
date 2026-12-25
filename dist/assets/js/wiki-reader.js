/* The encyclopedia: contents on the left leaf, text on the right (one leaf after the other on a phone).
 *
 * One copy of the text: this script only arranges the page's own HTML, which visitors without JavaScript and
 * search engines read from top to bottom. Search reads the live page at query time, so texts edited in the
 * admin (site-copy-public.js), admin sections and live entries (/api/wiki/entries, app.js) are always included.
 *
 * One chapter shows at a time. #<chapter>, #<entry> and #search are real addresses: they can be shared, and
 * Back and Forward walk through them; each step remembers how far it was scrolled.
 *   /  or  Ctrl/Cmd K   search
 *
 * Images: <figure class="wiki-figure"><img src alt width height><figcaption>…</figcaption></figure>
 * anywhere inside an entry, or several in <div class="wiki-gallery">. Lazy-loaded, never stretched,
 * click to enlarge (data-full for a larger file), alt text shown if the file fails to load.
 */
(() => {
  'use strict';
  const root = document.documentElement;
  const book = document.getElementById('wiki-reader');
  const panel = document.getElementById('wiki-reader-main');
  const input = document.getElementById('wiki-search');
  if (!book || !panel || !input) return;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const btn = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
  const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduced';
  const link = (href, text, cls = 'ink-link') => { const a = el('a', cls); a.href = href; a.append(el('span', 'ink-mark', text)); return a; };

  // ---- chapters (an h2 and what follows) and their entries (an h3 and what follows)
  const chapters = [...panel.querySelectorAll(':scope > h2[id]')].map((h2) => {
    const chapter = el('section', 'chapter-screen');
    h2.before(chapter);
    for (let n = h2; n && !(n !== h2 && n.nodeName === 'H2');) { const next = n.nextSibling; chapter.append(n); n = next; }
    return chapter;
  });
  if (!chapters.length) return;
  const idOf = (c) => c.querySelector('h2').id;
  const nameOf = (c) => norm(c.querySelector('h2').textContent);
  const used = new Set([...document.querySelectorAll('[id]')].map((n) => n.id));
  for (const c of chapters) for (const h of c.querySelectorAll(':scope > h3')) {
    if (!h.id) {
      const base = `wiki-${norm(h.textContent).replace(/[\s/?#]+/g, '-')}`;
      let id = base, k = 2;
      while (used.has(id)) id = `${base}-${k++}`;
      used.add(id); h.id = id;
    }
    const wrap = el('section', 'wiki-entry');
    h.before(wrap);
    // Overview cards, questions, notes and live entries belong to the chapter, not to its last entry.
    for (let n = h; n && !(n !== h && n.matches('h3, .wiki-grid, .wiki-faq, .tip, .site-custom-section, [data-wiki-updates]'));) { const next = n.nextElementSibling; wrap.append(n); n = next; }
  }
  const headsOf = (c) => [...c.querySelectorAll('.wiki-entry > h3')];
  panel.querySelectorAll('h2, h3').forEach((h) => (h.tabIndex = -1));

  // ---- images: lazy, never stretched, enlarge on click, alt text if the file fails
  panel.querySelectorAll('.wiki-figure img, .wiki-gallery img').forEach((img) => {
    if (!img.hasAttribute('loading')) img.loading = 'lazy';
    img.decoding = 'async';
    img.closest('figure')?.setAttribute('data-alt', img.alt || '圖片');
  });
  panel.addEventListener('error', (e) => {
    if (e.target.tagName === 'IMG') e.target.closest('figure')?.classList.add('is-broken');
  }, true);
  const box = el('dialog', 'wiki-lightbox'); box.setAttribute('aria-label', '圖片檢視');
  const boxImg = el('img'); boxImg.alt = '';
  const boxCap = el('p', 'wiki-lightbox-cap');
  const boxClose = btn('wiki-lightbox-close', '關閉'), boxPrev = btn('wiki-lightbox-prev', '‹'), boxNext = btn('wiki-lightbox-next', '›');
  boxPrev.setAttribute('aria-label', '上一張'); boxNext.setAttribute('aria-label', '下一張');
  box.append(boxImg, boxCap, boxPrev, boxNext, boxClose);
  document.body.append(box);
  let boxSet = [], boxAt = 0;
  function showImage(i) {
    boxAt = (i + boxSet.length) % boxSet.length;
    const img = boxSet[boxAt];
    boxImg.src = img.dataset.full || img.currentSrc || img.src;
    boxImg.alt = img.alt;
    boxCap.textContent = norm(img.closest('figure')?.querySelector('figcaption')?.textContent) || img.alt;
    boxPrev.hidden = boxNext.hidden = boxSet.length < 2;
  }
  panel.addEventListener('click', (e) => {
    const img = e.target.closest('.wiki-figure img, .wiki-gallery img');
    if (!img || img.closest('.is-broken')) return;
    const group = img.closest('.wiki-gallery');
    boxSet = group ? [...group.querySelectorAll('img')].filter((n) => !n.closest('.is-broken')) : [img];
    showImage(boxSet.indexOf(img));
    box.showModal();
  });
  panel.querySelectorAll('.wiki-figure img, .wiki-gallery img').forEach((img) => { img.tabIndex = 0; img.setAttribute('role', 'button'); });
  panel.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.wiki-figure img, .wiki-gallery img')) { e.preventDefault(); e.target.click(); } });
  boxClose.addEventListener('click', () => box.close());
  boxPrev.addEventListener('click', () => showImage(boxAt - 1));
  boxNext.addEventListener('click', () => showImage(boxAt + 1));
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') showImage(boxAt - 1); if (e.key === 'ArrowRight') showImage(boxAt + 1); });

  // ---- contents: the open chapter lists its entries; chapters end with a way on
  const tabs = [...book.querySelectorAll('.wiki-toc > li')].map((li) => {
    const a = li.querySelector('a'), list = el('ol', 'wiki-toc-entries');
    li.append(list);
    return { li, a, list, chapter: chapters.find((c) => `#${idOf(c)}` === a.hash) };
  });
  const back = btn('wiki-back ink-link'); back.append(el('span', 'ink-mark', '返回搜尋結果')); back.hidden = true;
  const pager = el('nav', 'wiki-pager'); pager.setAttribute('aria-label', '前後章節');
  const results = el('section', 'wiki-results'); results.hidden = true;
  const resultsTitle = el('p', 'wiki-results-title', '搜尋');
  const summary = el('p', 'wiki-results-count'); summary.setAttribute('aria-live', 'polite');
  const facets = el('div', 'wiki-facets'); facets.setAttribute('role', 'group'); facets.setAttribute('aria-label', '篩選結果');
  const list = el('ol', 'wiki-results-list');
  results.append(resultsTitle, summary, facets, list);
  panel.prepend(back, results);
  panel.append(pager);

  // ---- search
  function items() {
    return chapters.flatMap((c) => [...c.querySelectorAll('.wiki-entry, .wiki-live-entry, .site-custom-section, .wiki-faq details')].map((n, i) => {
      const head = n.querySelector('h3, summary'), title = norm(head.textContent);
      if (!n.matches('.wiki-entry') && !n.id) n.id = `wiki-${idOf(c)}-${i + 1}`;
      const id = n.matches('.wiki-entry') ? head.id : n.id;
      const card = c.querySelector(`.wiki-card[href="#${CSS.escape(id)}"]`);   // carries search keywords
      return { id, chapter: c, title, text: norm(n.textContent).slice(title.length).trim(), keys: `${card?.dataset.keywords || ''} ${n.dataset.keywords || ''}`.toLowerCase() };
    }));
  }
  function marked(text, terms) {
    const frag = document.createDocumentFragment();
    const low = text.toLowerCase();
    let i = 0;
    while (i < text.length) {
      let hit = -1, len = 0;
      for (const t of terms) { const j = low.indexOf(t, i); if (j >= 0 && (hit < 0 || j < hit)) { hit = j; len = t.length; } }
      if (hit < 0) { frag.append(text.slice(i)); break; }
      frag.append(text.slice(i, hit), el('mark', '', text.slice(hit, hit + len)));
      i = hit + len;
    }
    return frag;
  }
  function renderResults({ q = '', scope = '' }) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean), has = (text) => terms.every((w) => text.includes(w));
    list.replaceChildren(); facets.replaceChildren();
    if (!terms.length) { summary.textContent = '輸入玩法、指令或物品名稱。'; return; }
    const all = items().filter((it) => has(`${it.title} ${it.text}`.toLowerCase() + it.keys));
    all.sort((a, b) => has(b.title.toLowerCase()) - has(a.title.toLowerCase()));
    summary.textContent = all.length ? `「${q}」共 ${all.length} 個結果` : `找不到「${q}」相關的條目。試試較短的關鍵字或換一個說法。`;
    const found = chapters.filter((c) => all.some((it) => it.chapter === c));
    if (found.length > 1) for (const [id, name, n] of [['', '全部', all.length], ...found.map((c) => [idOf(c), nameOf(c), all.filter((it) => it.chapter === c).length])]) {
      const b = btn('wiki-facet ink-link'); b.dataset.scope = id; b.setAttribute('aria-pressed', String(id === scope));
      b.append(el('span', 'ink-mark', name), el('small', '', String(n)));
      facets.append(b);
    }
    for (const it of all.filter((it) => !scope || idOf(it.chapter) === scope)) {
      const a = el('a', 'wiki-result'), low = it.text.toLowerCase(); a.href = `#${it.id}`;
      const i0 = Math.max(0, low.indexOf(terms.find((w) => low.includes(w)) || '') - 30);
      const b = el('b'), s = el('span');
      b.append(marked(it.title, terms));
      s.append(marked((i0 ? '…' : '') + it.text.slice(i0, i0 + 96) + (it.text.length > i0 + 96 ? '…' : ''), terms));
      a.append(el('small', '', nameOf(it.chapter)), b, s);
      const li = el('li'); li.append(a); list.append(li);
    }
  }

  // ---- views: the address says what shows; history.state keeps { q, scope, y, from }
  let current = chapters[0], view = '', flash = 0;
  function find(hash) {
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* not ours: a stray % */ }
    if (id === 'search') return { search: true };
    const node = id && document.getElementById(id), chapter = node && chapters.find((c) => c.contains(node));
    return chapter ? { chapter, node: node.nodeName === 'H2' ? null : node } : null;
  }
  const topOf = (node) => node.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(node).scrollMarginTop);
  // On a phone the contents sit above the text, so a new chapter starts at the text.
  const start = () => (panel.getBoundingClientRect().top + scrollY > innerHeight * .3 ? topOf(panel) : 0);
  function render(to) {
    view = to?.search ? 'search' : 'chapter';
    if (to?.chapter) current = to.chapter;
    const state = history.state || {};
    results.hidden = view !== 'search';
    back.hidden = view === 'search' || state.from !== 'search';
    chapters.forEach((c) => (c.hidden = view === 'search' || c !== current));
    for (const { a, li, list: entries, chapter } of tabs) {
      const on = view === 'chapter' && chapter === current;
      li.classList.toggle('is-open', on);
      on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
      entries.replaceChildren(...(on ? headsOf(chapter).map((h) => { const item = el('li'); item.append(link(`#${h.id}`, norm(h.textContent))); return item; }) : []));
    }
    const i = chapters.indexOf(current), step = (c, label) => { const a = link(`#${idOf(c)}`, nameOf(c), `ink-link ${label === '下一章' ? 'is-next' : ''}`); a.prepend(el('small', '', label)); return a; };
    pager.hidden = view === 'search';
    pager.replaceChildren(...[chapters[i - 1] && step(chapters[i - 1], '上一章'), chapters[i + 1] && step(chapters[i + 1], '下一章')].filter(Boolean));
    if (view === 'search') { if (input !== document.activeElement) input.value = state.q || ''; renderResults(state); }
    spy();
  }
  function settle(to, { y, smooth = false, focus = false } = {}) {
    const node = to?.node, behavior = smooth && !reduced() ? 'smooth' : 'instant';
    if (node?.nodeName === 'DETAILS') node.open = true;
    scrollTo({ top: y ?? (node ? topOf(node) : start()), behavior });
    if (node && y == null) {
      clearTimeout(flash); panel.querySelectorAll('.is-target').forEach((n) => n.classList.remove('is-target'));
      node.classList.add('is-target'); flash = setTimeout(() => node.classList.remove('is-target'), 2400);
    }
    if (focus) { const h = node || current.querySelector('h2'); if (!h.hasAttribute('tabindex')) h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  const keep = () => history.replaceState({ ...history.state, y: scrollY }, '');
  function go(hash, state = {}) {
    const to = find(hash), same = view === 'chapter' && to.chapter === current;
    keep();
    if (hash === location.hash) history.replaceState({ ...history.state, y: undefined }, ''); else history.pushState(state, '', hash);
    render(to);
    settle(to, { smooth: same, focus: !to.search });
  }
  function typed() {
    window.TeaWikiOpening?.finish();
    const q = input.value.trim();
    if (view !== 'search') { if (!q) return; keep(); history.pushState({ q, before: true }, '', '#search'); }
    else if (!q && history.state?.before) { history.back(); return; }
    else history.replaceState({ ...history.state, q, scope: '' }, '');
    const changed = view !== 'search';
    render({ search: true });
    if (changed) scrollTo({ top: 0, behavior: 'instant' });
  }
  input.addEventListener('input', typed);
  input.closest('form').addEventListener('submit', (e) => {
    e.preventDefault(); typed();
    if (view !== 'search') input.focus();
    else if (list.firstChild && start() > 0) { input.blur(); settle({ search: true }, { smooth: true }); }   // phone: put the keyboard away, show the results
  });
  // Capture: motion.js also answers "#" links.
  document.addEventListener('click', (e) => {
    const facet = e.target.closest('.wiki-facet');
    if (facet) { history.replaceState({ ...history.state, scope: facet.dataset.scope }, ''); render({ search: true }); facets.querySelector(`[data-scope="${facet.dataset.scope}"]`)?.focus(); return; }
    const a = e.target.closest('a[href^="#"]');
    if (!a || !find(a.hash) || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    go(a.hash, a.matches('.wiki-result') ? { from: 'search' } : {});
  }, true);
  back.addEventListener('click', () => history.back());
  addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (!((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) || document.querySelector('dialog[open], [data-frame-open]')) return;
    e.preventDefault();
    window.TeaWikiOpening?.finish();
    input.focus(); input.select();
  });
  // Back, Forward, and an address typed or pasted by hand.
  addEventListener('popstate', () => {
    window.TeaWikiOpening?.finish();
    const to = find(location.hash) || { chapter: chapters[0] };
    if (to.search) input.value = history.state?.q || ''; else if (view === 'search') input.value = '';
    render(to); settle(to, { y: history.state?.y });
  });
  // The page restores its own scroll position: the browser would do it before the right chapter shows.
  history.scrollRestoration = 'manual';

  // ---- the entry being read is marked in the contents
  function spy() {
    const tab = tabs.find((t) => t.li.classList.contains('is-open')); if (!tab) return;
    const at = headsOf(current).findLastIndex((h) => h.getBoundingClientRect().top < innerHeight * .4);
    [...tab.list.children].forEach((li, i) => li.firstChild.toggleAttribute('data-current', i === Math.max(0, at)));
  }
  let queued = 0, rest = 0;
  addEventListener('scroll', () => {
    queued ||= requestAnimationFrame(() => { queued = 0; spy(); });
    clearTimeout(rest); rest = setTimeout(keep, 200);                // for a reload: too late to save while the page is leaving
  }, { passive: true });
  // Texts edited in the admin arrive later: refresh the names, and the results if they are showing.
  let late = 0;
  new MutationObserver((records) => {
    if (records.every((r) => [results, pager].some((n) => n.contains(r.target)))) return;
    clearTimeout(late); late = setTimeout(() => render(view === 'search' ? { search: true } : { chapter: current }), 60);
  }).observe(panel, { childList: true, subtree: true });

  const first = find(location.hash);
  render(first || { chapter: chapters[0] });
  if (first) requestAnimationFrame(() => settle(first, { y: history.state?.y }));
})();
