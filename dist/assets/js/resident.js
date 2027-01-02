// Resident centre, /resident/<page>: a menu on the left, one section on the right. The server checks every request.
// A new section is one line in PAGES and one function that fills `box`; its address then works by itself.
(() => {
  'use strict';
  const root = document.querySelector('[data-resident]');
  if (!root) return;
  const { el, button, link, count, dateOf, say, getJson, openDialog, enlarge, coverOf, skeleton, done: succeed } = window.TeaUI; // ui.js
  const PAGES = {
    profile: ['個人資料', showProfile],
    content: ['我的內容', showContent],
    support: ['客服中心', showSupport],
    notifications: ['通知', showNotifications],
    orders: ['訂單', showOrders],
    game: ['遊戲資訊', showGame]
  };
  const ERRORS = {
    authentication_required: '登入已過期，請重新登入', membership_required: '請先加入 Discord', feature_paused: '目前暫停投稿',
    post_not_found: '這篇貼文已經不在了', post_not_rejected: '這篇貼文的狀態已經改變，請重新整理',
    ticket_not_found: '找不到這張客服單', open_ticket_exists: '你有另一張客服單還沒結案', ticket_closed: '這張客服單已結案，還需要協助請開新的客服單', ticket_rate_limited: '送出的次數太多，請晚點再試',
    approval_required: '加入未滿 3 天最多先發 3 則，管理員同意後就能繼續', files_too_large: '檔案合計不能超過 20 MB', too_many_files: '一次最多 9 張圖片或 1 支影片',
    unsupported_media_type: '有檔案的格式不支援',
    invalid_minecraft_name: '玩家名稱是 3 到 16 個英文字母、數字或底線', already_linked: '你已經綁定帳號了，請重新整理'
  };
  const menu = root.querySelector('nav');
  let auth, supportOpen;

  // Throws an Error whose message can be shown as it is.
  const send = (path, method, body) => request(path, { method, keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  async function request(path, options) {
    let response;
    try { response = await fetch('/api/resident/' + path, options); }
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
    // The help desk has its own picture at the foot of the page; the other sections share the cottage.
    document.querySelectorAll('[data-life]').forEach(scene => { scene.hidden = (scene.dataset.life === 'hut') !== (name === 'support'); });
    // Each visit fills its own box, so a slow answer never lands in another section.
    const box = el('div', 'rs-box');
    root.querySelector('.rs-main').replaceChildren(el('h2', '', label), box);
    load(box, fill);
  }
  async function load(box, fill) {
    box.setAttribute('aria-busy', 'true');
    box.replaceChildren(skeleton.rows(4));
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

  const joinButton = () => Object.assign(el('a', 'mc-button secondary', '加入 Discord'), { href: DISCORD_INVITE, target: '_blank', rel: 'noopener noreferrer' }); // app.js

  /* ---------- 個人資料 ---------- */
  async function showProfile(box) {
    const data = await getJson('/api/resident/profile');
    const photo = Object.assign(el('img', 'rs-photo'), { alt: '', width: 72, height: 72, src: auth.user.avatar_url || '/image/brand/teacafe-icon-192.png' });
    const facts = el('dl', 'rs-facts');
    const fact = (name, ...value) => facts.append(el('div', '', el('dt', '', name), el('dd', '', ...value)));
    if (data.is_member === false) {
      fact('Discord 伺服器', el('p', '', '還沒加入。加入後重新登入，就能發文、留言和按讚。'), joinButton());
    } else if (data.is_member) fact('加入 Discord 伺服器', data.joined_at ? dateOf({ created_at: data.joined_at }, true) : '已加入');
    if (data.first_login_at) fact('首次登入網站', dateOf({ created_at: data.first_login_at }, true));
    if (data.minecraft) {
      fact('Minecraft 帳號', player(data.minecraft.uuid, data.minecraft.name || ''));
    } else if (data.claimed_name !== null) fact('Minecraft ID', minecraftId(data.claimed_name));
    if (supportOpen && data.is_member !== false) fact('刪除帳號與資料', Object.assign(el('a', 'text-link', '開客服單'), { href: '/resident/support?new=delete' }));
    else fact('刪除帳號與資料', '寄信到 ', Object.assign(el('a', 'text-link', SUPPORT_EMAIL), { href: 'mailto:' + SUPPORT_EMAIL }));
    box.replaceChildren(
      el('div', 'rs-person', photo, el('div', '', el('b', '', authName(auth.user)), el('span', 'cm-meta', '@' + auth.user.username)), button('mc-button secondary', '登出', logout)),
      facts);
  }

  const player = (id, name) => el('span', 'rs-player',
    Object.assign(el('img', 'rs-head'), { alt: '', width: 32, height: 32, src: `https://mc-heads.net/avatar/${encodeURIComponent(id)}/64` }), name);
  // The name a member typed. Nobody has checked it, so it is always shown as 未驗證.
  function minecraftId(name) {
    const box = el('div', 'rs-mcid');
    const note = el('p', 'cm-note cm-problem');
    note.setAttribute('role', 'alert');
    async function save(value) {
      note.textContent = '';
      box.inert = true;
      try {
        name = (await send('profile', 'POST', { minecraft_name: value })).claimed_name;
        say(name ? '已儲存 Minecraft ID' : '已移除 Minecraft ID');
        box.inert = false;
        (name ? saved : edit)().focus();
      } catch (error) { box.inert = false; note.textContent = error.message; box.querySelector('input, button').focus(); }
    }
    function saved() {
      const change = button('mc-button secondary', '更改', () => edit().focus());
      box.replaceChildren(player(name, name), el('span', 'cm-meta', '未驗證'),
        el('div', 'rs-actions', change, button('mc-button secondary', '移除', () => save(''))), note);
      return change;
    }
    function edit() {
      const input = Object.assign(el('input'), { required: true, minLength: 3, maxLength: 16, pattern: '[A-Za-z0-9_]+', title: ERRORS.invalid_minecraft_name, value: name, autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
      input.setAttribute('aria-label', 'Java 版玩家名稱');
      input.placeholder = 'Java 版玩家名稱';
      const form = el('form', 'cm-comment-form', input, el('button', 'mc-button', '綁定'), name ? button('mc-button secondary', '取消', () => saved().focus()) : null);
      form.addEventListener('submit', event => { event.preventDefault(); save(input.value); });
      note.textContent = '';
      box.replaceChildren(form, note);
      return input;
    }
    (name ? saved : edit)();
    return box;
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
    const remove = button('ink-link cm-delete', el('span', 'ink-mark', '刪除'), () => openDelete(post, () => row.remove()));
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
        await succeed(submit, '已送出');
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

  /* ---------- 客服中心 ---------- */
  // /resident/support lists the tickets, ?new opens the form for a new one, ?ticket=<number> shows one.
  const CATEGORIES = { account: '帳號與登入', game: '遊戲問題', report: '檢舉', pass: '季卡與贊助', other: '其他' };
  const TICKET_STATUS = { waiting_staff: '等管理員回覆', waiting_member: '等你回覆', closed: '已結案' };
  const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'];
  const ticketMeta = ticket => el('p', 'cm-meta', el('span', `rs-status is-${ticket.status}`, TICKET_STATUS[ticket.status]), el('span', 'num', '#' + ticket.id), el('span', '', CATEGORIES[ticket.category]), dateOf({ created_at: ticket.updated_at }));
  const backToTickets = () => el('p', 'cm-back', link('/resident/support', '全部客服單'));

  async function showSupport(box) {
    const query = new URLSearchParams(location.search);
    if (query.has('ticket')) return showTicket(box, query.get('ticket'));
    const list = el('div', 'rs-box');
    let state, waiting = false;
    await listInto(list, async cursor => {
      state = await getJson('/api/resident/support' + (cursor ? '?' + new URLSearchParams({ cursor }) : ''));
      waiting ||= state.tickets.some(ticket => ticket.status !== 'closed');
      return { rows: state.tickets.map(ticket => el('article', 'cm-row rise', el('div', 'cm-row-main', el('h3', '', link('/resident/support?ticket=' + ticket.id, ticket.title)), ticketMeta(ticket)))), next: state.next_cursor };
    }, '還沒有客服單');
    let top;
    if (!state.configured || !state.open) top = message(state.note || '這裡還沒有開放');
    else if (!auth.is_member) top = el('div', 'rs-start', el('p', 'rs-reason', '加入 Discord 伺服器並重新登入後，就能開客服單。'), joinButton());
    else if (waiting) top = el('p', 'rs-reason', '目前的客服單結案後，才能再開新的。');
    else if (query.has('new')) { box.replaceChildren(backToTickets(), newTicketForm(query.get('new') === 'delete')); return; }
    else top = el('div', 'rs-start', Object.assign(el('a', 'mc-button', '開客服單'), { href: '/resident/support?new' }));
    box.replaceChildren(top, ...(state.tickets.length || (state.open && auth.is_member) ? [list] : []));
  }

  async function showTicket(box, id) {
    let data;
    try { data = await getJson('/api/resident/support?' + new URLSearchParams({ id })); }
    catch (error) {
      if (error.status !== 404) throw error;
      box.replaceChildren(backToTickets(), message(ERRORS.ticket_not_found));
      return;
    }
    if (!data.configured) { box.replaceChildren(message('這裡還沒有開放')); return; }
    const { ticket } = data;
    const refresh = () => showTicket(box, id).catch(() => load(box, showSupport));
    box.replaceChildren(backToTickets(), el('header', 'rs-ticket', el('h3', '', ticket.title), ticketMeta(ticket)),
      el('div', 'rs-talk', ...data.messages.map(messageRow)),
      ticket.status === 'closed' ? el('div', 'rs-start', el('p', 'rs-reason', ERRORS.ticket_closed), Object.assign(el('a', 'mc-button', '開客服單'), { href: '/resident/support?new' }))
        : data.open && auth.is_member ? messageForm({ fields: [], label: '回覆', submit: '送出', data: () => ({ ticket: ticket.id }), done: refresh }) : message(data.open ? ERRORS.membership_required : data.note || '目前暫停回覆'));
  }
  function messageRow(item) {
    const time = dateOf(item, true);
    time.textContent += ' ' + new Date(item.created_at).toLocaleTimeString('sv-SE', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit' });
    const files = item.files.map(file => {
      if (!file.url) return el('p', 'cm-note', '附件已過期刪除');
      if (file.type.startsWith('video/')) return Object.assign(el('video'), { controls: true, playsInline: true, preload: 'metadata', src: file.url });
      const open = button('cm-zoom', Object.assign(el('img'), { alt: '', loading: 'lazy', decoding: 'async', src: file.url }), () => enlarge(file.url, '附件圖片', open.firstChild));
      open.setAttribute('aria-label', '放大附件圖片');
      return open;
    });
    return el('article', 'rs-message' + (item.from_staff ? ' is-staff' : ''), el('p', 'cm-meta', el('b', '', item.from_staff ? '管理員' : '你'), time),
      item.body ? el('p', 'cm-text', item.body) : null, files.length ? el('div', 'rs-files', ...files) : null);
  }

  function newTicketForm(erase) {
    const category = el('select');
    category.append(...Object.entries(CATEGORIES).map(([key, label]) => new Option(label, key)));
    const title = Object.assign(el('input'), { required: true, maxLength: 100, value: erase ? '刪除帳號與資料' : '' });
    return messageForm({
      fields: [el('label', '', '分類', category), el('label', '', '標題', title)], label: '內容', submit: '送出',
      data: () => ({ category: category.value, title: title.value }),
      done: result => {
        say('已送出，管理員回覆時會通知你');
        history.replaceState(null, '', '/resident/support?ticket=' + result.id);
        show();
      }
    });
  }
  // Words and files, sent as one message. What was typed stays when sending fails.
  function messageForm({ fields, label, submit, data, done }) {
    let files = []; // { file, node }
    const body = Object.assign(el('textarea'), { maxLength: 5000, rows: 6, required: Boolean(fields.length) });
    const picker = Object.assign(el('input'), { type: 'file', multiple: true, accept: TYPES.join(','), hidden: true });
    const pick = button('mc-button secondary', '加入圖片或影片', () => picker.click());
    const previews = el('div', 'cm-previews');
    const note = el('p', 'cm-note cm-problem');
    note.setAttribute('role', 'alert');
    const go = el('button', 'mc-button', submit);
    const form = el('form', 'cm-comment-form rs-form', ...fields, el('label', '', label, body),
      el('div', 'cm-pick', pick, picker, el('p', 'cm-note', '最多 9 張圖片或 1 支影片，合計 20 MB')), previews, note, actionsOf(go));
    picker.addEventListener('change', () => {
      note.textContent = '';
      for (const file of picker.files) {
        const all = [...files.map(item => item.file), file];
        if (!TYPES.includes(file.type) || !file.size) note.textContent = `「${file.name}」不是能上傳的格式（JPG、PNG、WebP、GIF、MP4、WebM）`;
        else if (all.length > (all.some(one => one.type.startsWith('video/')) ? 1 : 9)) note.textContent = ERRORS.too_many_files;
        else if (all.reduce((sum, one) => sum + one.size, 0) > 20 * 1024 * 1024) note.textContent = ERRORS.files_too_large;
        else {
          const url = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
          const remove = button('cm-remove', '×', () => {
            files = files.filter(other => other !== item);
            item.node.remove();
            if (url) URL.revokeObjectURL(url);
          });
          remove.setAttribute('aria-label', `移除 ${file.name}`);
          const item = { file, node: el('div', 'cm-preview', url ? Object.assign(el('img'), { src: url, alt: '' }) : null, el('span', '', file.name), remove) };
          files.push(item);
          previews.append(item.node);
        }
      }
      picker.value = '';
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!body.value.trim() && (fields.length || !files.length)) { body.focus(); return; }
      const sent = new FormData();
      for (const [key, value] of Object.entries({ ...data(), body: body.value })) sent.set(key, value);
      for (const { file } of files) sent.append('media', file);
      note.textContent = '';
      form.inert = true; // nothing may change while it is being sent
      go.textContent = '送出中…';
      try {
        const result = await request('support', { method: 'POST', body: sent });
        await succeed(go, '已送出');
        done(result);
      }
      catch (error) { note.textContent = error.message; form.inert = false; go.textContent = submit; }
    });
    return form;
  }

  /* ---------- 通知 ---------- */
  const SAY = {
    approved: item => `「${item.title}」已公開`,
    rejected: item => `「${item.title}」被退回`,
    comment: item => `「${item.title}」有 ${item.count} 則新留言`,
    ticket: item => `客服單「${item.title}」有 ${item.count} 則新回覆`,
    ticket_closed: item => `客服單「${item.title}」已結案`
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
    fact('金額', `NT$${order.amount}${order.fee ? `（含超商手續費 NT$${order.fee}）` : ''}`);
    fact('付款方式', PAY[order.pay_method]);
    if (order.status === 'pending') {
      fact('繳費代碼', order.pay_code);
      fact('繳費期限', order.pay_deadline && new Date(order.pay_deadline).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'medium', timeStyle: 'short' }));
    }
    fact('Minecraft 玩家', order.minecraft_name);
    fact('訂單編號', order.id);
    fact('同意的條款', order.terms_version.replaceAll('-', '.') + ' 版');
    return el('article', 'rs-post rise', el('div', 'rs-post-main',
      el('p', 'cm-meta', el('span', 'rs-status' + (ORDER_LOOK[order.status] || ''), ORDER[order.status]), dateOf(order, true)),
      el('h3', '', order.plan === 'season' ? `季卡：${order.season_title}` : '贊助'), facts));
  }

  /* ---------- 遊戲資訊 ---------- */
  // What the server plugin last reported (/api/bridge/sync). A number it did not send has no row.
  async function showGame(box) {
    const data = await getJson('/api/resident/game');
    if (!data.configured) { box.replaceChildren(message('這裡還沒有開放')); return; }
    if (!data.minecraft) { box.replaceChildren(message('你的 Minecraft 帳號還沒有驗證，驗證後這裡會顯示遊戲資料')); return; }
    if (!data.stats) { box.replaceChildren(message('進入伺服器一次後，資料就會出現')); return; }
    const { beans, pass, playtime_minutes: minutes } = data.stats;
    const number = value => value.toLocaleString('zh-TW');
    const facts = el('dl', 'rs-facts');
    const fact = (name, ...value) => facts.append(el('div', '', el('dt', '', name), el('dd', '', ...value)));
    fact('Minecraft 帳號', player(data.minecraft.uuid, data.minecraft.name || ''));
    if (beans !== undefined) fact('咖豆', number(beans));
    if (pass) {
      const bar = Object.assign(el('progress', 'rs-pass'), { max: pass.xp_needed || 1, value: pass.xp_needed ? pass.xp : 1 });
      bar.setAttribute('aria-label', '升級進度');
      fact('通行證', `${pass.season}，等級 ${number(pass.level)}`, bar,
        ...(pass.xp_needed ? [el('span', 'cm-meta', `${number(pass.xp)} / ${number(pass.xp_needed)} 經驗`)] : []));
    }
    if (minutes !== undefined) fact('遊玩時數', `${number(Math.floor(minutes / 60))} 小時 ${minutes % 60} 分`);
    const time = new Date(data.synced_at).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'medium', timeStyle: 'short' });
    fact('最後同步', time);
    const old = Date.now() - Date.parse(data.synced_at) > 86400000;
    box.replaceChildren(...(old ? [el('p', 'rs-reason', `伺服器超過一天沒有更新，以下是 ${time} 的資料。`)] : []), facts);
  }

  /* ---------- Start ---------- */
  // 遊戲資訊 joins this menu and SITE_NAV (app.js) once the plugin reports; until then only its address works.
  // 客服中心 joins the menu once it is open (/admin, 功能開關); officials always see it.
  const features = fetch('/api/site-features').then(response => response.json()).catch(() => ({}));
  window.TeaCafeAuth.ready.then(async state => {
    auth = state;
    if (!auth.authenticated) { root.classList.add('is-signed-out'); root.querySelector('.rs-main').replaceChildren(el('p', 'rs-reason', '登入後可以查看個人資料、通知和訂單，管理自己的貼文，也能聯絡客服。'), loginButton()); return; }
    supportOpen = auth.is_official || (await features).features?.support?.enabled === true;
    menu.replaceChildren(...Object.entries(PAGES).filter(([name]) => name !== 'game' && (name !== 'support' || supportOpen)).map(([name, [label]]) => link('/resident/' + name, label)));
    menu.hidden = false;
    show();
  });
})();
