-- Announcements for /news. Admins write them in /admin; published_at in the future works as a schedule.
CREATE TABLE IF NOT EXISTS news_items (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('important','update','maintenance','event','issue','devlog')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  published_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','hidden')),
  updated_at TEXT NOT NULL,
  discord_synced_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_news_published ON news_items(status, published_at DESC);
