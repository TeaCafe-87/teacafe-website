// News page: /news lists announcements (the newest in full), /news/<id> shows one.
(() => {
  'use strict';
  const root = document.querySelector('[data-news]');
  if (!root) return;
  const CATEGORIES = { important: '重要公告', update: '版本更新', maintenance: '維護通知', event: '活動', issue: '已知問題', devlog: '開發日誌' };
  const filter = root.querySelector('[data-news-filter]');
  const list = root.querySelector('[data-news-items]');
  const more = root.querySelector('[data-news-more]');
  const moreButton = more.querySelector('button');

  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  };
  const urlOf = item => '/news/' + encodeURIComponent(item.id);
  const link = (href, text) => {
    const node = el('a', 'ink-link', el('span', 'ink-mark', text));
    node.href = href;
    return node;
  };
  const dateOf = item => {
    const [year, month, day] = new Date(item.published_at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }).split('-');
    const time = el('time', 'news-date', el('span', '', `${year}.`), el('b', '', `${month}.${day}`));
    time.dateTime = item.published_at;
    return time;
  };
  const categoryOf = item => {
    const node = el('span', 'news-category', CATEGORIES[item.category] || '公告');
    node.dataset.category = item.category;
    return node;
  };
  // Text only: a blank line starts a paragraph, a single break stays (white-space: pre-line), and
  // ![說明](name) on its own line is an uploaded image whose size is in its name, so nothing jumps.
  const IMAGE = /^!\[([^\]\n]*)\]\(([0-9a-f-]{36}-(\d{1,5})x(\d{1,5})\.(?:jpg|png|webp|gif))\)$/;
  const bodyOf = item => {
    const box = el('div', 'news-body');
    let lines = [];
    const endParagraph = () => { if (lines.length) box.append(el('p', '', lines.join('\n'))); lines = []; };
    for (const line of String(item.body).split('\n')) {
      const image = IMAGE.exec(line.trim());
      if (image) {
        endParagraph();
        const img = el('img');
        const alt = image[1] === '圖片說明' ? '' : image[1]; // the untouched placeholder is not a description
        Object.assign(img, { alt, width: image[3], height: image[4], loading: 'lazy', decoding: 'async', src: '/api/news/media/' + image[2] });
        box.append(el('figure', '', img, ...(alt ? [el('figcaption', '', alt)] : [])));
      } else if (line.trim()) lines.push(line.trimEnd());
      else endParagraph();
    }
    endParagraph();
    return box;
  };
  const articleOf = (item, heading) => el('article', 'news-article',
    el('header', 'news-meta', dateOf(item), categoryOf(item)), el('div', 'news-main', heading, bodyOf(item)));
  const rowOf = item => {
    const title = link(urlOf(item), item.title);
    return el('article', 'news-row', dateOf(item), el('h2', '', title), categoryOf(item));
  };
  const showMessage = (text, action) => {
    const message = el(id ? 'h1' : 'p', 'news-message', text); // on /news/<id> nothing else is the heading
    if (!id) message.setAttribute('role', 'status');
    list.replaceChildren(message, ...(action ? [action] : []));
  };
  const showError = retry => {
    const button = el('button', 'mc-button secondary', '重試');
    button.type = 'button';
    button.addEventListener('click', () => { button.disabled = true; retry(); });
    showMessage('暫時無法讀取公告', button);
  };
  const getJson = async query => {
    const response = await fetch('/api/news' + query, { headers: { Accept: 'application/json' } });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('news');
    return response.json();
  };

  async function showOne(id) {
    try {
      const data = await getJson('?id=' + encodeURIComponent(id));
      if (!data?.item) return showMessage('找不到這則公告');
      const { item, newer, older } = data;
      document.title = `${item.title}｜TeaCafe 茶咖暖居`;
      document.querySelector('link[rel="canonical"]').href = 'https://teacafe.xyz' + urlOf(item);
      const near = el('nav', 'news-near');
      near.setAttribute('aria-label', '其他公告');
      for (const [label, side] of [['上一則', newer], ['下一則', older]]) {
        if (side) near.append(el('div', '', el('span', '', label), link(urlOf(side), side.title)));
      }
      list.replaceChildren(articleOf(item, el('h1', '', item.title)), ...(near.children.length ? [near] : []));
    } catch { showError(() => showOne(id)); }
    finally { list.setAttribute('aria-busy', 'false'); }
  }

  let category = new URLSearchParams(location.search).get('category');
  if (!Object.hasOwn(CATEGORIES, category)) category = null;
  let cursor = null;
  let latest = 0; // the newest request wins when filters are pressed quickly

  async function loadPage(first) {
    const request = ++latest;
    const query = new URLSearchParams();
    if (category) query.set('category', category);
    if (!first) query.set('cursor', cursor);
    list.setAttribute('aria-busy', 'true');
    moreButton.disabled = true;
    try {
      const data = await getJson('?' + query);
      if (request !== latest) return;
      if (first) {
        drawFilter(data.categories);
        const [lead, ...rest] = data.items;
        if (!lead) showMessage(category ? '這個分類目前沒有公告' : '目前沒有公告');
        else list.replaceChildren(articleOf(lead, el('h2', '', link(urlOf(lead), lead.title))), ...rest.map(rowOf));
      } else {
        const rows = data.items.map(rowOf);
        list.append(...rows);
        rows[0]?.querySelector('a').focus({ preventScroll: true });
      }
      cursor = data.next_cursor;
      more.hidden = !cursor;
      moreButton.textContent = '載入更多';
    } catch {
      if (request !== latest) return;
      if (first) { more.hidden = true; showError(() => loadPage(true)); }
      else moreButton.textContent = '載入失敗，再試一次';
    } finally {
      if (request === latest) { list.setAttribute('aria-busy', 'false'); moreButton.disabled = false; }
    }
  }

  function drawFilter(used) {
    const keys = Object.keys(CATEGORIES).filter(key => used.includes(key) || key === category);
    filter.hidden = keys.length < 2 && !category;
    if (filter.children.length === keys.length + 1) return; // same buttons: keep them, and the keyboard's place
    filter.replaceChildren(...[null, ...keys].map(key => {
      const button = el('button', 'ink-link', el('span', 'ink-mark', key ? CATEGORIES[key] : '全部'));
      button.type = 'button';
      button.setAttribute('aria-pressed', String(key === category));
      button.addEventListener('click', () => {
        category = key;
        for (const other of filter.children) other.setAttribute('aria-pressed', String(other === button));
        history.replaceState(null, '', key ? '/news?category=' + key : '/news');
        loadPage(true);
      });
      return button;
    }));
  }

  const id = location.pathname.match(/^\/news\/([^/]+)\/?$/)?.[1];
  if (id) {
    // The announcement's own title is this page's heading.
    document.querySelector('.page-title').remove();
    root.classList.add('is-single');
    root.prepend(el('p', 'news-back', link('/news', '回到所有公告')));
    let decoded = id;
    try { decoded = decodeURIComponent(id); } catch { /* a broken address is simply not found */ }
    showOne(decoded);
  } else {
    moreButton.addEventListener('click', () => loadPage(false));
    loadPage(true);
  }
})();
