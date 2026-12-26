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
  const dateOf = item => {
    const time = el('time', 'cm-date', new Date(item.created_at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }).replaceAll('-', '.'));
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
  return { el, button, icon, count, link, dateOf, say, getJson, openDialog, enlarge, coverOf };
})();
