(() => {
  'use strict';
  const kind = document.body.classList.contains('gallery-page') ? 'gallery' : 'forum';
  const $ = (selector, root = document) => root.querySelector(selector);
  // Post actions show line icons (/assets/icons.svg) with a number; the label stays in aria-label.
  const ICON = (name) => `<svg class="icon" aria-hidden="true"><use href="/assets/icons.svg#i-${name}"/></svg>`;
  const action = (button, name, text) => { button.innerHTML = `${ICON(name)}<span class="num">${text}</span>`; };
  // Reactions are stored by emoji on the server; the page draws each as an icon.
  const REACTIONS = { '🍵': ['cup', '敬茶'], '❤️': ['heart', '喜歡'], '👏': ['thumb', '讚'], '🔥': ['flame', '熱門'], '😂': ['smile', '好笑'] };
  const feed = $('[data-community-feed]');
  if (!feed) return;
  const status = $('[data-community-status]');
  const dialog = $('[data-community-dialog]');
  const form = $('[data-community-form]');
  const fileInput = form.elements.media;
  const previews = $('[data-community-previews]');
  const fileSummary = $('[data-community-file-summary]');
  const feedback = $('[data-community-feedback]');
  const authError = $('[data-community-auth-error]');
  const verification = $('[data-community-verification]');
  const more = $('[data-community-more]');
  const MAX_BYTES = 20 * 1024 * 1024;
  const MAX_FILES = 30;
  const TYPES = new Set(['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']);
  const categories = [
    ['all','全部'], ['official','官方公告'], ['general','閒聊交流'], ['help','新手提問'],
    ['professions','職業與料理'], ['homes','家園與建築'],
    ['economy','交易與經濟'], ['pets','寵物與冒險'],
    ['pass','季節通行證'], ['suggestions','玩法建議']
  ];
  const categoryName = id => categories.find(x => x[0] === id)?.[1] || '玩家交流';
  const el = (tag, className, content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  };
  const say = text => window.dispatchEvent(new CustomEvent('teacafe-toast',{detail:text}));
  let turnstileSitekey = null, turnstileWidget = null, turnstileToken = '';
  const verificationReady = fetch('/api/community/verification').then(response => response.json()).then(data => {
    turnstileSitekey = data.sitekey || null;
    if (turnstileSitekey && verification) verification.hidden = false;
  }).catch(() => {});
  async function showVerification() {
    await verificationReady;
    if (!turnstileSitekey || !verification || turnstileWidget !== null) return;
    if (!window.turnstile) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.onload = resolve; script.onerror = reject;
        document.head.append(script);
      }).catch(() => { feedback.textContent = '人類驗證暫時無法載入，請稍後重試。'; });
    }
    if (!window.turnstile) return;
    turnstileWidget = window.turnstile.render(verification, {
      sitekey: turnstileSitekey, theme: 'auto',
      callback: token => { turnstileToken = token; },
      'expired-callback': () => { turnstileToken = ''; },
      'error-callback': () => { turnstileToken = ''; feedback.textContent = '驗證失敗，請重新整理驗證。'; return true; }
    });
  }
  function resetVerification() {
    turnstileToken = '';
    if (turnstileWidget !== null) window.turnstile?.reset(turnstileWidget);
  }
  const fmt = value => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(+date) ? '' : date.toLocaleString('zh-TW',{dateStyle:'medium',timeStyle:'short'});
  };
  let configured = false;
  let cursor = null;
  let loadVersion = 0;
  let posts = [];
  let activeCategory = new URL(location.href).searchParams.get('category') || 'all';
  let search = '';
  let linkedPost = new URL(location.href).searchParams.get('post');   // shared links and the home wall open one post
  let objectUrls = [];

  const loginUrl = '/api/auth/login?return=' + encodeURIComponent(location.pathname + location.search);
  function showLoginError(container) {
    if (!container) return;
    container.replaceChildren();
    const message = el(container.tagName === 'P' ? 'span' : 'p', '', '創建失敗，請先登入網站後再嘗試');
    const link = el('a', '', '要登入嗎？點我登入');
    link.href = loginUrl;
    container.append(message, link);
    container.hidden = false;
  }
  async function auth(redirect = true) {
    const state = await window.TeaCafeAuth?.ready;
    if (!state?.authenticated) {
      if (redirect) location.href = loginUrl;
      return false;
    }
    return true;
  }
  function cleanupPreviews() {
    objectUrls.forEach(url => URL.revokeObjectURL(url));
    objectUrls = [];
    previews.replaceChildren();
  }
  function selectedFiles() {
    const files = [...fileInput.files];
    const total = files.reduce((sum,file) => sum + file.size,0);
    const invalid = files.find(file => !TYPES.has(file.type) || !file.size);
    const valid = files.length <= MAX_FILES && total <= MAX_BYTES && !invalid;
    fileSummary.textContent = `${files.length} / ${MAX_FILES} 個檔案 · ${(total / 1048576).toFixed(2)} / 20 MiB（${Math.max(0,(MAX_BYTES-total)/1048576).toFixed(2)} MiB 可用）`;
    feedback.textContent = files.length > MAX_FILES ? `每篇最多可附上 ${MAX_FILES} 個檔案。` : total > MAX_BYTES ? '附件合計不得超過 20 MiB，請移除部分檔案或壓縮影片後再送出。' : invalid ? `「${invalid.name}」不是支援的照片／影片，或檔案為空。` : '';
    return valid;
  }
  fileInput.addEventListener('change', () => {
    cleanupPreviews();
    selectedFiles();
    for (const file of fileInput.files) {
      if (!TYPES.has(file.type) || !file.size || file.size > MAX_BYTES) continue;
      const url = URL.createObjectURL(file);
      objectUrls.push(url);
      const figure = el('figure','community-preview');
      const media = document.createElement(file.type.startsWith('video/') ? 'video' : 'img');
      media.src = url;
      if (media.tagName === 'VIDEO') { media.controls = true; media.preload = 'metadata'; }
      else media.alt = file.name;
      figure.append(media,el('figcaption','',file.name));
      previews.append(figure);
    }
  });
  dialog.addEventListener('close',cleanupPreviews);
  document.querySelectorAll('[data-community-close]').forEach(button => button.addEventListener('click',()=>dialog.close()));
  $('[data-community-create]')?.addEventListener('click',async()=>{
    if (!await auth(false)) { showLoginError(authError); return; }
    if (authError) authError.hidden = true;
    if (!configured) { say('資料庫與媒體儲存空間尚未連接'); return; }
    form.reset(); feedback.textContent=''; fileSummary.textContent=''; cleanupPreviews();
    if (kind === 'forum') form.elements.category.value = ['all','official'].includes(activeCategory) ? 'general' : activeCategory;
    dialog.showModal();
    showVerification();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!await auth(false)) { showLoginError(feedback); return; }
    await verificationReady;
    if (turnstileSitekey && !turnstileToken) { feedback.textContent = '請先完成人類驗證，再送出貼文。'; return; }
    if (!selectedFiles()) return;
    if (kind === 'gallery' && !fileInput.files.length) { feedback.textContent = '相冊貼文至少需要一張圖片或一段影片。'; return; }
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true; feedback.textContent='上傳中…';
    const data = new FormData(form);
    data.set('kind',kind);
    if (turnstileSitekey) data.set('cf-turnstile-response', turnstileToken);
    try {
      const response = await fetch('/api/community/posts',{method:'POST',body:data});
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) { showLoginError(feedback); return; }
      if (!response.ok) throw new Error(result.error === 'human_verification_required' ? '人類驗證未通過或已過期，請重新驗證。' : result.error === 'too_many_files' ? `每篇最多可附上 ${MAX_FILES} 個檔案。` : response.status === 413 || result.error === 'files_too_large' ? '附件合計不得超過 20 MiB。' : result.error === 'post_rate_limited' ? '請稍等 30 秒再發文。' : result.error === 'moderation_not_configured' ? '官方尚未設定審核人員，暫時無法發文。' : result.error === 'unsupported_media_type' || result.error === 'invalid_media_content' ? '照片或影片格式不支援，請使用 JPG、PNG、WebP、GIF、MP4 或 WebM。' : '送出失敗，請稍後再試。');
      dialog.close(); form.reset(); await load(true); say(result.status === 'pending' ? '已送出審核，通過後會公開。' : '貼文已發布');
    } catch (error) { feedback.textContent=error.message; }
    finally { submit.disabled=false; resetVerification(); }
  });

  const lightbox = el('dialog','community-lightbox');
  const lightboxClose = el('button','community-lightbox-close','×');
  lightboxClose.type = 'button'; lightboxClose.setAttribute('aria-label','關閉圖片');
  const lightboxImage = el('img','community-lightbox-image');
  lightbox.append(lightboxClose,lightboxImage); document.body.append(lightbox);
  lightboxClose.addEventListener('click',()=>lightbox.close());
  lightbox.addEventListener('click',event=>{if(event.target===lightbox)lightbox.close()});
  function openLightbox(url, title) {
    lightboxImage.src=url; lightboxImage.alt=title || '玩家上傳的圖片'; lightbox.showModal();
  }

  function mediaPanel(post) {
    const items = Array.isArray(post.media) ? post.media : post.image_url ? [{url:post.image_url,type:'image/webp'}] : [];
    if (!items.length) return null;
    const shell = el('div','post-media-shell');
    const stage = el('div','post-media-stage');
    const previous = el('button','post-media-arrow','‹'); previous.type='button'; previous.setAttribute('aria-label','上一個媒體');
    const next = el('button','post-media-arrow','›'); next.type='button'; next.setAttribute('aria-label','下一個媒體');
    const counter = el('span','post-media-count');
    let index=0;
    function show() {
      const item=items[index];
      const media=document.createElement(item.type?.startsWith('video/')?'video':'img');
      media.src=item.url; media.className='post-media';
      if (media.tagName==='VIDEO') { media.controls=true; media.preload='metadata'; }
      else { media.alt=post.title || '玩家上傳的圖片'; media.loading='lazy'; }
      if (media.tagName==='IMG') {
        const zoom=el('button','post-media-zoom'); zoom.type='button'; zoom.setAttribute('aria-label','放大圖片');
        zoom.append(media); zoom.addEventListener('click',()=>openLightbox(item.url,post.title)); stage.replaceChildren(zoom);
      } else stage.replaceChildren(media);
      counter.textContent=`${index+1} / ${items.length}`;
      previous.hidden=next.hidden=counter.hidden=items.length<2;
    }
    previous.addEventListener('click',()=>{index=(index-1+items.length)%items.length;show()});
    next.addEventListener('click',()=>{index=(index+1)%items.length;show()});
    shell.append(stage,previous,next,counter); show();
    return shell;
  }
  async function commentsFor(post, host) {
    host.replaceChildren(el('p','post-comment-empty','讀取留言中…'));
    if (!configured || post.demo) { host.replaceChildren(el('p','post-comment-empty','後端連接後開放留言。')); return; }
    try {
      const response=await fetch(`/api/community/comments?post=${encodeURIComponent(post.id)}`);
      if (!response.ok) throw new Error();
      const data=await response.json();
      const comments=Array.isArray(data.comments)?data.comments:[];
      host.replaceChildren(...comments.map(comment=>{
        const row=el('div','post-comment');
        const name=el('strong','',comment.author_name||comment.author_username||'玩家');
        const body=el('span','',comment.body);
        row.append(name,body);
        const viewer=window.TeaCafeAuth?.getState();
        if (viewer?.authenticated && (String(viewer.user?.id)===String(comment.author_id) || viewer.is_official)) {
          const remove=el('button','comment-delete'); remove.type='button'; remove.setAttribute('aria-label','刪除留言');
          remove.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="trash-lid" d="M4 6h16M9 4h6"/><path d="M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg><span>刪除</span>';
          remove.addEventListener('click',()=>{
            if (row.querySelector('.comment-delete-confirm')) return;
            const confirm=el('span','comment-delete-confirm');
            const prompt=el('span','','確定刪除？');
            const yes=el('button','','刪除'); yes.type='button';
            const no=el('button','','取消'); no.type='button';
            no.addEventListener('click',()=>confirm.remove());
            yes.addEventListener('click',async()=>{
              yes.disabled=true;
              try {
                const response=await fetch('/api/community/comments',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:comment.id})});
                if(!response.ok)throw new Error();
                await commentsFor(post,host);
                const counter = host.closest('.community-post')?.querySelector('[aria-label="留言"]'); if (counter) action(counter, 'message', post.comment_count);
                say('留言已刪除');
              } catch { yes.disabled=false; say('刪除失敗，請稍後再試'); }
            });
            confirm.append(prompt,yes,no); row.append(confirm); yes.focus();
          });
          row.append(remove);
        }
        return row;
      }));
      if (!comments.length) host.append(el('p','post-comment-empty','還沒有留言，來當第一位吧。'));
      post.comment_count=comments.length;
    } catch { host.replaceChildren(el('p','post-comment-empty','留言暫時無法讀取。')); }
  }
  function card(post) {
    const article=el('article','community-post'); article.id=`post-${post.id}`;
    const head=el('header','post-head');
    const avatar=el('img','post-avatar'); avatar.src=post.author_avatar_url||'/image/logo.png'; avatar.alt=''; avatar.loading='lazy';
    const byline=el('div','post-byline');
    byline.append(el('strong','',post.author_name||post.author_username||'TeaCafe'),el('small','',fmt(post.created_at)));
    const headMain=el('div','post-head-main'); headMain.append(byline);
    if (kind==='forum') headMain.append(el('h2','post-title',post.title));
    head.append(avatar,headMain);
    if (kind==='forum') head.append(el('span','post-category',categoryName(post.category)));
    article.append(head);
    const media=mediaPanel(post); if (media) article.append(media);
    const content=el('div','post-content');
    if(kind==='gallery') content.append(el('h2','',post.title));
    content.append(el('p','',post.body||'')); article.append(content);
    const actions=el('div','post-actions');
    const like=el('button','post-action'); action(like,'heart',Number(post.like_count)||0); like.type='button';
    like.setAttribute('aria-label','按讚'); like.setAttribute('aria-pressed',post.liked?'true':'false');
    const comment=el('button','post-action'); action(comment,'message',Number(post.comment_count)||0); comment.type='button'; comment.setAttribute('aria-label','留言');
    const share=el('button','post-action'); action(share,'share','分享'); share.type='button';
    actions.append(like,comment,share); article.append(actions);
    if (configured && !post.demo) {
      const reactionBar=el('div','post-reactions'); reactionBar.setAttribute('aria-label','貼文表情反應');
      const emojis=['🍵','❤️','👏','🔥','😂'];
      const buttons=new Map();
      const paint=(counts={},mine=[])=>{
        for(const emoji of emojis){const button=buttons.get(emoji);action(button,REACTIONS[emoji][0],Number(counts[emoji]||0));button.setAttribute('aria-pressed',mine.includes(emoji)?'true':'false');}
      };
      for(const emoji of emojis){
        const button=el('button','post-reaction');action(button,REACTIONS[emoji][0],0);button.type='button';button.setAttribute('aria-label',`回應：${REACTIONS[emoji][1]}`);button.setAttribute('aria-pressed','false');
        buttons.set(emoji,button);reactionBar.append(button);
        button.addEventListener('click',async()=>{
          if(!await auth())return;
          button.disabled=true;
          try {
            const response=await fetch('/api/community/reactions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({postId:post.id,emoji})});
            if(!response.ok)throw new Error();
            const result=await response.json();
            const mine=emojis.filter(item=>buttons.get(item).getAttribute('aria-pressed')==='true');
            if(result.selected&&!mine.includes(emoji))mine.push(emoji);
            else if(!result.selected&&mine.includes(emoji))mine.splice(mine.indexOf(emoji),1);
            paint(result.counts,mine);
            button.classList.remove('is-popping'); void button.offsetWidth; button.classList.add('is-popping');
          } catch { say('表情回應暫時無法使用'); }
          finally { button.disabled=false; }
        });
      }
      article.append(reactionBar);
      fetch(`/api/community/reactions?post=${encodeURIComponent(post.id)}`).then(response=>{if(!response.ok)throw new Error();return response.json()}).then(result=>paint(result.counts,result.mine)).catch(()=>{reactionBar.hidden=true});
    }
    const commentArea=el('div','post-comments'); commentArea.hidden=true;
    const commentList=el('div','post-comment-list');
    const commentForm=el('form','post-comment-form');
    const input=el('textarea'); input.name='body'; input.maxLength=1000; input.rows=2; input.placeholder='留下留言…'; input.setAttribute('aria-label','留言內容');
    const send=el('button','mc-button','發布'); send.type='submit';
    commentForm.append(input,send); commentArea.append(commentList,commentForm); article.append(commentArea);
    comment.addEventListener('click',()=>{commentArea.hidden=!commentArea.hidden;if (!commentArea.hidden) commentsFor(post,commentList)});
    like.addEventListener('click',async()=>{
      if (!configured || post.demo) {say('後端連接後開放按讚');return;}
      if (!await auth()) return;
      const target=post.liked!==true;
      try {const response=await fetch('/api/community/likes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({postId:post.id,liked:target})});if(!response.ok)throw new Error();const data=await response.json();post.liked=data.liked;post.like_count=data.like_count;action(like,'heart',data.like_count);like.setAttribute('aria-pressed',data.liked?'true':'false')}catch{say('按讚失敗，請稍後再試')}
    });
    commentForm.addEventListener('submit',async event=>{
      event.preventDefault(); if (!configured || post.demo) {say('後端連接後開放留言');return;}
      if (!await auth()) return;
      const body=input.value.trim(); if(!body)return;
      send.disabled=true;
      try {const response=await fetch('/api/community/comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({postId:post.id,body})});if(!response.ok)throw new Error();input.value='';await commentsFor(post,commentList);action(comment,'message',post.comment_count);say('留言已發布')}catch{say('留言失敗，請稍後再試')}finally{send.disabled=false}
    });
    share.addEventListener('click',async()=>{
      const url=new URL(location.pathname,location.origin);url.searchParams.set('post',post.id);
      try {if(navigator.share)await navigator.share({title:post.title,url:url.href});else {await navigator.clipboard.writeText(url.href);say('貼文連結已複製')}if(configured&&!post.demo&&window.TeaCafeAuth?.getState()?.authenticated)fetch('/api/community/shares',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({postId:post.id})}).catch(()=>{})}catch(error){if(error.name!=='AbortError')say('無法分享連結')}
    });
    return article;
  }
  function redraw() {
    let visible=posts;
    if(kind==='forum'&&activeCategory!=='all')visible=visible.filter(post=>post.category===activeCategory);
    if(search)visible=visible.filter(post=>`${post.title} ${post.body}`.toLocaleLowerCase().includes(search));
    feed.replaceChildren(...visible.map(card));
    if(!visible.length)feed.append(el('div','community-empty',configured?'這裡還沒有貼文，等玩家分享第一篇。':'目前無法讀取貼文。'));
  }
  // The linked post may be older than the first page: fetch it by ID and put it first.
  async function findLinked() {
    const url=new URL('/api/community/posts',location.origin);url.searchParams.set('kind',kind);url.searchParams.set('id',linkedPost);
    const data=await fetch(url,{headers:{Accept:'application/json'}}).then(response=>response.ok?response.json():null).catch(()=>null);
    return {post:data?.posts?.[0],note:data?'找不到這篇貼文，可能已移除或尚未公開。':'這篇貼文暫時無法載入。'};
  }
  async function load(reset=false) {
    if(reset){cursor=null;posts=[];loadVersion++;}
    const version=loadVersion;
    status.textContent='讀取貼文中…';
    more.disabled=true;
    try {
      const url=new URL('/api/community/posts',location.origin);url.searchParams.set('kind',kind);if(cursor)url.searchParams.set('cursor',cursor);if(search)url.searchParams.set('q',search);
      if(kind==='forum'&&activeCategory!=='all')url.searchParams.set('category',activeCategory);
      const response=await fetch(url,{headers:{Accept:'application/json'}});
      const data=response.ok?await response.json():{configured:false,posts:[]};
      if(version!==loadVersion)return;
      configured=Boolean(data.configured);
      const page=Array.isArray(data.posts)?data.posts:[];
      let note='';
      if(configured&&linkedPost&&!page.some(post=>post.id===linkedPost)){
        const found=await findLinked();
        if(version!==loadVersion)return;
        if(found.post)page.unshift(found.post);else note=found.note;
      }
      const known=new Set(posts.map(post=>post.id));
      posts.push(...page.filter(post=>!known.has(post.id)));cursor=data.next_cursor||null;
      status.textContent=!configured?'資料庫目前無法使用。':note||(posts.length?'':'目前還沒有貼文。');
      more.hidden=!cursor;redraw();
      if(configured&&linkedPost){document.getElementById(`post-${linkedPost}`)?.scrollIntoView({block:'center'});linkedPost=null;}
    } catch {if(version!==loadVersion)return;status.textContent='貼文暫時無法載入。';feed.replaceChildren();}
    finally {if(version===loadVersion)more.disabled=false;}
  }
  more.addEventListener('click',()=>load());
  let searchTimer;
  $('[data-community-search]')?.addEventListener('input',event=>{search=event.target.value.trim().slice(0,80).toLocaleLowerCase();clearTimeout(searchTimer);searchTimer=setTimeout(()=>load(true),300)});
  const nav=$('[data-community-categories]');
  if(nav){
    const select=$('[data-community-category]');
    select.replaceChildren(...categories.filter(x=>!['all','official'].includes(x[0])).map(([id,name])=>{const option=el('option','',name);option.value=id;return option}));
    for(const [id,name] of categories){const button=el('button',activeCategory===id?'active':'',name);button.type='button';button.addEventListener('click',()=>{activeCategory=id;nav.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===button));const pageUrl=new URL(location.href);if(id==='all')pageUrl.searchParams.delete('category');else pageUrl.searchParams.set('category',id);history.replaceState(null,'',pageUrl);load(true)});nav.append(button)}
  }
  load(true);
})();
