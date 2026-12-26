-- Run once, after 0011. Resident centre: notifications. Nothing existing changes.
-- type: approved, rejected, comment (later: ticket, order). Rows older than 90 days are deleted whenever one is added or a list is read.
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT,
  href TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  read_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_notifications_member ON notifications(member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_age ON notifications(created_at);
-- One unread row per page and kind: more comments on the same post raise its count.
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(member_id, type, href) WHERE read_at IS NULL;
