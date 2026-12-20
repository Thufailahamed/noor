-- One-time WebSocket tickets and content-free product events.
CREATE TABLE realtime_tickets (
  ticket_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE product_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX product_events_name_created ON product_events(name, created_at);
