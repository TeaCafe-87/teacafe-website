// Small building blocks shared by the forum, the gallery and the resident centre. The look is in community.css (.cm-page).
// Text always goes in as text, never as markup.
window.TeaUI = (() => {
  'use strict';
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
  // Within a week the time says how long ago it was; the exact time is in the tooltip. Receipts always show the date.
  const ago = new Intl.RelativeTimeFormat('zh-TW');
  const dateOf = (item, exact) => {
    const at = new Date(item.created_at);
    const minutes = Math.max(0, Math.floor((Date.now() - at) / 60000));
    const text = exact || minutes >= 7 * 1440 ? at.toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }).replaceAll('-', '.')
      : minutes < 1 ? '剛剛' : minutes < 60 ? ago.format(-minutes, 'minute') : minutes < 1440 ? ago.format(-Math.floor(minutes / 60), 'hour') : ago.format(-Math.floor(minutes / 1440), 'day');
    const time = el('time', 'cm-date', text);
    time.title = at.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'medium', timeStyle: 'short' });
    time.dateTime = item.created_at;
    return time;
  };
  const say = text => dispatchEvent(new CustomEvent('teacafe-toast', { detail: text }));
  const getJson = async url => {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw Object.assign(new Error('request failed'), { status: response.status });
    return response.json();
  };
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
  // Grey shapes where the content will stand, with one light passing over them (.sk in site.css).
  const bars = (...widths) => el('div', 'sk-bars', ...widths.map(width => { const bar = el('i'); bar.style.width = width; return bar; }));
  const skeleton = {
    of: (...shapes) => el('div', 'sk', el('span', 'sk-text', '讀取中'), ...shapes),
    rows: count => skeleton.of(...Array.from({ length: count }, () => el('div', 'cm-row', bars('46%', '24%')))),
    comments: count => skeleton.of(...Array.from({ length: count }, () => el('div', 'cm-comment', el('i', 'sk-dot'), bars('30%', '80%')))),
    post: picture => {
      const words = el('div', '', el('div', 'cm-author', el('i', 'sk-dot'), bars('9em', '6em')), bars('100%', '100%', '78%', '54%'));
      return skeleton.of(picture ? el('div', 'cm-post-gallery', el('i', 'sk-pic'), words) : words);
    }
  };
  // The button says it worked, for a moment, before the dialog closes or the form is ready again.
  function done(node, text) {
    node.classList.remove('is-sending');
    node.classList.add('is-done');
    node.textContent = text;
    return new Promise(resolve => setTimeout(resolve, 800));
  }
  // `from` is the picture that was pressed: the large one grows out of its place.
  function enlarge(src, alt, from) {
    const img = el('img');
    Object.assign(img, { src, alt });
    const dialog = el('dialog', 'cm-lightbox', img, button('cm-close', '×'));
    dialog.setAttribute('aria-label', alt);
    dialog.querySelector('button').setAttribute('aria-label', '關閉');
    dialog.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    if (!from?.naturalWidth || document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const small = from.getBoundingClientRect(), large = img.getBoundingClientRect(), ratio = from.naturalWidth / from.naturalHeight;
    const width = box => Math.min(box.width, box.height * ratio); // both pictures are fitted whole into their boxes
    const x = small.x + small.width / 2 - large.x - large.width / 2, y = small.y + small.height / 2 - large.y - large.height / 2;
    img.animate([{ transform: `translate(${x}px, ${y}px) scale(${width(small) / width(large)})` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  }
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
  return { el, button, icon, count, link, dateOf, say, getJson, openDialog, enlarge, coverOf, skeleton, done };
})();
