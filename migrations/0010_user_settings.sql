-- Run after 0009. Site settings (day/night, music, text size, font, opening) per Discord account,
-- so a signed-in visitor gets the same settings on every device. The browser keeps its own copy;
-- see dist/assets/js/site-settings.js and functions/api/settings.js.
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  settings TEXT NOT NULL,          -- JSON object, only the keys checked in functions/api/settings.js
  updated_at TEXT NOT NULL
);
