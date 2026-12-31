-- Run once, after 0014. The Minecraft name a member typed in their profile. Only adds a table.
-- Nobody has checked that the account is theirs, so names may repeat and nothing may be delivered by this table.
-- Verified links stay in player_links, which only the server plugin may fill.
CREATE TABLE IF NOT EXISTS player_claims (
  discord_id TEXT PRIMARY KEY,
  minecraft_name TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
