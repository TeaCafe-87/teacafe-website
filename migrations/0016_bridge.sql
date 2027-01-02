-- Run once, after 0015. What the server plugin reports to /api/bridge/sync. Only adds tables.
-- One row per player with a verified link (player_links). stats is JSON, so a new number needs no new column.
-- reported_at is the plugin's clock, in seconds: an older report never replaces a newer one.
CREATE TABLE IF NOT EXISTS player_stats (
  minecraft_uuid TEXT PRIMARY KEY,
  stats TEXT NOT NULL,
  reported_at INTEGER NOT NULL
);
-- The signatures of the last ten minutes, so that no request counts twice. The newest row also tells when the plugin was last heard.
CREATE TABLE IF NOT EXISTS bridge_requests (
  signature TEXT PRIMARY KEY,
  sent_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bridge_requests_sent ON bridge_requests(sent_at);
