(() => {
  'use strict';
  const kinds = ['news', 'wiki', 'pass'];
  const labels = { news: '公告', wiki: 'Wiki 條目', pass: '通行證季節' };
  const statusLabels = { draft: '草稿', published: '公開', hidden: '隱藏' };
  const forms = Object.fromEntries(kinds.map(type => [type, document.querySelector(`[data-content-form="${type}"]`)]));
  const lists = Object.fromEntries(kinds.map(type => [type, document.querySelector(`[data-content-list="${type}"]`)]));
  const messages = Object.fromEntries(kinds.map(type => [type, document.querySelector(`[data-content-status="${type}"]`)]));
  if (kinds.some(type => !forms[type] || !lists[type] || !messages[type])) return;

  function localDate(value) {
    const date = value ? new Date(value) : new Date();
    if (Number.isNaN(date.getTime())) return '';
    const pad = number => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  const isoOrNull = value => value ? new Date(value).toISOString() : null;
  function reset(type) {
    forms[type].reset();
    if (type === 'news') forms.news.elements.published_at.value = localDate();
    if (type === 'wiki') forms.wiki.elements.slug.readOnly = false;
    messages[type].textContent = '';
  }
  function edit(type, item) {
    const form = forms[type];
    for (const [key, value] of Object.entries(item)) {
      const field = form.elements.namedItem(key);
      if (!field) continue;
      field.value = ['published_at', 'starts_at', 'ends_at'].includes(key) ? (value ? localDate(value) : '') : String(value ?? '');
    }
    if (type === 'wiki') form.elements.slug.readOnly = true;
    messages[type].textContent = `正在編輯：${item.title}`;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    form.elements.title.focus({ preventScroll: true });
  }
  function render(type, items) {
    const list = lists[type];
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p'); empty.textContent = `目前沒有${labels[type]}。`;
      list.append(empty); return;
    }
    for (const item of items) {
      const row = document.createElement('article'); row.className = 'admin-content-row';
      const description = document.createElement('div');
      const title = document.createElement('strong'); title.textContent = item.title;
      const detail = document.createElement('small');
      detail.textContent = type === 'wiki' ? `${item.section} · ${statusLabels[item.status] || item.status}` : type === 'pass' ? `${item.active ? '已啟用' : '未啟用'} · 最高 ${item.max_level} 級` : newsDetail(item);
      description.append(title, detail);
      const button = document.createElement('button'); button.className = 'mc-button'; button.type = 'button'; button.textContent = '編輯';
      button.addEventListener('click', () => edit(type, item));
      row.append(description, button); list.append(row);
    }
  }
  const newsCategories = { important: '重要公告', update: '版本更新', maintenance: '維護通知', event: '活動', issue: '已知問題', devlog: '開發日誌' };
  function newsDetail(item) {
    const scheduled = item.status === 'published' && Date.parse(item.published_at) > Date.now();
    const when = new Date(item.published_at).toLocaleString('zh-TW', { dateStyle: 'short', timeStyle: 'short' });
    return [newsCategories[item.category] || item.category, scheduled ? `排程 ${when}` : `${statusLabels[item.status] || item.status} · ${when}`, item.discord_synced_at ? '已同步 Discord' : ''].filter(Boolean).join(' · ');
  }
  const discordMessages = { sent: '，並已同步到 Discord', failed: '，但 Discord 同步失敗，可以稍後再勾選同步重試', not_configured: '，但 Discord Webhook 還沒設定，沒有同步', scheduled: '。排程中的公告不會同步，請在公開後再存一次並勾選同步' };
  async function load(type) {
    messages[type].textContent = '讀取中…';
    try {
      const response = await fetch(`/api/admin/content?type=${type}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      render(type, Array.isArray(data.items) ? data.items : []);
      if (type === 'news' && !data.discord_ready) {
        forms.news.elements.sync_discord.disabled = true;
        forms.news.querySelector('[data-news-discord-note]').textContent = '尚未設定 Discord Webhook（Cloudflare 環境變數 DISCORD_NEWS_WEBHOOK）。';
      }
      messages[type].textContent = '';
    } catch { messages[type].textContent = `${labels[type]}無法讀取，請稍後重新整理。`; }
  }
  for (const type of kinds) {
    const form = forms[type];
    form.querySelector('[data-content-new]')?.addEventListener('click', () => reset(type));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      messages[type].textContent = '儲存中…';
      const item = Object.fromEntries(new FormData(form));
      if (type === 'news') item.sync_discord = form.elements.sync_discord.checked;
      for (const field of ['published_at', 'starts_at', 'ends_at']) {
        if (field in item) item[field] = isoOrNull(item[field]);
      }
      try {
        const response = await fetch('/api/admin/content', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, item }) });
        if (!response.ok) throw new Error();
        const result = await response.json();
        reset(type);
        await load(type);
        messages[type].textContent = `${labels[type]}已儲存${discordMessages[result.discord] || ''}。`.replace('。。', '。');
      } catch { messages[type].textContent = '儲存失敗，請檢查欄位與資料庫設定。'; }
      finally { button.disabled = false; }
    });
  }
  // Images: shrunk here to at most 1600px wide, stored in R2, and written into the body as a line of its own.
  const imageButton = document.querySelector('[data-news-image]');
  const imageInput = document.querySelector('[data-news-image-file]');
  imageButton.addEventListener('click', () => imageInput.click());
  imageInput.addEventListener('change', async () => {
    const [file] = imageInput.files;
    imageInput.value = '';
    if (!file) return;
    const body = forms.news.elements.body;
    imageButton.disabled = true;
    messages.news.textContent = '圖片上傳中…';
    let problem = '圖片上傳失敗，請確認檔案是圖片後再試一次。';
    try {
      const bitmap = await createImageBitmap(file);
      const scale = file.type === 'image/gif' ? 1 : Math.min(1, 1600 / bitmap.width); // redrawing a GIF would stop it
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = file.type === 'image/gif' ? file : await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .85));
      const form = new FormData();
      form.append('image', image);
      form.append('width', canvas.width);
      form.append('height', canvas.height);
      const response = await fetch('/api/admin/news-media', { method: 'POST', body: form });
      if (response.status === 413) problem = '圖片超過 5 MB，請換一張小一點的。';
      if (response.status === 503) problem = '圖片儲存空間（R2）無法使用，請檢查 Cloudflare 設定。';
      if (!response.ok) throw new Error();
      const { name } = await response.json();
      const at = body.selectionEnd;
      body.setRangeText(`\n\n![圖片說明](${name})\n\n`, at, at, 'end');
      messages.news.textContent = '圖片已放進內容，儲存公告後才會公開。';
    } catch { messages.news.textContent = problem; }
    finally { imageButton.disabled = false; }
  });
  window.TeaCafeAuth?.ready.then(state => {
    if (!state.is_official) return;
    reset('news');
    Promise.all(kinds.map(load));
  });
})();
