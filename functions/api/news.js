import { json } from '../_lib/community.js';

export const NEWS_CATEGORIES = {
  important: '重要公告', update: '版本更新', maintenance: '維護通知',
  event: '活動', issue: '已知問題', devlog: '開發日誌'
};

// GET /api/news → newest published items; GET /api/news?id=… → one item.
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ configured: false, items: [] });
  const id = new URL(request.url).searchParams.get('id');
  const now = new Date().toISOString();
  try {
    if (id) {
      const item = await env.DB.prepare("SELECT id,category,title,body,published_at FROM news_items WHERE id=? AND status='published' AND published_at<=?")
        .bind(id, now).first();
      return item ? json({ configured: true, item }) : json({ error: 'not_found' }, 404);
    }
    // shortcut: newest 100 only; add a cursor once there are more announcements than that.
    const rows = await env.DB.prepare("SELECT id,category,title,body,published_at FROM news_items WHERE status='published' AND published_at<=? ORDER BY published_at DESC LIMIT 100")
      .bind(now).all();
    return json({ configured: true, items: rows.results || [] });
  } catch {
    // 0010_news.sql not applied yet.
    return json({ configured: false, items: [] });
  }
}
