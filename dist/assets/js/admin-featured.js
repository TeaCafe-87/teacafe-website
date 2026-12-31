/* Admin: home featured wall, feature switches, and recent moderation decisions. */
(() => {
  'use strict';
  const { el, button, say } = window.TeaUI; // ui.js
  const { ask, row, stateOf, when } = window.TeaAdmin; // admin.js
  const $ = (selector) => document.querySelector(selector);
  const FEATURE_NAMES = { forum: '玩家論壇', gallery: '玩家相冊', wiki: '伺服器 Wiki', market: '月映茶行', featured: '首頁精選牆', support: '客服中心' };

  /* ---------- Featured wall manager ---------- */
  const featuredList = $('[data-featured-list]');
  const featuredStatus = $('[data-featured-status]');
  const pickGrid = $('[data-featured-pick]');
  const pickStatus = $('[data-featured-pick-status]');
  const pickMore = $('[data-featured-pick-more]');
  const pickDetails = $('[data-featured-pick-details]');
  let featuredIds = new Set();
  let pickCursor = null;
  let pickLoaded = false;

  async function act(body) {
    const response = await fetch('/api/admin/featured', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!response.ok) throw new Error('featured_action');
    return response.json();
  }

  const photoOf = (src, words, broken, ...actions) => el('figure', 'adm-photo',
    el('span', 'cm-frame', Object.assign(el('img'), { src, alt: '', loading: 'lazy' })), el('figcaption', broken ? 'is-broken' : '', words), el('div', 'adm-photo-actions', ...actions));

  function featuredCard(item) {
    const action = (text, label, run) => {
      const control = button('cm-action', text, async () => {
        control.disabled = true;
        try { if (await run() !== null) { await loadFeatured(); say('已更新精選牆'); } }
        catch { say('操作失敗，請再試一次。'); }
        control.disabled = false;
      });
      control.setAttribute('aria-label', label);
      return control;
    };
    return photoOf(item.url, item.broken ? '來源貼文已隱藏或刪除' : (item.label || item.post_title || '未命名'), item.broken,
      action('上移', '上移', () => act({ action: 'move', media_id: item.media_id, direction: 'up' })),
      action('下移', '下移', () => act({ action: 'move', media_id: item.media_id, direction: 'down' })),
      action('標籤', '編輯標籤', async () => {
        const label = await ask('照片標籤', { label: '顯示在照片下方，可以留空', value: item.label || '', optional: true, maxLength: 80, action: '儲存' });
        return label === null ? null : act({ action: 'label', media_id: item.media_id, label });
      }),
      action('移除', '從精選移除', async () => await ask('把這張照片從首頁精選移除？', { action: '移除' }) === null ? null : act({ action: 'remove', media_id: item.media_id })));
  }

  async function loadFeatured() {
    if (!featuredList) return;
    try {
      const response = await fetch('/api/admin/featured', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (response.status === 403) { featuredStatus.textContent = '需要官方身分才能管理精選牆。'; return; }
      if (!response.ok) throw new Error();
      const data = await response.json();
      const items = Array.isArray(data.items) ? data.items : [];
      featuredIds = new Set(items.map((item) => item.media_id));
      featuredStatus.textContent = items.length ? `目前精選 ${items.length} 張照片。` : '還沒有精選照片，從下方挑選幾張吧。';
      featuredList.replaceChildren(...items.map(featuredCard));
    } catch { featuredStatus.textContent = '暫時無法讀取精選清單。'; }
  }

  function pickCard(post, media) {
    const add = button('cm-action', '', async () => {
      add.disabled = true;
      try { await act({ action: 'add', media_id: media.id }); featuredIds.add(media.id); await loadFeatured(); say('已加入精選牆'); }
      catch { say('加入失敗，照片可能已不存在。'); }
      paint();
    });
    const paint = () => {
      add.disabled = featuredIds.has(media.id);
      add.textContent = add.disabled ? '已在精選' : '加入精選';
    };
    paint();
    return photoOf(media.thumb_url || media.url, post.title || '未命名貼文', false, add);
  }

  async function loadPicker(reset = false) {
    if (!pickGrid) return;
    if (reset) { pickGrid.replaceChildren(); pickCursor = null; }
    pickStatus.textContent = '讀取相冊貼文…';
    try {
      const url = new URL('/api/community/posts', location.origin);
      url.searchParams.set('kind', 'gallery');
      if (pickCursor) url.searchParams.set('cursor', pickCursor);
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const posts = Array.isArray(data.posts) ? data.posts : [];
      for (const post of posts) {
        for (const media of Array.isArray(post.media) ? post.media : []) {
          if (String(media.type || '').startsWith('image/')) pickGrid.append(pickCard(post, media));
        }
      }
      pickCursor = data.next_cursor || null;
      pickMore.hidden = !pickCursor;
      pickStatus.textContent = pickGrid.children.length ? '' : '相冊目前沒有可挑選的照片。';
    } catch { pickStatus.textContent = '暫時無法讀取相冊。'; }
  }
  pickDetails?.addEventListener('toggle', () => {
    if (pickDetails.open && !pickLoaded) { pickLoaded = true; loadPicker(true); }
  });
  pickMore?.addEventListener('click', () => loadPicker());
  $('[data-featured-refresh]')?.addEventListener('click', () => { loadFeatured(); if (pickLoaded) loadPicker(true); });

  /* ---------- Feature switches ---------- */
  const switchesHost = $('[data-switches]');
  const switchesStatus = $('[data-switches-status]');
  function switchRow(key, state) {
    const name = FEATURE_NAMES[key] || key;
    const toggle = button('prm-switch', el('span', 'prm-knob'), async () => {
      const next = toggle.getAttribute('aria-checked') !== 'true';
      toggle.disabled = true;
      try { await push(next); toggle.setAttribute('aria-checked', String(next)); say(next ? '已重新開放' : '已暫停，玩家會看到暫停頁'); }
      catch { say('切換失敗，請再試一次。'); }
      toggle.disabled = false;
    });
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-checked', String(state.enabled));
    toggle.setAttribute('aria-label', `${name}開關`);
    const note = Object.assign(el('input'), { type: 'text', maxLength: 200, value: state.note || '', placeholder: '暫停時的說明（選填）' });
    note.setAttribute('aria-label', `${name}的暫停說明`);
    const save = button('mc-button secondary', '儲存說明', async () => {
      save.disabled = true;
      try { await push(toggle.getAttribute('aria-checked') === 'true'); say('說明已儲存'); }
      catch { say('儲存失敗，請再試一次。'); }
      save.disabled = false;
    });
    async function push(enabled) {
      const response = await fetch('/api/admin/features', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feature: key, enabled, note: note.value })
      });
      if (!response.ok) throw new Error();
      return response.json();
    }
    return el('div', 'adm-switch', el('b', '', name), toggle, note, save);
  }
  async function loadSwitches() {
    if (!switchesHost) return;
    try {
      const response = await fetch('/api/admin/features', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (response.status === 403) { switchesStatus.textContent = '需要官方身分才能調整功能開關。'; return; }
      if (!response.ok) throw new Error();
      const data = await response.json();
      switchesStatus.textContent = '';
      switchesHost.replaceChildren(...Object.keys(FEATURE_NAMES).map((key) => switchRow(key, data.features?.[key] || { enabled: true, note: '' })));
    } catch { switchesStatus.textContent = '暫時無法讀取功能開關（資料庫可能還沒執行 0009 遷移）。'; }
  }

  /* ---------- Recent decisions ---------- */
  const decidedList = $('[data-decided-list]');
  const decidedStatus = $('[data-decided-status]');
  function decidedRow(post) {
    const isPublic = post.status === 'published';
    const flip = button('mc-button secondary', isPublic ? '改為退回' : '重新公開', async () => {
      const reason = isPublic
        ? await ask('改為退回這篇貼文', { note: '貼文會立刻隱藏。', label: '退回原因（玩家會看到）', action: '退回' })
        : await ask('重新公開這篇貼文？', { action: '重新公開' });
      if (reason === null) return;
      flip.disabled = true;
      try {
        const response = await fetch('/api/community/moderation', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postId: post.id, decision: isPublic ? 'reject' : 'approve', reason, revise: true })
        });
        if (!response.ok) throw new Error();
        say('已更新貼文狀態');
        await loadDecided();
      } catch { say('操作失敗，請再試一次。'); flip.disabled = false; }
    });
    return row(post.title || '未命名貼文', [isPublic ? stateOf('已公開', 'is-ok') : stateOf('已退回'), post.kind === 'gallery' ? '相冊' : '論壇', post.author_name || post.author_username || '玩家', when(post.created_at), post.reject_reason], flip);
  }
  async function loadDecided() {
    if (!decidedList) return;
    try {
      const response = await fetch('/api/community/moderation?view=decided', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (response.status === 403) { decidedStatus.textContent = '需要官方身分。'; return; }
      if (!response.ok) throw new Error();
      const data = await response.json();
      const posts = Array.isArray(data.posts) ? data.posts : [];
      decidedStatus.textContent = posts.length ? '' : '還沒有處理過的投稿。';
      decidedList.replaceChildren(...posts.map(decidedRow));
    } catch { decidedStatus.textContent = '暫時無法讀取紀錄。'; }
  }
  $('[data-decided-refresh]')?.addEventListener('click', loadDecided);

  loadFeatured();
  loadSwitches();
  loadDecided();
})();
