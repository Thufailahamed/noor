-- Phase 5 game platform. The Phase 1 game tables were never written to (routes answered 501),
-- so they are replaced rather than altered: the old status CHECK cannot express the new lifecycle.
DROP TABLE game_results;
DROP TABLE game_actions;
DROP TABLE game_participants;
DROP TABLE game_sessions;

INSERT OR IGNORE INTO game_definitions (key) VALUES ('know-me'), ('would-you-rather'), ('memory-match');
UPDATE game_definitions SET status='live' WHERE key IN ('know-me','would-you-rather','memory-match');

CREATE TABLE game_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  game_key TEXT NOT NULL REFERENCES game_definitions(key),
  game_version INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('sync','async')),
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','lobby','active','completed','declined','cancelled','expired')),
  config TEXT NOT NULL DEFAULT '{}',
  seed INTEGER NOT NULL,
  -- Full authoritative state, including hidden answers. Only the API reads it; clients get a per-viewer redaction.
  state TEXT NOT NULL DEFAULT '{}',
  -- Increments once per accepted action. The optimistic-concurrency token and the snapshot cursor.
  seq INTEGER NOT NULL DEFAULT 0,
  started_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rematch_of TEXT REFERENCES game_sessions(id) ON DELETE SET NULL,
  expires_at INTEGER NOT NULL,
  started_at INTEGER,
  completed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX game_sessions_couple_status ON game_sessions(couple_id, status, updated_at);
-- One open session per couple per game: no duplicate invitations.
CREATE UNIQUE INDEX game_sessions_one_open_per_game ON game_sessions(couple_id, game_key) WHERE status IN ('invited','lobby','active');

CREATE TABLE game_participants (
  session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ready INTEGER NOT NULL DEFAULT 0 CHECK (ready IN (0,1)),
  score INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (session_id, user_id)
);

-- Accepted-action log. Payloads are deliberately not stored: they can hold private answers,
-- and state recovery uses the session snapshot instead.
CREATE TABLE game_actions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  client_action_id TEXT NOT NULL,
  type TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (session_id, seq),
  UNIQUE (session_id, user_id, client_action_id)
);

CREATE TABLE game_results (
  session_id TEXT PRIMARY KEY REFERENCES game_sessions(id) ON DELETE CASCADE,
  scores TEXT NOT NULL,
  cooperative INTEGER NOT NULL CHECK (cooperative IN (0,1)),
  rounds INTEGER NOT NULL,
  highlights TEXT NOT NULL DEFAULT '[]',
  coins INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
