// Command guide (/wiki/commands): draws /data/commands.json (fields: docs/commands.md). A field without data is not shown.
(() => {
  'use strict';
  const root = document.querySelector('[data-commands]');
  if (!root) return;
  const find = (name) => root.querySelector(`[data-command-${name}]`);
  const list = find('list'), toc = find('toc'), status = find('status'), action = find('action');
  const input = root.querySelector('#command-search');
  const DETAILS = [['args', '參數'], ['examples', '範例'], ['cost', '費用'], ['cooldown', '冷卻'], ['aliases', '別名'], ['shortcut', '快捷鍵']];

  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  };
  const link = (href, text) => {
    const node = el('a', 'ink-link', el('span', 'ink-mark', text));
    node.href = href;
    return node;
  };
  const textOf = (value) => [value ?? ''].flat().join('、');
  const show = (text = '', label = '', press = null) => {
    status.textContent = text;
    status.hidden = !text;
    action.textContent = label;
    action.hidden = !label;
    action.onclick = press;
  };

  function rowOf(item) {
    const facts = el('dl', 'command-facts');
    for (const [key, label] of DETAILS) if (textOf(item[key])) facts.append(el('dt', '', label), el('dd', '', textOf(item[key])));
    const more = el('div', 'command-more');
    if (item.note) more.append(el('p', '', item.note));
    if (facts.children.length) more.append(facts);
    if (item.wiki) more.append(el('p', '', link(item.wiki.href, `百科：${item.wiki.title}`)));
    const summary = el('summary', '', el('code', '', item.command), el('span', 'command-use', item.summary));
    if (item.who) summary.append(el('small', '', item.who));
    const details = el('details', '', summary, more);
    details.id = item.id;
    // An opened command is the page's address, so it can be shared.
    summary.addEventListener('click', () => { if (!details.open) history.replaceState(null, '', '#' + item.id); });
    const copy = el('button', 'command-copy ink-link', el('span', 'ink-mark', '複製'));
    copy.type = 'button';
    copy.dataset.copy = item.command;
    copy.setAttribute('aria-label', '複製 ' + item.command);
    const row = el('li', 'command-row rise', details, copy);
    row.dataset.search = [item.command, item.summary, item.who, item.note, item.keywords, item.wiki?.title, ...DETAILS.map(([key]) => textOf(item[key]))].join(' ').toLowerCase();
    return row;
  }

  function draw({ categories, commands }) {
    for (const { id, name } of categories) {
      const rows = commands.filter((item) => item.category === id).map(rowOf);
      if (!rows.length) continue;
      const heading = el('h2', '', name);
      heading.id = 'category-' + id;
      list.append(el('section', '', heading, el('ol', 'command-rows', ...rows)));
      toc.append(el('li', '', link('#' + heading.id, name)));
    }
  }

  function search() {
    const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    let found = 0;
    [...list.children].forEach((section, i) => {
      let here = 0;
      for (const row of section.querySelectorAll('.command-row')) {
        row.hidden = !terms.every((term) => row.dataset.search.includes(term));
        here += !row.hidden;
      }
      section.hidden = toc.children[i].hidden = !here;
      found += here;
    });
    if (found) show();
    else if (!terms.length) show('目前還沒有指令');
    else show('找不到這個指令', '清除搜尋', () => { input.value = ''; search(); input.focus(); });
  }

  function openTarget() {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken address opens nothing */ }
    const target = id && document.getElementById(id);
    if (!target || !list.contains(target)) return;
    if (target.matches('details')) target.open = true;
    target.scrollIntoView({ block: 'start' });
  }

  async function load() {
    show('讀取中…');
    try {
      const response = await fetch('/data/commands.json?v=1');
      if (!response.ok) throw new Error('commands');
      draw(await response.json());
    } catch { show('讀取失敗', '重試', load); return; }
    search();
    openTarget();
  }

  input.addEventListener('input', () => { if (list.children.length) search(); });
  input.form.addEventListener('submit', (event) => { event.preventDefault(); input.blur(); });
  addEventListener('hashchange', openTarget);
  load();
})();
