-- Run once, after 0012. Support tickets: only the member who opened one and officials can read it. Nothing existing changes.
-- status: waiting_staff, waiting_member, closed. updated_at is the time of the last message.
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL,
  member_username TEXT NOT NULL,
  member_name TEXT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting_staff',
  approved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  closed_at TEXT
);
-- One ticket per member that is not closed.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_open ON tickets(member_id) WHERE status<>'closed';
CREATE INDEX IF NOT EXISTS idx_tickets_member ON tickets(member_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id TEXT PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  from_staff INTEGER NOT NULL DEFAULT 0,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket ON ticket_messages(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_author ON ticket_messages(author_id, created_at);

-- object_key becomes NULL when the file is deleted, 30 days after its ticket was closed.
CREATE TABLE IF NOT EXISTS ticket_files (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES ticket_messages(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  object_key TEXT,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ticket_files_message ON ticket_files(message_id, position);
