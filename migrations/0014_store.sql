-- Run once, after 0012 (0013 may come before or after). Season card and support orders. Only adds tables.
-- amount is in whole NT dollars. is_test=1: made by an official to try the checkout; never charged, never delivered, never shown to players.
-- pay_code and pay_deadline are for paying at a convenience store; provider and provider_trade_no stay empty until a payment provider is chosen.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  season_id TEXT,
  season_title TEXT,
  amount INTEGER NOT NULL CHECK (amount > 0),
  minecraft_uuid TEXT,
  minecraft_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','delivering','completed','failed','cancelled','refunded')),
  pay_method TEXT NOT NULL,
  provider TEXT,
  provider_trade_no TEXT,
  pay_code TEXT,
  pay_deadline TEXT,
  terms_version TEXT NOT NULL,
  agreed_at TEXT NOT NULL,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_member ON orders(member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
-- One live season card per member and season, whatever the page sends or how often it is pressed.
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_season ON orders(member_id, season_id, is_test) WHERE plan='season' AND status NOT IN ('cancelled','refunded');
-- One payment settles one order, even if the provider reports it twice.
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_trade ON orders(provider, provider_trade_no) WHERE provider_trade_no IS NOT NULL;

-- Every status an order has had. actor: a Discord ID, or 'system'.
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, id);
