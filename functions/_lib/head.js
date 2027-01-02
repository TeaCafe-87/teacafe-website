const SITE = '｜TeaCafe 茶咖暖居';
const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const short = text => { const words = [...text.replace(/\s+/g, ' ').trim()]; return words.length > 90 ? words.slice(0, 89).join('') + '…' : words.join(''); };

// One item shown by a page that lists many: the same HTML with the item's own title, first words, address and
// picture in its head, for link previews and search engines. All values are plain text.
export function itemPage(page, html, { title, text = '', path, image }) {
  const full = escape(title + SITE), words = escape(short(text)), url = `https://teacafe.xyz${path}`;
  const swap = (name, value) => head => value ? head.replace(new RegExp(`content="[^"]*"( (?:name|property)="${name}")|((?:name|property)="${name}" )content="[^"]*"`), (_, after = '', before = '') => `${before}content="${value}"${after}`) : head;
  const at = html.indexOf('</head>');
  const head = [['description', words], ['og:title', full], ['og:description', words], ['og:url', url], ['twitter:title', full], ['twitter:description', words],
    ...(image ? ['og:image', 'twitter:image'].map(name => [name, `https://teacafe.xyz${image}`]).concat([['og:image:alt', escape(title)]]) : [])]
    .reduce((out, [name, value]) => swap(name, value)(out), html.slice(0, at))
    .replace(/<title>[^<]*/, () => `<title>${full}`)
    .replace(/<link href="[^"]*" rel="canonical"/, () => `<link href="${url}" rel="canonical"`);
  const headers = new Headers(page.headers);
  for (const name of ['ETag', 'Content-Length', 'Content-Encoding', 'Last-Modified']) headers.delete(name); // they describe the list page
  return new Response(head + html.slice(at), { headers });
}

// The list page `/kind` for one item. Without a database, or when it fails, the page goes out unchanged and its script tells the visitor.
export async function pageOf(kind, { request, env }, find) {
  const page = await env.ASSETS.fetch(new URL(`/${kind}`, request.url));
  const item = env.DB ? await find().catch(() => undefined) : undefined;
  if (item === undefined) return page;
  if (!item) return new Response(page.body, { status: 404, headers: page.headers });
  return itemPage(page, await page.text(), item);
}
