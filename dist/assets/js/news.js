// News page: /news lists announcements (newest one in full), /news/<id> shows one.
(() => {
  'use strict';
  const root = document.querySelector('[data-news]');
  if (!root) return;
  const CATEGORIES = { important: '重要公告', update: '版本更新', maintenance: '維護通知', event: '活動', issue: '已知問題', devlog: '開發日誌' };
  const filter = root.querySelector('[data-news-filter]');
  const list = root.querySelector('[data-news-list]');

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const dateText = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });
  };
  const meta = item => {
    const row = el('p', 'news-meta');
    const tag = el('span', 'news-tag', CATEGORIES[item.category] || '公告');
    tag.dataset.category = item.category;
    const time = el('time', '', dateText(item.published_at));
    time.dateTime = item.published_at;
    row.append(tag, time);
    return row;
  };
  // Plain text only: blank lines split paragraphs, single line breaks stay (white-space: pre-line).
  const body = text => {
    const box = el('div', 'news-body');
    box.append(...String(text).split(/\n\s*\n/).map(part => el('p', '', part.trim())).filter(p => p.textContent));
    return box;
  };
  const excerpt = text => {
    const flat = String(text).replace(/\s+/g, ' ').trim();
    return flat.length > 120 ? flat.slice(0, 120) + '…' : flat;
  };
  const message = (title, text) => {
    const box = el('div', 'news-empty');
    box.append(el('h2', '', title), el('p', '', text));
    return box;
  };
  const getJson = async url => {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    return { status: response.status, data: response.ok || response.status === 404 ? await response.json() : null };
  };
  const done = () => list.setAttribute('aria-busy', 'false');

  async function showOne(id) {
    filter.hidden = true;
    const back = el('a', 'news-back', '← 所有公告');
    back.href = '/news';
    try {
      const { status, data } = await getJson('/api/news?id=' + encodeURIComponent(id));
      if (status === 404) return list.replaceChildren(back, message('找不到這則公告', '它可能已經下架，或網址打錯了。'));
      if (!data?.item) throw new Error('news');
      const item = data.item;
      document.title = `${item.title}｜TeaCafe 茶咖暖居`;
      root.closest('main').querySelector('.page-title h1').textContent = item.title;
      root.closest('main').querySelector('.page-title .crumb').textContent = `首頁 / 公告 / ${CATEGORIES[item.category] || '公告'}`;
      root.closest('main').querySelector('.page-title p')?.remove();
      const article = el('article', 'news-article');
      article.append(meta(item), body(item.body));
      list.replaceChildren(back, article);
    } catch {
      list.replaceChildren(back, message('暫時無法讀取公告', '請稍後重新整理。'));
    } finally { done(); }
  }

  async function showList() {
    let items = [];
    try {
      const { data } = await getJson('/api/news');
      if (!data) throw new Error('news');
      items = Array.isArray(data.items) ? data.items : [];
    } catch {
      list.replaceChildren(message('暫時無法讀取公告', '請稍後重新整理。'));
      return done();
    }
    if (!items.length) {
      list.replaceChildren(message('目前還沒有公告', '有新消息時會先發在這裡，也會同步到 Discord。'));
      return done();
    }
    const keys = ['all', ...Object.keys(CATEGORIES).filter(key => items.some(item => item.category === key))];
    let current = new URLSearchParams(location.search).get('category');
    if (!keys.includes(current)) current = 'all';
    filter.hidden = keys.length < 3;
    filter.replaceChildren(...keys.map(key => {
      const button = el('button', 'news-chip', key === 'all' ? '全部' : CATEGORIES[key]);
      button.type = 'button';
      button.dataset.key = key;
      button.addEventListener('click', () => {
        current = key;
        history.replaceState(null, '', key === 'all' ? '/news' : '/news?category=' + key);
        render();
      });
      return button;
    }));
    render();
    done();

    function render() {
      for (const button of filter.children) button.setAttribute('aria-pressed', String(button.dataset.key === current));
      const [latest, ...rest] = items.filter(item => current === 'all' || item.category === current);
      const lead = el('article', 'news-lead');
      const heading = el('h2');
      const link = el('a', '', latest.title);
      link.href = '/news/' + encodeURIComponent(latest.id);
      heading.append(link);
      lead.append(meta(latest), heading, body(latest.body));
      list.replaceChildren(lead, ...rest.map(item => {
        const row = el('a', 'news-row');
        row.href = '/news/' + encodeURIComponent(item.id);
        row.append(meta(item), el('h3', '', item.title), el('p', 'news-excerpt', excerpt(item.body)));
        return row;
      }));
    }
  }

  const id = location.pathname.match(/^\/news\/([^/]+)\/?$/)?.[1];
  if (id) showOne(decodeURIComponent(id));
  else showList();
})();
