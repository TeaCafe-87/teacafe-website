import { pageOf } from '../_lib/head.js';

// /news/<id> is the news page itself; news.js reads the id from the path.
export const onRequestGet = context => pageOf('news', context, async () => {
  const item = await context.env.DB.prepare("SELECT title,body FROM news_items WHERE id=? AND status='published' AND published_at<=?").bind(context.params.id, new Date().toISOString()).first();
  const picture = item?.body.match(/!\[[^\]]*\]\(([^)]+)\)/)?.[1];
  return item && { title: item.title, text: item.body.replace(/!\[[^\]]*\]\([^)]*\)/g, ''), path: `/news/${encodeURIComponent(context.params.id)}`, image: picture && `/api/news/media/${picture}` };
});
