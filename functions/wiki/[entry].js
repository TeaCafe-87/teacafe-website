import { itemPage } from '../_lib/head.js';

// /wiki/<chapter or entry> is the encyclopedia itself; wiki-reader.js opens the entry named in the path.
export async function onRequestGet({ request, env, params, next }) {
  const id = params.entry;
  // /wiki/commands is a page of its own, and an address nothing answers to gets the 404 page.
  if (!/^[a-z-]+$/.test(id) || id === 'commands') return next();
  const page = await env.ASSETS.fetch(new URL('/wiki', request.url));
  const html = await page.text();
  const found = html.match(new RegExp(`<h[23] id="${id}">([^<]+)</h[23]>([^]*?)(?=<h[23]|</article>)`));
  if (!found) return next();
  const plain = text => text.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  return itemPage(page, html, { title: plain(found[1]), text: plain(found[2].match(/<p>([^]*?)<\/p>/)?.[1] || ''), path: `/wiki/${id}` });
}
