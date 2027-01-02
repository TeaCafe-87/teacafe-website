// /wiki/<chapter or entry> is the encyclopedia itself; wiki-reader.js opens the entry named in the path.
// The head carries that entry's own title and first words, for link previews and search engines.
const SITE = '｜TeaCafe 茶咖暖居';

export async function onRequestGet({ request, env, params, next }) {
  const id = params.entry;
  // /wiki/commands is a page of its own, and an address nothing answers to gets the 404 page.
  if (!/^[a-z-]+$/.test(id) || id === 'commands') return next();
  const page = await env.ASSETS.fetch(new URL('/wiki', request.url));
  const html = await page.text();
  const found = html.match(new RegExp(`<h[23] id="${id}">([^<]+)</h[23]>([^]*?)(?=<h[23]|</article>)`));
  if (!found) return next();
  const title = found[1] + SITE, url = `https://teacafe.xyz/wiki/${id}`;
  // The first paragraph is the page's own HTML, so its text is already escaped for an attribute except for quotes.
  const text = (found[2].match(/<p>([^]*?)<\/p>/)?.[1] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').replace(/"/g, '&quot;').trim();
  const words = text.length > 90 ? `${text.slice(0, 89).replace(/&\w*$/, '')}…` : text;
  const swap = (name, value) => head => value ? head.replace(new RegExp(`content="[^"]*"( (?:name|property)="${name}")`), (_, rest) => `content="${value}"${rest}`) : head;
  const at = html.indexOf('</head>');
  const head = [['description', words], ['og:title', title], ['og:description', words], ['og:url', url], ['twitter:title', title], ['twitter:description', words]]
    .reduce((out, [name, value]) => swap(name, value)(out), html.slice(0, at))
    .replace(/<title>[^<]*/, () => `<title>${title}`)
    .replace('<link href="https://teacafe.xyz/wiki" rel="canonical"/>', `<link href="${url}" rel="canonical"/>`);
  const headers = new Headers(page.headers);
  for (const name of ['ETag', 'Content-Length', 'Content-Encoding', 'Last-Modified']) headers.delete(name); // they describe /wiki, not this page
  return new Response(head + html.slice(at), { headers });
}
