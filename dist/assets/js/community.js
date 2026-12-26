// Forum and gallery. /forum and /gallery list posts, /forum/<id> and /gallery/<id> show one.
// Everything players typed is set as text, never as markup.
(() => {
  'use strict';
  const root = document.querySelector('[data-community]');
  if (!root) return;
  const kind = root.dataset.community;
  const isForum = kind === 'forum';
  const NAME = isForum ? '玩家論壇' : '玩家相冊';
  const TOPICS = { general: '閒聊交流', help: '新手提問', guide: '玩法心得', trade: '交易招募', suggestions: '玩法建議' };
  const OLD_TOPICS = { official: 'general', professions: 'guide', homes: 'guide', pets: 'guide', pass: 'guide', economy: 'trade' }; // links in the Wiki
  const SORTS = { hot: '熱門', monthly: '每月精選' };
  const REACTIONS = [['🍵', 'cup', '敬茶'], ['👏', 'thumb', '讚賞'], ['🔥', 'flame', '精彩'], ['😂', 'smile', '好笑']];
  const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'];
  const MAX_FILES = 30;
  const MAX_BYTES = 20 * 1024 * 1024;
  const ERRORS = {
    post_rate_limited: '請等 30 秒再發文', comment_rate_limited: '請等 30 秒再留言', comment_hourly_limit: '一小時最多 20 則留言，請晚點再來',
    duplicate_comment: '你剛才留過一樣的內容', too_many_links: '一則留言最多放一個連結', links_not_yet: '加入滿 3 天後才能貼連結',
    feature_paused: '目前暫停發文和留言', human_verification_required: '人類驗證已過期，請再驗證一次', post_not_found: '這篇貼文已經不在了',
    files_too_large: '檔案合計不能超過 20 MB', too_many_files: `一篇最多 ${MAX_FILES} 個檔案`, unsupported_media_type: '有檔案的格式不支援',
    invalid_media_content: '有檔案的格式不支援', already_reported: '你已經檢舉過這篇貼文', report_rate_limited: '今天的檢舉次數已達上限'
  };

  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter(child => child !== null && child !== undefined));
    return node;
  };
  const button = (className, text, onClick) => {
    const node = el('button', className, text);
    node.type = 'button';
    if (onClick) node.addEventListener('click', onClick);
    return node;
  };
  const icon = name => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '/assets/icons.svg#i-' + name);
    svg.classList.add('icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  };
  const count = (name, value, label) => {
    const node = el('span', 'cm-count', icon(name), el('span', 'num', String(value)));
    node.title = label;
    node.append(el('span', 'cm-hidden', label));
    return node;
  };
  const link = (href, text) => { const node = el('a', 'ink-link', el('span', 'ink-mark', text)); node.href = href; return node; };
  const urlOf = post => `/${kind}/${encodeURIComponent(post.id)}`;
  const authorOf = item => item.author_name || item.author_username || '玩家';
  const officialOf = item => item.is_official ? el('span', 'cm-official', '官方') : null;
  const dateOf = item => {
    const time = el('time', 'cm-date', new Date(item.created_at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }).replaceAll('-', '.'));
    time.dateTime = item.created_at;
    return time;
  };
  const avatarOf = item => {
    const img = el('img', 'cm-avatar');
    Object.assign(img, { alt: '', width: 40, height: 40, loading: 'lazy', src: item.author_avatar_url || '/image/brand/teacafe-icon-192.png' });
    return img;
  };
  const say = text => dispatchEvent(new CustomEvent('teacafe-toast', { detail: text }));
  const still = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  const items = root.querySelector('[data-community-items]');
  const tools = root.querySelector('[data-community-tools]');
  const more = root.querySelector('[data-community-more]');
  const moreButton = more.querySelector('button');
  const create = document.querySelector('[data-community-create]');

  const showMessage = (text, action) => {
    const message = el('p', 'cm-message', text);
    message.setAttribute('role', 'status');
    items.className = 'cm-items';
    items.replaceChildren(message, ...(action ? [action] : []));
  };
  const showError = retry => showMessage('讀取失敗', button('mc-button secondary', '重試', event => { event.currentTarget.disabled = true; retry(); }));
  const getJson = async url => {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('community');
    return response.json();
  };

  /* ---------- Dialogs ---------- */
  function openDialog(title, ...content) {
    const heading = el('h2', '', title);
    heading.id = 'cm-dialog-title';
    const close = button('cm-close', '×', () => dialog.requestClose ? dialog.requestClose() : dialog.close());
    close.setAttribute('aria-label', '關閉');
    const dialog = el('dialog', 'cm-dialog', el('header', '', heading, close), ...content);
    dialog.setAttribute('aria-labelledby', heading.id);
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }

  // Signed in, and a member when the server asks for one. Otherwise a dialog with the way in. The server checks again.
  async function mayWrite() {
    const state = await window.TeaCafeAuth.ready;
    if (!state.authenticated) askFor('login');
    else if (state.is_member === false) askFor('join');
    else return true;
    return false;
  }
  function askFor(what) {
    const login = el('a', 'mc-button', what === 'login' ? '以 Discord 登入' : '重新登入');
    login.href = loginHref(); // app.js
    if (what === 'login') return openDialog('登入後就能參與', el('div', 'cm-actions-end', login));
    const join = el('a', 'mc-button', '加入 Discord');
    Object.assign(join, { href: DISCORD_INVITE, target: '_blank', rel: 'noopener noreferrer' });
    login.classList.add('secondary');
    openDialog('先加入茶咖暖居的 Discord', el('p', '', '加入後重新登入，就能發文、留言和按讚。'), el('div', 'cm-actions-end', login, join));
  }
  // Throws an Error whose message can be shown as it is.
  async function send(path, body, method = 'POST') {
    let response;
    try { response = await fetch('/api/community/' + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { throw new Error('連線中斷，請再試一次'); }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw refusal(result.error);
    return result;
  }
  function refusal(code) {
    if (code === 'authentication_required') askFor('login');
    if (code === 'membership_required') askFor('join');
    return new Error({ authentication_required: '請先登入', membership_required: '請先加入 Discord' }[code] || ERRORS[code] || '沒有成功，請再試一次');
  }

  /* ---------- Lists ---------- */
  const params = new URLSearchParams(location.search);
  let filter = params.get(isForum ? 'category' : 'sort');
  filter = OLD_TOPICS[filter] || filter;
  const FILTERS = isForum ? TOPICS : SORTS;
  if (!Object.hasOwn(FILTERS, filter)) filter = null;
  let search = isForum ? (params.get('q') || '').slice(0, 80) : '';
  let cursor = null;
  let latest = 0; // the newest request wins when filters are pressed quickly

  // What a list shows of a post's files: the first one's thumbnail, or the picture itself for older files.
  function coverOf(post) {
    const first = post.media[0];
    if (!first) return null;
    const src = first.thumb_url || (first.type.startsWith('image/') ? first.url : null);
    const frame = el('span', 'cm-frame');
    if (src) {
      const img = el('img');
      Object.assign(img, { alt: '', loading: 'lazy', decoding: 'async', src });
      if (first.width && first.height) { img.width = first.width; img.height = first.height; }
      frame.append(img);
    }
    if (first.type.startsWith('video/')) frame.append(el('span', 'cm-play', icon('play')));
    return frame;
  }
  function rowOf(post) {
    const title = link(urlOf(post), post.title);
    return el('article', 'cm-row rise',
      el('div', 'cm-row-main', el('h2', '', title),
        el('p', 'cm-meta', el('span', '', TOPICS[post.category]), el('span', '', authorOf(post)), officialOf(post), dateOf(post),
          count('message', post.comment_count, '留言'), count('heart', post.like_count, '讚'))),
      coverOf(post));
  }
  function photoOf(post) {
    const first = post.media[0];
    const cover = coverOf(post);
    if (cover && post.media.length > 1) cover.append(el('span', 'cm-badge', icon('images'), String(post.media.length)));
    const card = el('a', 'cm-photo rise', cover,
      el('span', 'cm-photo-title', post.title),
      el('span', 'cm-meta', el('span', '', authorOf(post)), count('heart', post.like_count, '讚')));
    card.href = urlOf(post);
    card.style.setProperty('--r', first?.width && first?.height ? first.width / first.height : 4 / 3);
    return card;
  }
  const emptyText = () => isForum
    ? (search ? '找不到符合的貼文' : filter ? '這個分類還沒有貼文' : '還沒有人發文')
    : ({ hot: '這七天還沒有熱門作品', monthly: '上個月還沒有精選作品' }[filter] || '還沒有人投稿');

  async function loadPage(first) {
    const request = ++latest;
    const query = new URLSearchParams({ kind });
    if (filter) query.set(isForum ? 'category' : 'sort', filter);
    if (search) query.set('q', search);
    if (!first) query.set('cursor', cursor);
    items.setAttribute('aria-busy', 'true');
    moreButton.disabled = true;
    try {
      const data = await getJson('/api/community/posts?' + query);
      if (request !== latest) return;
      if (!data.configured) return showMessage('這裡還沒有開放');
      tools.hidden = create.hidden = false;
      const nodes = data.posts.map(isForum ? rowOf : photoOf);
      if (first && !nodes.length) showMessage(emptyText());
      else if (first) { items.className = `cm-items ${isForum ? 'cm-list' : 'cm-wall'}`; items.replaceChildren(...nodes); }
      else { items.append(...nodes); (isForum ? nodes[0]?.querySelector('a') : nodes[0])?.focus({ preventScroll: true }); }
      cursor = data.next_cursor;
      more.hidden = !cursor;
      moreButton.textContent = '載入更多';
    } catch {
      if (request !== latest) return;
      if (first) { more.hidden = true; showError(() => loadPage(true)); }
      else moreButton.textContent = '載入失敗，再試一次';
    } finally {
      if (request === latest) { items.setAttribute('aria-busy', 'false'); moreButton.disabled = false; }
    }
  }
  function applyFilter() {
    const query = new URLSearchParams();
    if (filter) query.set(isForum ? 'category' : 'sort', filter);
    if (search) query.set('q', search);
    history.replaceState(null, '', `/${kind}${query.size ? '?' + query : ''}`);
    loadPage(true);
  }
  function startList() {
    const group = el('div', 'cm-filter');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', isForum ? '分類' : '排序');
    for (const [key, label] of [[null, isForum ? '全部' : '最新'], ...Object.entries(FILTERS)]) {
      const choice = button('ink-link', el('span', 'ink-mark', label), () => {
        filter = key;
        for (const other of group.children) other.setAttribute('aria-pressed', String(other === choice));
        applyFilter();
      });
      choice.setAttribute('aria-pressed', String(key === filter));
      group.append(choice);
    }
    tools.append(group);
    if (isForum) {
      const input = el('input');
      Object.assign(input, { type: 'search', value: search, maxLength: 80, placeholder: '搜尋貼文' });
      input.setAttribute('aria-label', '搜尋貼文');
      let timer;
      input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { search = input.value.trim(); applyFilter(); }, 300); });
      tools.append(el('label', 'cm-search', icon('search'), input));
    }
    moreButton.addEventListener('click', () => loadPage(false));
    create.addEventListener('click', async () => { if (await mayWrite()) openCompose(); });
    loadPage(true);
  }

  /* ---------- One post ---------- */
  function enlarge(src, alt) {
    const img = el('img');
    Object.assign(img, { src, alt });
    const dialog = el('dialog', 'cm-lightbox', img, button('cm-close', '×'));
    dialog.setAttribute('aria-label', alt);
    dialog.querySelector('button').setAttribute('aria-label', '關閉');
    dialog.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }
  function mediaNode(media, post, index) {
    const node = el(media.type.startsWith('video/') ? 'video' : 'img');
    if (media.width && media.height) { node.width = media.width; node.height = media.height; }
    if (node.tagName === 'VIDEO') {
      Object.assign(node, { controls: true, playsInline: true, preload: media.thumb_url ? 'none' : 'metadata', src: media.url });
      if (media.thumb_url) node.poster = media.thumb_url;
      return node;
    }
    const alt = post.media.length > 1 ? `${post.title}，第 ${index + 1} 張` : post.title;
    Object.assign(node, { alt, loading: index ? 'lazy' : 'eager', decoding: 'async', src: media.url });
    const zoom = button('cm-zoom', node, () => enlarge(media.url, alt));
    zoom.setAttribute('aria-label', `放大：${alt}`);
    return zoom;
  }
  // The gallery's stage: a strip that swipes by itself; the arrows and arrow keys move it one picture.
  function stageOf(post) {
    const strip = el('div', 'cm-strip', ...post.media.map((media, index) => el('div', 'cm-slide', mediaNode(media, post, index))));
    strip.style.setProperty('--r', Math.min(...post.media.map(media => media.width && media.height ? media.width / media.height : 4 / 3)));
    const stage = el('div', 'cm-stage', strip);
    if (post.media.length < 2) return stage;
    const at = () => Math.round(strip.scrollLeft / strip.clientWidth) || 0; // 0/0 before it is on the page
    const go = step => strip.scrollTo({ left: (at() + step) * strip.clientWidth, behavior: still() ? 'instant' : 'smooth' });
    const back = button('cm-arrow cm-arrow-back', icon('arrow-left'), () => go(-1));
    const next = button('cm-arrow cm-arrow-next', icon('arrow-right'), () => go(1));
    back.setAttribute('aria-label', '上一張');
    next.setAttribute('aria-label', '下一張');
    const place = el('span', 'cm-place num');
    let shown = -1;
    const update = () => {
      const index = at();
      if (index === shown) return;
      shown = index;
      place.textContent = `${index + 1} / ${post.media.length}`;
      back.hidden = index === 0;
      next.hidden = index === post.media.length - 1;
      strip.querySelectorAll('video').forEach(video => { if (!strip.children[index].contains(video)) video.pause(); });
    };
    strip.addEventListener('scroll', update, { passive: true });
    document.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.target.closest('input, textarea, video, dialog, .topbar')) return;
      event.preventDefault();
      go(event.key === 'ArrowLeft' ? -1 : 1);
    });
    stage.append(back, next, place);
    update();
    return stage;
  }

  const actionButton = (name, label, text) => {
    const node = button('cm-action', icon(name));
    node.append(el('span', 'num', text));
    node.setAttribute('aria-label', label);
    node.title = label;
    return node;
  };
  const setNumber = (node, value) => { node.querySelector('.num').textContent = value; };
  // Runs one write with its button held, and says why when it is refused.
  const act = (node, work) => node.addEventListener('click', async () => {
    if (!await mayWrite()) return;
    node.disabled = true;
    try { await work(); } catch (error) { say(error.message); } finally { node.disabled = false; }
  });

  function actionsOf(post) {
    const like = actionButton('heart', '讚', String(post.like_count));
    like.setAttribute('aria-pressed', String(post.liked));
    act(like, async () => {
      const result = await send('likes', { postId: post.id, liked: like.getAttribute('aria-pressed') !== 'true' });
      like.setAttribute('aria-pressed', String(result.liked));
      setNumber(like, result.like_count);
    });
    const bar = el('div', 'cm-actions', like);
    if (isForum) {
      const buttons = REACTIONS.map(([emoji, name, label]) => {
        const node = actionButton(name, label, '0');
        node.setAttribute('aria-pressed', 'false');
        act(node, async () => {
          const result = await send('reactions', { postId: post.id, emoji });
          node.setAttribute('aria-pressed', String(result.selected));
          REACTIONS.forEach(([key], i) => setNumber(buttons[i], result.counts[key] || 0));
        });
        return node;
      });
      bar.append(...buttons);
      getJson('/api/community/reactions?post=' + encodeURIComponent(post.id)).then(({ counts, mine }) => REACTIONS.forEach(([key], i) => {
        setNumber(buttons[i], counts[key] || 0);
        buttons[i].setAttribute('aria-pressed', String(mine.includes(key)));
      })).catch(() => buttons.forEach(node => { node.hidden = true; }));
    }
    const share = actionButton('share', '分享', '分享');
    share.addEventListener('click', async () => {
      const url = location.origin + urlOf(post);
      try {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: post.title, url });
        else { await navigator.clipboard.writeText(url); say('貼文連結已複製'); }
      } catch (error) { if (error.name !== 'AbortError') say('無法複製，請從網址列複製連結'); return; }
      if (window.TeaCafeAuth.getState().authenticated) send('shares', { postId: post.id }).catch(() => {}); // only a counter
    });
    bar.append(share);
    window.TeaCafeAuth.ready.then(state => {
      if (post.is_official || state.user?.id === post.author_id) return;
      const flag = actionButton('flag', '檢舉', '檢舉');
      flag.classList.add('cm-report');
      flag.addEventListener('click', async () => { if (await mayWrite()) openReport(post, flag); });
      bar.append(flag);
    });
    return bar;
  }
  function openReport(post, flag) {
    const reason = el('textarea');
    Object.assign(reason, { required: true, maxLength: 200, rows: 4 });
    const note = el('p', 'cm-note');
    note.setAttribute('role', 'status');
    const submit = el('button', 'mc-button', '送出檢舉');
    const form = el('form', '', el('label', '', '這篇貼文有什麼問題', reason), note, el('div', 'cm-actions-end', submit));
    const dialog = openDialog('檢舉貼文', form);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        await send('reports', { postId: post.id, reason: reason.value });
        flag.remove();
        dialog.close();
        say('已送出檢舉，管理員會查看');
      } catch (error) { note.textContent = error.message; submit.disabled = false; }
    });
  }

  function commentsOf(post) {
    const total = el('span', 'num', String(post.comment_count));
    const list = el('div', 'cm-comments');
    const section = el('section', 'cm-talk', el('h2', '', '留言 ', total), list);
    section.setAttribute('aria-label', '留言');
    const commentOf = comment => {
      const row = el('article', 'cm-comment', avatarOf(comment),
        el('div', '', el('p', 'cm-meta', el('b', '', authorOf(comment)), dateOf(comment)), el('p', 'cm-text', comment.body)));
      const state = window.TeaCafeAuth.getState();
      if (state.authenticated && (state.is_official || state.user.id === comment.author_id)) {
        // The first press asks, the second deletes; leaving the button takes the question back.
        const remove = button('ink-link cm-delete', el('span', 'ink-mark', '刪除'));
        const label = remove.firstChild;
        remove.addEventListener('blur', () => { label.textContent = '刪除'; });
        remove.addEventListener('click', async () => {
          if (label.textContent === '刪除') { label.textContent = '確定刪除？'; remove.focus(); return; }
          remove.disabled = true;
          try { await send('comments', { id: comment.id }, 'DELETE'); row.remove(); total.textContent = String(Number(total.textContent) - 1); }
          catch (error) { say(error.message); remove.disabled = false; }
        });
        row.querySelector('.cm-meta').append(remove);
      }
      return row;
    };
    const load = async () => {
      list.replaceChildren(el('p', 'cm-note', '讀取中…'));
      try {
        const { comments } = await getJson('/api/community/comments?post=' + encodeURIComponent(post.id));
        list.replaceChildren(...comments.map(commentOf));
      } catch { list.replaceChildren(el('p', 'cm-note', '留言讀取失敗'), button('mc-button secondary', '重試', load)); }
    };
    window.TeaCafeAuth.ready.then(state => {
      load();
      if (!state.authenticated || state.is_member === false) {
        section.append(button('mc-button secondary', state.authenticated ? '加入 Discord 後留言' : '登入後留言', mayWrite));
        return;
      }
      const input = el('textarea');
      Object.assign(input, { required: true, maxLength: 1000, rows: 3, placeholder: '寫下留言' });
      input.setAttribute('aria-label', '留言');
      const note = el('p', 'cm-note');
      note.setAttribute('role', 'status');
      const submit = el('button', 'mc-button', '送出');
      const form = el('form', 'cm-comment-form', input, el('div', 'cm-actions-end', note, submit));
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!input.value.trim()) return;
        submit.disabled = true;
        note.textContent = '';
        try {
          const { comment } = await send('comments', { postId: post.id, body: input.value });
          list.append(commentOf(comment));
          total.textContent = String(Number(total.textContent) + 1);
          input.value = '';
        } catch (error) { note.textContent = error.message; }
        finally { submit.disabled = false; }
      });
      section.append(form);
    });
    return section;
  }

  async function showOne(id) {
    try {
      const data = await getJson(`/api/community/posts?${new URLSearchParams({ kind, id })}`);
      if (!data.configured) return showMessage('這裡還沒有開放');
      const [post] = data.posts;
      if (!post) {
        items.className = 'cm-items';
        items.replaceChildren(el('h1', '', '找不到這篇貼文'));
        return;
      }
      document.title = `${post.title}｜TeaCafe 茶咖暖居`;
      document.querySelector('link[rel="canonical"]').href = 'https://teacafe.xyz' + urlOf(post);
      const title = el('h1', '', post.title);
      const body = post.body ? el('div', 'cm-text cm-body', post.body) : null;
      const author = el('div', 'cm-author', avatarOf(post), el('div', '', el('b', '', authorOf(post)), officialOf(post), dateOf(post), isForum ? link(`/forum?category=${post.category}`, TOPICS[post.category]) : null));
      items.className = `cm-items cm-post cm-post-${kind}`;
      if (isForum) {
        const files = post.media.length ? el('div', 'cm-files', ...post.media.map((media, index) => mediaNode(media, post, index))) : null;
        items.replaceChildren(author, el('article', '', title, body, files, actionsOf(post), commentsOf(post)));
      } else items.replaceChildren(stageOf(post), el('article', '', title, author, body, actionsOf(post), commentsOf(post)));
    } catch { showError(() => showOne(id)); }
    finally { items.setAttribute('aria-busy', 'false'); }
  }

  /* ---------- Compose ---------- */
  // A 960px picture for lists, drawn here so the server never has to decode a file. Null when the browser cannot read it.
  async function thumbnail(file) {
    let source, width, height, url;
    try {
      if (file.type.startsWith('video/')) {
        url = URL.createObjectURL(file);
        source = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: url });
        const wait = name => new Promise((resolve, reject) => {
          source.addEventListener(name, resolve, { once: true });
          source.addEventListener('error', reject, { once: true });
          setTimeout(reject, 8000);
        });
        await wait('loadeddata');
        const seeked = wait('seeked');
        source.currentTime = Math.min(1, (source.duration || 0) / 4);
        await seeked;
        [width, height] = [source.videoWidth, source.videoHeight];
      } else {
        source = await createImageBitmap(file);
        ({ width, height } = source);
      }
      const scale = Math.min(1, 960 / Math.max(width, height));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) });
      canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
      const encode = type => new Promise(resolve => canvas.toBlob(resolve, type, .82));
      let blob = await encode('image/webp');
      if (blob?.type !== 'image/webp') blob = await encode('image/jpeg'); // Safari cannot write WebP
      return { blob, width, height };
    } catch { return null; }
    finally { source?.close?.(); if (url) URL.revokeObjectURL(url); }
  }

  let compose = null; // one form for the visit, so closing it or a failed upload loses nothing
  function openCompose() {
    compose ||= buildCompose();
    compose.showModal();
    compose.verify();
  }
  function buildCompose() {
    let files = []; // { file, thumb, node, url }
    let preparing = Promise.resolve();
    let sending = false;
    const field = (label, node, props) => { Object.assign(node, props); return el('label', '', label, node); };
    const title = el('input'), body = el('textarea'), topic = el('select');
    for (const [key, label] of Object.entries(TOPICS)) topic.append(new Option(label, key));
    topic.value = (isForum && filter) || 'general';
    const picker = Object.assign(el('input', 'cm-hidden'), { type: 'file', multiple: true, accept: TYPES.join(',') });
    picker.tabIndex = -1;
    picker.setAttribute('aria-hidden', 'true');
    const pick = button('mc-button secondary', '加入圖片或影片', () => picker.click());
    const size = el('p', 'cm-note');
    const previews = el('div', 'cm-previews');
    const check = el('div', 'cm-check');
    const note = el('p', 'cm-note cm-problem');
    note.setAttribute('role', 'alert');
    const progress = el('progress');
    Object.assign(progress, { max: 1, hidden: true });
    progress.setAttribute('aria-label', '上傳進度');
    const submit = el('button', 'mc-button', '送出');
    const form = el('form', '',
      isForum ? field('分類', topic, {}) : null,
      field('標題', title, { required: true, maxLength: 100 }),
      field(isForum ? '內容' : '說明', body, { required: isForum, maxLength: 5000, rows: isForum ? 8 : 3 }),
      el('div', 'cm-pick', pick, picker, size), previews, check, note, progress,
      el('div', 'cm-actions-end', el('p', 'cm-note', '審核通過後公開'), submit));
    const heading = el('h2', '', isForum ? '發布討論' : '投稿作品');
    heading.id = 'cm-compose-title';
    const close = button('cm-close', '×', () => { if (!sending) dialog.close(); });
    close.setAttribute('aria-label', '關閉');
    const dialog = el('dialog', 'cm-dialog', el('header', '', heading, close), form);
    dialog.setAttribute('aria-labelledby', heading.id);
    dialog.addEventListener('cancel', event => { if (sending) event.preventDefault(); });
    document.body.append(dialog);

    const total = () => files.reduce((sum, item) => sum + item.file.size, 0);
    const showSize = () => {
      size.textContent = files.length ? `${files.length} / ${MAX_FILES} 個，${(total() / 1048576).toFixed(1)} / 20 MB` : `最多 ${MAX_FILES} 個，合計 20 MB`;
    };
    const drop = item => {
      files = files.filter(other => other !== item);
      item.node.remove();
      if (item.url) URL.revokeObjectURL(item.url);
      showSize();
    };
    picker.addEventListener('change', () => {
      const problems = new Set();
      for (const file of picker.files) {
        if (!TYPES.includes(file.type) || !file.size) problems.add(`「${file.name}」不是能上傳的格式（JPG、PNG、WebP、GIF、MP4、WebM）`);
        else if (files.length >= MAX_FILES) problems.add(ERRORS.too_many_files);
        else if (total() + file.size > MAX_BYTES) problems.add(`加入「${file.name}」會超過 20 MB`);
        else {
          const item = { file };
          const remove = button('cm-remove', '×', () => { if (!sending) drop(item); });
          remove.setAttribute('aria-label', `移除 ${file.name}`);
          item.node = el('div', 'cm-preview', el('span', '', file.name), remove);
          files.push(item);
          previews.append(item.node);
          // One at a time: thirty photos decoded together can exhaust a phone.
          preparing = preparing.then(async () => {
            if (!files.includes(item)) return;
            item.thumb = await thumbnail(file);
            if (!item.thumb?.blob || !files.includes(item)) return;
            item.url = URL.createObjectURL(item.thumb.blob);
            item.node.prepend(Object.assign(el('img'), { src: item.url, alt: '' }));
          });
        }
      }
      picker.value = '';
      note.textContent = [...problems].join('\n');
      showSize();
    });
    showSize();

    let sitekey = null, widget = null, token = '';
    dialog.verify = async () => {
      if (widget !== null) return;
      sitekey = (await getJson('/api/community/verification').catch(() => ({}))).sitekey || null;
      if (!sitekey || widget !== null) return;
      if (!window.turnstile) await new Promise(resolve => {
        const script = el('script');
        Object.assign(script, { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', onload: resolve, onerror: resolve });
        document.head.append(script);
      });
      if (!window.turnstile) { note.textContent = '人類驗證載入失敗，請重新整理頁面'; return; }
      if (widget === null) widget = window.turnstile.render(check, {
        sitekey, callback: value => { token = value; }, 'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; return true; }
      });
    };

    const upload = data => new Promise((resolve, reject) => {
      const request = new XMLHttpRequest(); // fetch cannot report how much has been sent
      request.open('POST', '/api/community/posts');
      request.responseType = 'json';
      request.upload.addEventListener('progress', event => { if (event.lengthComputable) progress.value = event.loaded / event.total; });
      request.addEventListener('load', () => request.status < 300 ? resolve(request.response || {}) : reject(refusal(request.response?.error)));
      request.addEventListener('error', () => reject(new Error('連線中斷，請再試一次')));
      request.send(data);
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (sending) return;
      note.textContent = '';
      if (!title.value.trim()) { title.focus(); return; }
      if (!isForum && !files.length) { note.textContent = '請加入至少一張圖片或一段影片'; return; }
      if (sitekey && !token) { note.textContent = '請先完成人類驗證'; return; }
      sending = submit.disabled = pick.disabled = true;
      progress.hidden = false;
      progress.removeAttribute('value');
      try {
        await preparing;
        const data = new FormData();
        data.set('kind', kind);
        if (isForum) data.set('category', topic.value);
        data.set('title', title.value);
        data.set('body', body.value);
        if (token) data.set('cf-turnstile-response', token);
        files.forEach(({ file, thumb }, index) => {
          data.append('media', file);
          if (!thumb) return;
          if (thumb.blob) data.append(`thumb-${index}`, thumb.blob, 'thumb');
          data.append(`width-${index}`, thumb.width);
          data.append(`height-${index}`, thumb.height);
        });
        const result = await upload(data);
        [...files].forEach(drop);
        form.reset();
        dialog.close();
        say(result.status === 'pending' ? '已送出，等待審核' : '已發布');
      } catch (error) { note.textContent = error.message; }
      finally {
        sending = submit.disabled = pick.disabled = false;
        progress.hidden = true;
        token = '';
        if (widget !== null) window.turnstile.reset(widget);
      }
    });
    return dialog;
  }

  /* ---------- Start ---------- */
  let id = location.pathname.match(/^\/(?:forum|gallery)\/([^/]+)\/?$/)?.[1];
  try { if (id) id = decodeURIComponent(id); } catch { /* a broken address is simply not found */ }
  if (!id && params.get('post')) { // links shared before posts had their own address
    id = params.get('post');
    history.replaceState(null, '', `/${kind}/${encodeURIComponent(id)}`);
  }
  if (id) {
    document.querySelector('.page-title').remove();
    document.body.classList.add('is-post');
    const back = link('/' + kind, `回到${NAME}`);
    // Going back keeps the visitor's filter and place in the list.
    back.addEventListener('click', event => {
      const from = document.referrer && new URL(document.referrer);
      if (event.ctrlKey || event.metaKey || event.shiftKey || !from || from.origin !== location.origin || from.pathname !== '/' + kind || history.length < 2) return;
      event.preventDefault();
      history.back();
    });
    root.prepend(el('p', 'cm-back', back));
    showOne(id);
  } else startList();
})();
