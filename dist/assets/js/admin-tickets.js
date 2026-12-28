// Support tickets in /admin: the list, one conversation, answering, closing, and letting a new member go on.
(() => {
  'use strict';
  const { el, button, say, getJson } = window.TeaUI; // ui.js
  const $ = selector => document.querySelector(selector);
  const CATEGORIES = { account: '帳號與登入', game: '遊戲問題', report: '檢舉', pass: '季卡與贊助', other: '其他' };
  const STATUS = { waiting_staff: '等管理員回覆', waiting_member: '等玩家回覆', closed: '已結案' };
  const ERRORS = {
    open_ticket_exists: '這位玩家有另一張客服單還沒結案，不能重開這張。', too_many_files: '一次最多 9 張圖片或 1 支影片。',
    files_too_large: '附件合計不能超過 20 MB。', unsupported_media_type: '有附件的格式不支援。'
  };
  const filter = $('[data-tickets-filter]'), status = $('[data-tickets-status]'), list = $('[data-tickets-list]');
  const more = $('[data-tickets-more]'), view = $('[data-ticket-view]');
  const time = value => new Date(value).toLocaleString('zh-TW');
  let next = null, latest = 0;

  async function load(reset = true) {
    const mine = ++latest; // only the newest request may fill the list
    more.disabled = true;
    try {
      const data = await getJson('/api/admin/tickets?' + new URLSearchParams({ status: filter.value, ...(!reset && { cursor: next }) }));
      if (mine !== latest) return;
      if (reset) list.replaceChildren();
      list.append(...data.tickets.map(row));
      next = data.next_cursor;
      more.hidden = !next;
      $('[data-tickets-discord]').textContent = data.discord_ready ? '新客服單會通知 Discord。' : 'Discord 通知還沒設定，新客服單只會出現在這裡。';
      status.textContent = list.children.length ? '' : '沒有這個狀態的客服單。';
    } catch { if (mine === latest) status.textContent = '客服單無法讀取，請確認資料庫已更新，再按「重新整理」。'; }
    more.disabled = false;
  }
  const row = ticket => el('article', 'admin-content-row', el('div', '', el('strong', '', `#${ticket.id} ${ticket.title}`),
    el('small', '', `${CATEGORIES[ticket.category]} · ${ticket.member_name || ticket.member_username} · ${time(ticket.updated_at)}`)), button('mc-button', '查看', () => open(ticket.id)));

  async function post(id, fields, form = new FormData()) {
    form.set('ticket', id);
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    const response = await fetch('/api/admin/tickets', { method: 'POST', body: form });
    if (!response.ok) throw new Error(ERRORS[(await response.json().catch(() => ({}))).error] || '操作失敗，請再試一次。');
  }

  async function open(id) {
    let data;
    try { data = await getJson('/api/admin/tickets?' + new URLSearchParams({ id })); }
    catch (error) { say(error.status === 404 ? '找不到這張客服單。' : '客服單無法讀取，請再試一次。'); return; }
    const { ticket, messages } = data;
    // One action at a time; afterwards the ticket and the list show what the server now has.
    const act = async (control, done, ...send) => {
      control.disabled = true;
      try { await post(id, ...send); } catch (error) { say(error.message); control.disabled = false; return; }
      say(done);
      load();
      open(id);
    };
    const reply = el('textarea');
    Object.assign(reply, { name: 'body', maxLength: 5000, rows: 5 });
    const files = Object.assign(el('input'), { type: 'file', name: 'media', multiple: true, accept: 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm' });
    const submit = el('button', 'mc-button green', ticket.status === 'closed' ? '重開並回覆' : '回覆');
    const form = el('form', 'moderation-form', el('label', '', '回覆', reply), el('label', '', '附件（最多 9 張圖片或 1 支影片，合計 20 MB）', files), submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!reply.value.trim() && !files.files.length) { reply.focus(); return; }
      act(submit, '已回覆', {}, new FormData(form));
    });
    const close = ticket.status === 'closed' ? null : button('mc-button reject', '結案', () => act(close, '已結案', { close: '1' }));
    const approve = data.needs_approval ? button('mc-button', '同意繼續發言', () => act(approve, '已同意', { approve: '1' })) : null;
    view.replaceChildren(el('article', 'community-post',
      el('header', 'post-head', el('div', 'post-head-main', el('strong', '', ticket.member_name || ticket.member_username),
        el('small', '', `@${ticket.member_username} · Discord ID ${ticket.member_id}`), el('h3', 'post-title', `#${ticket.id} ${ticket.title}`),
        el('small', '', `${CATEGORIES[ticket.category]} · ${STATUS[ticket.status]}`))),
      ...messages.map(messageOf),
      approve ? el('div', 'post-content', el('p', '', '這位玩家加入未滿 3 天，已經發了 3 則，需要你同意才能繼續。')) : null,
      el('div', 'post-content', form), el('div', 'moderation-actions', approve, close, button('mc-button', '關閉畫面', () => { view.hidden = true; view.replaceChildren(); }))));
    view.hidden = false;
    view.scrollIntoView({ block: 'start' });
  }
  function messageOf(item) {
    const files = item.files.map(file => {
      if (!file.url) return el('p', '', '附件已過期刪除');
      if (file.type.startsWith('video/')) return Object.assign(el('video'), { controls: true, preload: 'metadata', src: file.url });
      return Object.assign(el('a', 'moderation-image', Object.assign(el('img'), { src: file.url, alt: '附件圖片', loading: 'lazy' })), { href: file.url, target: '_blank', rel: 'noopener' });
    });
    return el('div', 'post-content', el('strong', '', `${item.author_name}${item.from_staff ? '（管理員）' : ''}`), ' ', el('small', '', time(item.created_at)),
      item.body ? el('p', '', item.body) : null, files.length ? el('div', 'moderation-media', ...files) : null);
  }

  filter.addEventListener('change', () => load());
  $('[data-tickets-refresh]').addEventListener('click', () => load());
  more.addEventListener('click', () => load(false));
  window.TeaCafeAuth.ready.then(state => {
    if (!state.is_official) return;
    load();
    const asked = new URLSearchParams(location.search).get('ticket'); // the link in the Discord notice
    if (asked) open(asked);
  });
})();
