-- Run once, after 0002. Adds what /news needs to the existing news_items; rows and old columns stay.
-- Older rows become 版本更新 and can be changed in /admin. A published_at in the future works as a schedule.
ALTER TABLE news_items ADD COLUMN category TEXT NOT NULL DEFAULT 'update'
  CHECK (category IN ('important','update','maintenance','event','issue','devlog'));
ALTER TABLE news_items ADD COLUMN updated_at TEXT;
ALTER TABLE news_items ADD COLUMN discord_synced_at TEXT;
