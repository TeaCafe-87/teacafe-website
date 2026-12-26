// Resident centre, /resident/<page>: a menu on the left, one section on the right. The server checks every request.
// A new section is one line in PAGES and one function that fills `box`; its address then works by itself.
(() => {
  'use strict';
  const root = document.querySelector('[data-resident]');
  if (!root) return;
  const { el, button, link, count, dateOf, say, getJson, openDialog, coverOf } = window.TeaUI; // ui.js
  const PAGES = {
    profile: ['個人資料', showProfile],
    content: ['我的內容', showContent],
    notifications: ['通知', showNotifications],
    orders: ['訂單', showOrders]
  };
  const ERRORS = {
    authentication_required: '登入已過期，請重新登入', membership_required: '請先加入 Discord', feature_paused: '目前暫停投稿',
    post_not_found: '這篇貼文已經不在了', post_not_rejected: '這篇貼文的狀態已經改變，請重新整理'
  };
  const menu = root.querySelector('nav');
  let auth;

  // Throws an Error whose message can be shown as it is.
  async function send(path, method, body) {
    let response;
    try { response = await fetch('/api/resident/' + path, { method, keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { throw new Error('連線中斷，請再試一次'); }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(ERRORS[result.error] || '沒有成功，請再試一次');
    return result;
  }
  const actionsOf = (...children) => el('div', 'cm-actions-end', ...children);
  const message = text => { const node = el('p', 'cm-message', text); node.setAttribute('role', 'status'); return node; };
  const loginButton = () => { const node = el('a', 'mc-button', '以 Discord 登入'); node.href = loginHref(); return node; }; // app.js
  const setUnread = unread => { auth.unread = unread; renderAccountMenu(); markCurrent(); }; // app.js: the red dot and the number under 我的
  // The menus of the top bar follow too, since switching sections loads no new page.
  const markCurrent = () => document.querySelectorAll('.rs-nav a, .topbar a[href^="/resident/"]').forEach(item => {
    if (item.pathname === location.pathname) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
  });

  /* ---------- The frame ---------- */
  function show() {
    const wanted = location.pathname.split('/')[2];
    const name = Object.hasOwn(PAGES, wanted) ? wanted : 'profile';
    if (name !== wanted) history.replaceState(null, '', '/resident/' + name);
    const [label, fill] = PAGES[name];
    document.title = `${label}｜TeaCafe 茶咖暖居`;
    markCurrent();
    // Each visit fills its own box, so a slow answer never lands in another section.
    const box = el('div', 'rs-box');
    root.querySelector('.rs-main').replaceChildren(el('h2', '', label), box);
    load(box, fill);
  }
  async function load(box, fill) {
    box.setAttribute('aria-busy', 'true');
    box.replaceChildren(message('讀取中…'));
    try { await fill(box); }
    catch (error) {
      if (error.status === 401) box.replaceChildren(message(ERRORS.authentication_required), loginButton());
      else box.replaceChildren(message('讀取失敗'), button('mc-button secondary', '重試', () => load(box, fill)));
    }
    box.setAttribute('aria-busy', 'false');
  }
  // Links between sections change only the right side.
  root.addEventListener('click', event => {
    const target = event.target.closest('a[href^="/resident/"]');
    if (!target || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (target.href !== location.href) history.pushState(null, '', target.href);
    show();
    if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ behavior: 'instant' });
  });
  addEventListener('popstate', show);

  // A list that grows by pages: `page(cursor)` answers { rows, next }.
  async function listInto(box, page, empty) {
    const first = await page(null);
    if (!first.rows.length) { box.replaceChildren(message(empty)); return; }
    const list = el('div', 'cm-list', ...first.rows);
    let next = first.next;
    const more = button('mc-button secondary', '載入更多', async () => {
      more.disabled = true;
      try {
        const data = await page(next);
        list.append(...data.rows);
        next = data.next;
        more.textContent = '載入更多';
        data.rows[0]?.querySelector('a, button')?.focus({ preventScroll: true });
      } catch { more.textContent = '載入失敗，再試一次'; }
      more.disabled = false;
      if (!next) more.parentElement.remove();
    });
    box.replaceChildren(list, ...(next ? [el('p', 'cm-more', more)] : []));
  }

  /* ---------- 個人資料 ---------- */
  async function showProfile(box) {
    const data = await getJson('/api/resident/profile');
    const photo = Object.assign(el('img', 'rs-photo'), { alt: '', width: 72, height: 72, src: auth.user.avatar_url || '/image/brand/teacafe-icon-192.png' });
    const facts = el('dl', 'rs-facts');
    const fact = (name, ...value) => facts.append(el('div', '', el('dt', '', name), el('dd', '', ...value)));
    if (data.is_member === false) {
      const join = Object.assign(el('a', 'mc-button secondary', '加入 Discord'), { href: DISCORD_INVITE, target: '_blank', rel: 'noopener noreferrer' }); // app.js
      fact('Discord 伺服器', el('p', '', '還沒加入。加入後重新登入，就能發文、留言和按讚。'), join);
    } else if (data.is_member) fact('加入 Discord 伺服器', data.joined_at ? dateOf({ created_at: data.joined_at }) : '已加入');
    if (data.first_login_at) fact('首次登入網站', dateOf({ created_at: data.first_login_at }));
    if (data.minecraft) {
      const head = Object.assign(el('img', 'rs-head'), { alt: '', width: 32, height: 32, src: `https://mc-heads.net/avatar/${encodeURIComponent(data.minecraft.uuid)}/64` });
      fact('Minecraft 帳號', el('span', 'rs-player', head, data.minecraft.name || ''));
    }
    const mail = Object.assign(el('a', 'text-link', SUPPORT_EMAIL), { href: 'mailto:' + SUPPORT_EMAIL });
    fact('刪除帳號與資料', '寄信到 ', mail);
    box.replaceChildren(
      el('div', 'rs-person', photo, el('div', '', el('b', '', authName(auth.user)), el('span', 'cm-meta', '@' + auth.user.username)), button('mc-button secondary', '登出', logout)),
      facts);
  }

  /* ---------- 我的內容 ---------- */
  const STATUS = { pending: '待審核', published: '已公開', rejected: '已退回' };
  const EMPTY = { pending: '沒有待審核的投稿', published: '還沒有公開的投稿', rejected: '沒有被退回的投稿' };
  async function showContent(box) {
    const wanted = new URLSearchParams(location.search).get('status');
    const status = Object.hasOwn(STATUS, wanted) ? wanted : null;
    const filter = el('div', 'cm-filter');
    filter.setAttribute('role', 'group');
    filter.setAttribute('aria-label', '狀態');
    for (const [key, label] of [[null, '全部'], ...Object.entries(STATUS)]) {
      const choice = link('/resident/content' + (key ? '?status=' + key : ''), label);
      if (key === status) choice.setAttribute('aria-current', 'true');
      filter.append(choice);
    }
    const list = el('div', 'rs-box');
    await listInto(list, async cursor => {
      const query = new URLSearchParams({ ...(status && { status }), ...(cursor && { cursor }) });
      const data = await getJson('/api/resident/posts?' + query);
      return { rows: data.posts.map(post => postRow(post, status)), next: data.next_cursor };
    }, EMPTY[status] || '還沒有投稿');
    if (list.querySelector('.cm-message') && status !== 'rejected') {
      list.append(el('div', 'rs-start', ...[['/forum', '到論壇發文'], ['/gallery', '到相冊投稿']].map(([href, text]) => Object.assign(el('a', 'mc-button secondary', text), { href }))));
    }
    box.replaceChildren(filter, list);
    if (location.hash) document.getElementById('post-' + location.hash.slice(1))?.scrollIntoView({ block: 'center' });
  }
  function postRow(post, filtered) {
    const live = post.status === 'published';
    const edit = post.status === 'rejected' ? button('mc-button secondary', '修改後重送', () => openEdit(post, replace)) : null;
    const remove = button('mc-button secondary', '刪除', () => openDelete(post, () => row.remove()));
    remove.setAttribute('aria-label', `刪除「${post.title}」`);
    const row = el('article', 'rs-post rise', el('div', 'rs-post-main',
      el('p', 'cm-meta', el('span', `rs-status is-${post.status}`, STATUS[post.status]), el('span', '', post.kind === 'forum' ? '論壇' : '相冊'), dateOf(post),
        ...(live ? [count('message', post.comment_count, '留言'), count('heart', post.like_count, '讚')] : [])),
      el('h3', '', live ? link(`/${post.kind}/${encodeURIComponent(post.id)}`, post.title) : post.title),
      post.reject_reason ? el('p', 'rs-reason', '退回原因：' + post.reject_reason) : null,
      el('div', 'rs-actions', edit, remove)), coverOf(post));
    row.id = 'post-' + post.id;
    function replace(changes) {
      if (filtered) row.remove();
      else row.replaceWith(postRow({ ...post, ...changes }, filtered));
    }
    return row;
  }
  function openEdit(post, done) {
    const title = Object.assign(el('input'), { required: true, maxLength: 100, value: post.title });
    const body = Object.assign(el('textarea'), { required: post.kind === 'forum', maxLength: 5000, rows: 8, value: post.body });
    const note = el('p', 'cm-note cm-problem');
    note.setAttribute('role', 'alert');
    const submit = el('button', 'mc-button', '重新送出');
    const form = el('form', '', post.reject_reason ? el('p', 'rs-reason', '退回原因：' + post.reject_reason) : null,
      el('label', '', '標題', title), el('label', '', post.kind === 'forum' ? '內容' : '說明', body), actionsOf(note, submit));
    const dialog = openDialog('修改後重送', form);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      submit.disabled = true;
      note.textContent = '';
      const text = { title: title.value.trim(), body: body.value.trim() };
      try {
        await send('posts', 'POST', { id: post.id, ...text });
        dialog.close();
        say('已送出，等待審核');
        done({ ...text, status: 'pending', reject_reason: null });
      } catch (error) { note.textContent = error.message; submit.disabled = false; }
    });
  }
  function openDelete(post, done) {
    const note = el('p', 'cm-note cm-problem');
    note.setAttribute('role', 'alert');
    const confirm = button('mc-button', '刪除', async () => {
      confirm.disabled = true;
      note.textContent = '';
      try {
        await send('posts', 'DELETE', { id: post.id });
        dialog.close();
        say('已刪除');
        done();
      } catch (error) { note.textContent = error.message; confirm.disabled = false; }
    });
    const dialog = openDialog(`刪除「${post.title}」`, el('p', '', '圖片、影片和留言會一起刪除，無法復原。'),
      actionsOf(note, button('mc-button secondary', '取消', () => dialog.close()), confirm));
  }

  /* ---------- 通知 ---------- */
  const SAY = {
    approved: item => `「${item.title}」已公開`,
    rejected: item => `「${item.title}」被退回`,
    comment: item => `「${item.title}」有 ${item.count} 則新留言`
  };
  async function showNotifications(box) {
    const list = el('div', 'rs-box');
    const readAll = button('ink-link', el('span', 'ink-mark', '全部標成已讀'), async () => {
      readAll.disabled = true;
      try {
        setUnread((await send('notifications', 'POST', { all: true })).unread);
        list.querySelectorAll('.is-unread').forEach(markRead);
        readAll.hidden = true;
      } catch (error) { say(error.message); readAll.disabled = false; }
    });
    let closed = false;
    await listInto(list, async cursor => {
      const data = await getJson('/api/resident/notifications' + (cursor ? '?' + new URLSearchParams({ cursor }) : ''));
      closed = !data.configured;
      if (!closed) setUnread(data.unread);
      return { rows: data.notifications.map(noticeRow), next: data.next_cursor };
    }, '沒有通知');
    if (closed) { box.replaceChildren(message('這裡還沒有開放')); return; }
    readAll.hidden = !auth.unread;
    box.replaceChildren(el('div', 'cm-filter', readAll), list);
  }
  function markRead(row) {
    row.classList.remove('is-unread');
    row.querySelector('.rs-dot')?.remove();
  }
  function noticeRow(item) {
    const open = link(item.href, (SAY[item.type] || (() => item.title))(item));
    const unread = !item.read_at;
    const dot = unread ? el('span', 'rs-dot', el('span', 'cm-hidden', '未讀')) : null;
    const row = el('article', `cm-row rise${unread ? ' is-unread' : ''}`, el('div', 'cm-row-main',
      el('h3', '', open), item.detail ? el('p', 'rs-reason', item.detail) : null, el('p', 'cm-meta', dateOf(item))), dot);
    // The request outlives the page (keepalive), so following the link is never held up.
    if (unread) open.addEventListener('click', () => {
      if (!row.classList.contains('is-unread')) return;
      markRead(row);
      send('notifications', 'POST', { id: item.id }).then(result => setUnread(result.unread)).catch(() => {});
    });
    return row;
  }

  /* ---------- 訂單 ---------- */
  const ORDER = { pending: '等待付款', paid: '已付款', delivering: '發放中', completed: '已完成', failed: '發放失敗', cancelled: '已取消', refunded: '已退款' };
  const ORDER_LOOK = { completed: ' is-published', failed: ' is-rejected' };
  const PAY = { card: '信用卡', store: '超商付款' };
  async function showOrders(box) {
    let closed = false;
    await listInto(box, async cursor => {
      const data = await getJson('/api/resident/orders' + (cursor ? '?' + new URLSearchParams({ cursor }) : ''));
      closed = !data.configured;
      return { rows: data.orders.map(orderRow), next: data.next_cursor };
    }, '還沒有訂單');
    if (closed) box.replaceChildren(message('這裡還沒有開放'));
    else if (box.querySelector('.cm-message')) box.append(Object.assign(el('a', 'mc-button secondary', '看季卡與贊助'), { href: '/plans' }));
  }
  function orderRow(order) {
    const facts = el('dl', 'rs-order');
    const fact = (name, value) => { if (value) facts.append(el('div', '', el('dt', '', name), el('dd', '', value))); };
    fact('金額', `NT$${order.amount}`);
    fact('付款方式', PAY[order.pay_method]);
    if (order.status === 'pending') {
      fact('繳費代碼', order.pay_code);
      fact('繳費期限', order.pay_deadline && new Date(order.pay_deadline).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'medium', timeStyle: 'short' }));
    }
    fact('Minecraft 玩家', order.minecraft_name);
    fact('訂單編號', order.id);
    fact('同意的條款', order.terms_version.replaceAll('-', '.') + ' 版');
    return el('article', 'rs-post rise', el('div', 'rs-post-main',
      el('p', 'cm-meta', el('span', 'rs-status' + (ORDER_LOOK[order.status] || ''), ORDER[order.status]), dateOf(order)),
      el('h3', '', order.plan === 'season' ? `季卡：${order.season_title}` : '贊助'), facts));
  }

  /* ---------- Start ---------- */
  window.TeaCafeAuth.ready.then(state => {
    auth = state;
    if (!auth.authenticated) { root.classList.add('is-signed-out'); root.querySelector('.rs-main').replaceChildren(loginButton()); return; }
    menu.replaceChildren(...Object.entries(PAGES).map(([name, [label]]) => link('/resident/' + name, label)));
    menu.hidden = false;
    show();
  });
})();
