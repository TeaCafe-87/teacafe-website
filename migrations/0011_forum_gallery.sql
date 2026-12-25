-- Run once, after 0010 (and before 0012). Forum and gallery: reports, reasons for a rejection, thumbnails,
-- and when a member joined the Discord server. Every existing row stays.
ALTER TABLE community_posts ADD COLUMN reject_reason TEXT;
-- Set while a post is hidden by reports and waits for an official; cleared by the decision.
ALTER TABLE community_posts ADD COLUMN held_at TEXT;

ALTER TABLE community_media ADD COLUMN thumb_key TEXT;
ALTER TABLE community_media ADD COLUMN width INTEGER;
ALTER TABLE community_media ADD COLUMN height INTEGER;

-- NULL: not in the Discord server at the last login.
ALTER TABLE site_members ADD COLUMN guild_joined_at TEXT;

CREATE TABLE IF NOT EXISTS community_reports (
  post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  PRIMARY KEY (post_id, reporter_id)
);
CREATE INDEX IF NOT EXISTS idx_community_reports_open ON community_reports(created_at) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_community_reports_reporter ON community_reports(reporter_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_comments_author ON community_comments(author_id, created_at);

-- site_features only accepted five names. Same table without that list; site-features.js checks the names.
CREATE TABLE site_features_new (
  feature TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
);
INSERT INTO site_features_new (feature, enabled, note, updated_at, updated_by)
  SELECT feature, enabled, note, updated_at, updated_by FROM site_features;
DROP TABLE site_features;
ALTER TABLE site_features_new RENAME TO site_features;
