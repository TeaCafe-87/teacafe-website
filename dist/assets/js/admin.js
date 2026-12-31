// /admin: the menu (one section at a time), posts to review, reports, members, orders and supporters.
// Loaded before the other admin-*.js files, which use window.TeaAdmin.
(() => {
  'use strict';
  const { el, button, say, openDialog, enlarge, skeleton, done } = window.TeaUI; // ui.js
  const $ = selector => document.querySelector(selector);
  const gate = $('[data-moderation-gate]');
  const workspace = $('[data-moderation-workspace]');
  const feed = $('[data-moderation-posts]');
  const count = $('[data-moderation-count]');
  const form = $('[data-official-form]');
  const filesStatus = $('[data-official-files]');
  const memberList = $('[data-member-list]');
  const memberCount = $('[data-member-count]');
  const memberSearch = $('[data-member-search]');
  const memberMore = $('[data-member-more]');
  const supporterForm = $('[data-supporter-form]');
  const supporterList = $('[data-supporter-list]');
  const supporterMessage = $('[data-supporter-message]');
  let memberPage = 0;
  const todayTaipei = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const categoryName = { gallery: '玩家相冊', general: '閒聊交流', help: '新手提問', guide: '玩法心得', trade: '交易招募', suggestions: '玩法建議' };

  // Grey shapes until each section has its answer; whatever the section writes there replaces them.
  document.querySelectorAll('[data-wait]').forEach(status => status.append(skeleton.rows(3)));

  /* ---------- Shared with the other admin files ---------- */
  const when = value => {
    const time = el('time', 'cm-date', new Date(value).toLocaleString('sv-SE', { timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'short' }).replaceAll('-', '.'));
    time.dateTime = value;
    return time;
  };
  const stateOf = (text, tone = '') => el('span', 'adm-state ' + tone, text);
  // One line of a list: a title, small facts under it, and what can be done with it.
  const row = (title, facts, ...actions) => el('article', 'adm-row',
    el('div', 'adm-row-main', el('h3', '', title), el('p', 'cm-meta', ...facts.filter(Boolean).map(fact => typeof fact === 'string' ? el('span', '', fact) : fact))),
    ...actions);
  // The number beside a menu item: work that is waiting. On a phone the closed menu shows the sum.
  const setCount = (section, value) => {
    $(`[data-count="${section}"]`).textContent = value || '';
    $('[data-count-all]').textContent = [...document.querySelectorAll('[data-count]')].reduce((sum, item) => sum + (parseInt(item.textContent, 10) || 0), 0) || '';
  };
  // Asks in the site's own dialog. Answers the text (or '' when there is no `label`), or null when it is closed.
  function ask(title, { label, value = '', optional = false, maxLength = 200, note, action }) {
    return new Promise(resolve => {
      let answer = null;
      const input = label ? Object.assign(el('input'), { value, maxLength, required: !optional, autofocus: true }) : null;
      const asking = el('form', '', input && el('label', '', label, input), el('div', 'cm-actions-end', el('button', 'mc-button', action)));
      const dialog = openDialog(title, ...(note ? [el('p', '', note)] : []), asking);
      asking.addEventListener('submit', event => {
        event.preventDefault();
        if (input) { input.value = input.value.trim(); if (!asking.reportValidity()) return; }
        answer = input ? input.value : '';
        dialog.close();
      });
      dialog.addEventListener('close', () => resolve(answer));
    });
  }
  window.TeaAdmin = { ask, row, setCount, stateOf, when };

  /* ---------- Menu ---------- */
  const menu = $('.adm-nav');
  const toggle = $('.adm-nav-toggle');
  // Not ids: the browser would scroll to them by itself, and the page always shows one section from its top.
  const sections = [...document.querySelectorAll('[data-section]')];
  const openMenu = open => { menu.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', String(open)); };
  function showSection() {
    // The link in the Discord notice about a ticket carries no section (admin-tickets.js opens it).
    const wanted = location.hash.slice(1) || (new URLSearchParams(location.search).has('ticket') ? 'tickets' : '');
    const current = sections.find(section => section.dataset.section === wanted) || sections[0];
    for (const section of sections) section.hidden = section !== current;
    for (const item of menu.querySelectorAll('a')) {
      if (item.hash === '#' + current.dataset.section) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
    }
    const name = current.querySelector('h2').textContent;
    document.title = `${name}｜管理後台｜TeaCafe 茶咖暖居`;
    if (workspace.getBoundingClientRect().top < 0) workspace.scrollIntoView();
  }
  toggle.addEventListener('click', () => openMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', event => { if (event.target.closest('a')) openMenu(false); });
  addEventListener('hashchange', showSection);
  // A menu taller than the window scrolls with the page until its end is in view, and stays there (admin.css).
  new ResizeObserver(() => menu.style.setProperty('--h', menu.offsetHeight + 'px')).observe(menu);
  showSection();

  /* ---------- Posts to review, and reports ---------- */
  async function decide(id, decision, control) {
    const reason = decision === 'reject' ? await ask('退回這篇投稿', { label: '退回原因（玩家會看到）', action: '退回' }) : '';
    if (reason === null) return;
    control.disabled = true;
    try {
      const response = await fetch('/api/community/moderation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ postId: id, decision, reason }) });
      if (!response.ok) throw new Error();
      say(decision === 'approve' ? '貼文已公開' : '貼文已退回');
      await loadQueue();
      $('[data-decided-refresh]').click(); // the post moves to 最近處理的投稿 (admin-featured.js)
    } catch { say('操作失敗，請重新整理後再試。'); control.disabled = false; }
  }

  async function settle(id, decision, control) {
    const reason = decision === 'hide' ? await ask('隱藏這篇貼文', { label: '隱藏原因（玩家會看到）', action: '隱藏' }) : '';
    if (reason === null) return;
    control.disabled = true;
    try {
      const response = await fetch('/api/community/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ postId: id, decision, reason }) });
      if (!response.ok) throw new Error();
      say(decision === 'restore' ? '貼文維持公開，檢舉已結案' : '貼文已隱藏，檢舉已結案');
      await loadReports();
    } catch { say('操作失敗，請重新整理後再試。'); control.disabled = false; }
  }

  const avatarOf = src => Object.assign(el('img', 'cm-avatar'), { alt: '', width: 40, height: 40, loading: 'lazy', src: src || '/image/brand/teacafe-icon-192.png' });
  function fileOf(item, title) {
    if (item.type.startsWith('video/')) {
      return Object.assign(el('video'), { src: item.url, controls: true, preload: item.thumb_url ? 'none' : 'metadata', ...(item.thumb_url && { poster: item.thumb_url }) });
    }
    const image = Object.assign(el('img'), { src: item.thumb_url || item.url, alt: title, loading: 'lazy' });
    const zoom = button('cm-zoom', image, () => enlarge(item.url, title, image));
    zoom.setAttribute('aria-label', '放大圖片');
    return zoom;
  }
  function renderPost(post) {
    const [keep, refuse, run] = post.reports
      ? [post.held ? '恢復公開' : '維持公開', post.held ? '維持隱藏' : '隱藏貼文', settle]
      : ['核准公開', '退回', decide];
    const approve = button('mc-button', keep, () => run(post.id, post.reports ? 'restore' : 'approve', approve));
    const reject = button('mc-button secondary', refuse, () => run(post.id, post.reports ? 'hide' : 'reject', reject));
    return el('article', 'adm-post',
      el('header', 'cm-author', avatarOf(post.author_avatar_url), el('div', '', el('b', '', post.author_name || post.author_username || '玩家'),
        el('p', 'cm-meta', when(post.created_at), el('span', '', post.kind === 'gallery' ? '玩家相冊' : categoryName[post.category] || post.category), post.held ? stateOf('已先隱藏', 'is-waiting') : null))),
      el('h3', '', post.title),
      post.body ? el('p', 'cm-text', post.body) : null,
      post.media?.length ? el('div', 'adm-files', ...post.media.map(item => fileOf(item, post.title))) : null,
      post.reports ? el('ul', 'adm-reports', ...post.reports.map(report => el('li', '', el('p', 'cm-meta', el('b', '', report.reporter_name), when(report.created_at)), el('p', 'cm-text', report.reason)))) : null,
      el('div', 'adm-actions', approve, reject));
  }

  async function loadQueue() {
    try {
      const response = await fetch('/api/community/moderation', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const posts = Array.isArray(data.posts) ? data.posts : [];
      count.textContent = !posts.length ? '目前沒有待審貼文。' : data.has_more ? `先顯示最早的 ${posts.length} 篇，處理完再重新整理看其他貼文。` : '';
      setCount('review', data.has_more ? `${posts.length}+` : posts.length);
      feed.replaceChildren(...posts.map(renderPost));
    } catch { count.textContent = '待審貼文無法讀取，請按「重新整理」重試。'; }
  }

  async function loadReports() {
    const status = $('[data-reports-status]');
    try {
      const response = await fetch('/api/community/reports', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error();
      const { posts } = await response.json();
      status.textContent = posts.length ? '' : '目前沒有檢舉。';
      setCount('reports', posts.length);
      $('[data-reports-list]').replaceChildren(...posts.map(renderPost));
    } catch { status.textContent = '檢舉清單無法讀取，請確認資料庫已更新，再按「重新整理」。'; }
  }

  /* ---------- Orders ---------- */
  const ORDER = { pending: '等待付款', paid: '已付款', delivering: '發放中', completed: '已完成', failed: '發放失敗', cancelled: '已取消', refunded: '已退款' };
  const ORDER_TONE = { pending: 'is-waiting', failed: 'is-waiting', paid: 'is-ok', delivering: 'is-ok', completed: 'is-ok' };
  async function loadOrders() {
    const status = $('[data-orders-status]');
    try {
      const response = await fetch('/api/admin/orders', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error();
      const { orders } = await response.json();
      status.textContent = orders.length ? `最近 ${orders.length} 筆訂單` : '目前沒有訂單。';
      $('[data-orders-list]').replaceChildren(...orders.map(order => {
        const cancel = order.is_test && order.status === 'pending' ? button('mc-button secondary', '取消', async () => {
          cancel.disabled = true;
          try {
            const result = await fetch('/api/admin/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: order.id }) });
            if (!result.ok) throw new Error();
            await loadOrders();
          } catch { say('取消失敗，請重新整理後再試。'); cancel.disabled = false; }
        }) : null;
        return row(order.plan === 'season' ? `季卡：${order.season_title}` : '贊助', [
          stateOf(ORDER[order.status], ORDER_TONE[order.status]), order.is_test ? '測試' : '', `NT$${order.amount}${order.fee ? `（含超商手續費 NT$${order.fee}）` : ''}`,
          order.pay_method === 'card' ? '信用卡' : '超商付款', order.member_name, order.minecraft_name, when(order.created_at), el('span', 'adm-id', order.id)
        ], cancel);
      }));
    } catch { status.textContent = '訂單無法讀取，請確認資料庫已更新，再按「重新整理」。'; }
  }

  /* ---------- Members ---------- */
  function renderMember(member) {
    const view = button('mc-button secondary', '查看文章', () => togglePosts(member, card, view));
    view.setAttribute('aria-expanded', 'false');
    const card = row(member.global_name || member.username, [
      `@${member.username}`, el('span', 'adm-id', member.discord_id), member.minecraft_name ? `Minecraft：${member.minecraft_name}` : '',
      member.login_count ? el('span', '', '最近登入 ', when(member.last_login_at)) : '尚無新登入紀錄',
      `貼文 ${member.post_count} 篇`, member.pending_count ? stateOf(`待審 ${member.pending_count} 篇`, 'is-waiting') : ''
    ], view);
    card.prepend(avatarOf(member.avatar_url));
    return card;
  }

  async function loadMembers(reset = false) {
    if (reset) { memberPage = 0; memberList.replaceChildren(); }
    const url = new URL('/api/admin/members', location.origin);
    url.searchParams.set('q', memberSearch.value.trim()); url.searchParams.set('page', String(memberPage));
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const members = Array.isArray(data.members) ? data.members : [];
      memberList.append(...members.map(renderMember));
      const shown = memberList.querySelectorAll(':scope > .adm-row').length;
      memberCount.textContent = shown ? `顯示 ${shown} 位成員` : '找不到符合條件的成員。';
      memberPage = data.next_page;
      memberMore.hidden = memberPage === null;
    } catch { memberCount.textContent = '成員資料無法讀取，請確認 D1 遷移或按「重新整理」重試。'; memberMore.hidden = true; }
  }

  function renderAuthorPost(post) {
    const [label, tone] = { published: ['已公開', 'is-ok'], pending: ['待審', 'is-waiting'], hidden: ['已退回', ''] }[post.status] || [post.status, ''];
    const link = post.status === 'published' ? ['查看公開貼文', `/${post.kind === 'gallery' ? 'gallery' : 'forum'}/${encodeURIComponent(post.id)}`]
      : post.status === 'pending' ? ['前往審核', '#review'] : null;
    const card = row(post.title, [stateOf(label, tone), post.kind === 'gallery' ? '玩家相冊' : '論壇', when(post.created_at), post.media_count ? `${post.media_count} 個附件` : ''],
      link && Object.assign(el('a', 'text-link', link[0]), { href: link[1] }));
    if (post.body) card.firstChild.append(el('p', 'cm-text', post.body.length > 280 ? `${post.body.slice(0, 280)}…` : post.body));
    return card;
  }

  // A member's posts open right under their line; pressing again closes them.
  async function togglePosts(member, card, view) {
    if (view.getAttribute('aria-expanded') === 'true') { card.nextElementSibling.remove(); view.setAttribute('aria-expanded', 'false'); return; }
    const box = el('div', 'adm-member-posts');
    let page = 0;
    card.after(box);
    view.setAttribute('aria-expanded', 'true');
    async function load() {
      const url = new URL('/api/admin/posts', location.origin);
      url.searchParams.set('author', member.discord_id); url.searchParams.set('page', String(page));
      let data;
      try {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error();
        data = await response.json();
      } catch { box.append(el('p', 'adm-status', '文章無法讀取，請稍後再試。')); return; }
      const posts = Array.isArray(data.posts) ? data.posts : [];
      box.append(...posts.map(renderAuthorPost));
      if (!box.children.length) box.append(el('p', 'adm-status', '這位成員還沒有發文。'));
      page = data.next_page;
      if (page === null) return;
      const more = button('mc-button secondary', '載入更多文章', () => { more.remove(); load(); });
      box.append(more);
    }
    load();
  }

  let searchTimer;
  memberSearch.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => loadMembers(true), 250); });
  memberMore.addEventListener('click', () => loadMembers());
  $('[data-moderation-refresh]').addEventListener('click', loadQueue);
  $('[data-reports-refresh]').addEventListener('click', loadReports);
  $('[data-orders-refresh]').addEventListener('click', loadOrders);
  $('[data-member-refresh]').addEventListener('click', () => loadMembers(true));
  $('[data-supporter-refresh]').addEventListener('click', loadSupporters);

  /* ---------- Supporters ---------- */
  async function loadSupporters() {
    try {
      const response = await fetch('/api/admin/supporters', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const { supporters = [] } = await response.json();
      supporterMessage.textContent = supporters.length ? '' : '目前還沒有公開的支持者。';
      supporterList.replaceChildren(...supporters.map(person => {
        const remove = button('mc-button secondary', '移除', async () => {
          if (await ask(`從感謝名單移除 ${person.player_name}？`, { action: '移除' }) === null) return;
          remove.disabled = true;
          try {
            const result = await fetch('/api/admin/supporters', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: person.id }) });
            if (!result.ok) throw new Error();
            await loadSupporters();
            say('已從名單移除');
          } catch { supporterMessage.textContent = '移除失敗，請稍後重試。'; remove.disabled = false; }
        });
        return row(person.player_name, [el('span', 'cm-date', person.supported_at.replaceAll('-', '.')), person.note], remove);
      }));
    } catch { supporterMessage.textContent = '名單無法讀取，請確認 D1 遷移或按「重新整理」重試。'; }
  }
  supporterForm.elements.supported_at.value = todayTaipei();
  supporterForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = supporterForm.querySelector('[type="submit"]'); submit.disabled = true;
    try {
      const body = Object.fromEntries(new FormData(supporterForm));
      const response = await fetch('/api/admin/supporters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error();
      supporterForm.reset();
      supporterForm.elements.supported_at.value = todayTaipei();
      await loadSupporters();
      say('已加入感謝名單');
    } catch { supporterMessage.textContent = '新增失敗，請確認資料與 D1 migration。'; }
    finally { submit.disabled = false; }
  });

  /* ---------- Official posts ---------- */
  const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'];
  form.elements.media.addEventListener('change', () => {
    const files = [...form.elements.media.files];
    const size = files.reduce((sum, file) => sum + file.size, 0);
    const invalid = files.find(file => !TYPES.includes(file.type) || !file.size);
    filesStatus.textContent = !files.length ? '' : `${files.length} / 30 個檔案，${(size / 1048576).toFixed(2)} / 20 MB${files.length > 30 ? '，已超過件數上限' : size > 20 * 1048576 ? '，已超過大小限制，請移除或壓縮檔案' : invalid ? `，「${invalid.name}」格式不支援或檔案為空` : ''}`;
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const files = [...form.elements.media.files];
    const size = files.reduce((sum, file) => sum + file.size, 0);
    if (files.length > 30) { filesStatus.textContent = '每篇最多可附上 30 個檔案。'; return; }
    if (size > 20 * 1048576) { filesStatus.textContent = '附件總大小超過 20 MB。'; return; }
    if (files.some(file => !TYPES.includes(file.type) || !file.size)) { filesStatus.textContent = '附件格式不支援或檔案為空。'; return; }
    const submit = form.querySelector('[type=submit]'); submit.disabled = true;
    const data = new FormData(form); data.set('kind', 'forum'); data.set('category', 'official');
    try {
      const response = await fetch('/api/community/posts', { method: 'POST', body: data });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error === 'post_rate_limited' ? '請稍等 30 秒再發文。' : '發布失敗，請稍後再試。');
      form.reset(); filesStatus.textContent = '';
      await done(submit, '已發布');
      submit.classList.remove('is-done');
      submit.textContent = '發布官方貼文';
    } catch (error) { filesStatus.textContent = error.message; }
    finally { submit.disabled = false; }
  });

  (async () => {
    const state = await window.TeaCafeAuth.ready;
    if (!state.is_official) {
      gate.replaceChildren(el('p', 'cm-message', '這裡只開放官方帳號使用。'));
      if (!state.authenticated) gate.append(Object.assign(el('a', 'mc-button', '以 Discord 登入'), { href: loginHref() })); // app.js
      return;
    }
    gate.hidden = true; workspace.hidden = false; showSection();
    await Promise.all([loadQueue(), loadReports(), loadMembers(true), loadOrders(), loadSupporters()]);
  })();
})();
