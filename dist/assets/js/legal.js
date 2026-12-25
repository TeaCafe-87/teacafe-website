// Terms, privacy and cookies: the address (#terms, #privacy, #cookies) picks the document shown.
// Without this script all three are on the page, one after the other.
(() => {
  'use strict';
  const root = document.querySelector('[data-legal]');
  if (!root) return;
  const docs = [...root.querySelectorAll('.legal-doc')];
  const links = root.querySelectorAll('.legal-nav a');
  const show = () => {
    const current = docs.find(doc => '#' + doc.id === location.hash) || docs[0];
    for (const doc of docs) doc.hidden = doc !== current;
    for (const link of links) {
      if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    document.title = `${current.querySelector('h2').textContent}｜TeaCafe 茶咖暖居`;
  };
  show();
  // The browser cannot scroll to a document that was still hidden when the link was followed.
  addEventListener('hashchange', () => { show(); docs.find(doc => !doc.hidden).scrollIntoView({ behavior: 'instant' }); });
})();
