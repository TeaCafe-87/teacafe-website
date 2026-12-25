import { json } from '../_lib/community.js';

export const NEWS_CATEGORIES = {
  important: '重要公告', update: '版本更新', maintenance: '維護通知',
  event: '活動', issue: '已知問題', devlog: '開發日誌'
};
// An image is a line of its own in the body: ![說明](<uuid>-<width>x<height>.<ext>), uploaded by api/admin/news-media.js.
export const NEWS_IMAGE_NAME = /^[0-9a-f-]{36}-\d{1,5}x\d{1,5}\.(?:jpg|png|webp|gif)$/;

const PAGE_SIZE = 10;
const COLUMNS = 'id,category,title,body,published_at';
const LIVE = "status='published' AND published_at<=?";

// GET /api/news?category=&cursor= → newest first, ten at a time; GET /api/news?id= → one item and its neighbours.
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ configured: false, items: [], categories: [], next_cursor: null });
  const query = new URL(request.url).searchParams;
  const id = query.get('id');
  const category = query.get('category');
  const cursor = query.get('cursor');
  if (category && !Object.hasOwn(NEWS_CATEGORIES, category)) return json({ error: 'invalid_category' }, 400);
  const now = new Date().toISOString();
  const select = (sql, ...values) => env.DB.prepare(sql).bind(...values);
  try {
    if (id) {
      const item = await select(`SELECT ${COLUMNS} FROM news_items WHERE id=? AND ${LIVE}`, id, now).first();
      if (!item) return json({ error: 'not_found' }, 404);
      const at = [now, item.published_at, item.published_at, item.id];
      const [newer, older] = await Promise.all([
        select(`SELECT id,title FROM news_items WHERE ${LIVE} AND (published_at>? OR (published_at=? AND id>?)) ORDER BY published_at,id LIMIT 1`, ...at).first(),
        select(`SELECT id,title FROM news_items WHERE ${LIVE} AND (published_at<? OR (published_at=? AND id<?)) ORDER BY published_at DESC,id DESC LIMIT 1`, ...at).first()
      ]);
      return json({ configured: true, item, newer, older });
    }
    const where = [LIVE];
    const values = [now];
    if (category) { where.push('category=?'); values.push(category); }
    if (cursor) {
      const split = cursor.lastIndexOf('|');
      if (split < 1) return json({ error: 'invalid_cursor' }, 400);
      const time = cursor.slice(0, split);
      where.push('(published_at<? OR (published_at=? AND id<?))');
      values.push(time, time, cursor.slice(split + 1));
    }
    const [rows, used] = await Promise.all([
      select(`SELECT ${COLUMNS} FROM news_items WHERE ${where.join(' AND ')} ORDER BY published_at DESC,id DESC LIMIT ${PAGE_SIZE + 1}`, ...values).all(),
      select(`SELECT DISTINCT category FROM news_items WHERE ${LIVE}`, now).all()
    ]);
    const items = rows.results.slice(0, PAGE_SIZE);
    const last = items.at(-1);
    return json({
      configured: true, items,
      categories: Object.keys(NEWS_CATEGORIES).filter(key => used.results.some(row => row.category === key)),
      next_cursor: rows.results.length > PAGE_SIZE ? `${last.published_at}|${last.id}` : null
    });
  } catch {
    return json({ error: 'storage_failed' }, 503);
  }
}
