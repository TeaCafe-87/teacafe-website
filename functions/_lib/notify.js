export const notificationsSince = () => new Date(Date.now() - 90 * 86400000).toISOString();

export const forgetOldNotices = env => env.DB.prepare('DELETE FROM notifications WHERE created_at<=?').bind(notificationsSince()).run();

// Tells one member something. A second unread notice of the same type for the same page raises its count.
// Never throws: a notice that cannot be stored must not undo the work it reports.
export async function notify(env, { member, type, title, detail = null, href }) {
  try {
    await forgetOldNotices(env);
    await env.DB.prepare(`INSERT INTO notifications (id,member_id,type,title,detail,href,created_at) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(member_id,type,href) WHERE read_at IS NULL DO UPDATE SET title=excluded.title,detail=excluded.detail,created_at=excluded.created_at,count=count+1`)
      .bind(crypto.randomUUID(), String(member), type, title, detail, href, new Date().toISOString()).run();
  } catch (error) { console.error('Could not store a notification', error); }
}

// 0 before migration 0012 as well, so signing in never depends on it.
export async function unreadCount(env, user) {
  if (!env.DB) return 0;
  try {
    const row = await env.DB.prepare('SELECT COUNT(*) count FROM notifications WHERE member_id=? AND read_at IS NULL AND created_at>?').bind(String(user.id), notificationsSince()).first();
    return Number(row?.count || 0);
  } catch { return 0; }
}
