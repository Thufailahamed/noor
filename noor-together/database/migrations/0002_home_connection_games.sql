CREATE TABLE item_collections (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','retired')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE item_catalog (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  collection_id TEXT REFERENCES item_collections(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  price_coins INTEGER CHECK (price_coins >= 0),
  asset_key TEXT,
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','retired')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE pet_catalog (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  species TEXT NOT NULL,
  asset_key TEXT,
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','retired')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE home_themes (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  asset_key TEXT,
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','retired')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE virtual_homes (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  theme_id TEXT REFERENCES home_themes(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE home_rooms (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  room_key TEXT NOT NULL,
  layout_version INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (couple_id, room_key)
);
CREATE TABLE owned_items (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES item_catalog(id) ON DELETE RESTRICT,
  acquired_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  source TEXT NOT NULL CHECK (source IN ('free','reward','purchase')),
  purchase_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX owned_items_couple_id ON owned_items(couple_id);
CREATE TABLE placed_items (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  room_id TEXT NOT NULL REFERENCES home_rooms(id) ON DELETE CASCADE,
  owned_item_id TEXT NOT NULL REFERENCES owned_items(id) ON DELETE CASCADE,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  layer INTEGER NOT NULL DEFAULT 0,
  rotation INTEGER NOT NULL DEFAULT 0 CHECK (rotation IN (0,90,180,270)),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (owned_item_id)
);
CREATE INDEX placed_items_room_id ON placed_items(room_id);
CREATE TABLE couple_pets (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  pet_id TEXT NOT NULL REFERENCES pet_catalog(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX couple_pets_couple_id ON couple_pets(couple_id);
CREATE TABLE question_categories (
  key TEXT PRIMARY KEY,
  position INTEGER NOT NULL
);
CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  category_key TEXT NOT NULL REFERENCES question_categories(key),
  text TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','retired')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX questions_status_language ON questions(status, language);
CREATE TABLE daily_questions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  local_date TEXT NOT NULL,
  revealed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (couple_id, local_date),
  UNIQUE (couple_id, question_id)
);
CREATE TABLE question_answers (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  daily_question_id TEXT NOT NULL REFERENCES daily_questions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (daily_question_id, user_id)
);
CREATE INDEX question_answers_couple_id ON question_answers(couple_id);
CREATE TABLE saved_questions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (user_id, question_id)
);
CREATE TABLE mood_entries (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX mood_entries_couple_id_created_at ON mood_entries(couple_id, created_at);
CREATE TABLE love_notes (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'note' CHECK (kind IN ('note','appreciation','hug','thinking_of_you','secret')),
  body TEXT NOT NULL,
  read_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX love_notes_couple_id_created_at ON love_notes(couple_id, created_at);
CREATE TABLE future_letters (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  deliver_at INTEGER NOT NULL,
  delivered_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX future_letters_deliver_at ON future_letters(deliver_at);
CREATE TABLE game_definitions (
  key TEXT PRIMARY KEY,
  config TEXT NOT NULL DEFAULT '{}',
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','beta','live')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE game_question_packs (
  id TEXT PRIMARY KEY,
  game_key TEXT NOT NULL REFERENCES game_definitions(key),
  name TEXT NOT NULL,
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE game_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  game_key TEXT NOT NULL REFERENCES game_definitions(key),
  mode TEXT NOT NULL CHECK (mode IN ('sync','async')),
  status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby','active','completed','expired','abandoned')),
  state TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX game_sessions_couple_id ON game_sessions(couple_id);
CREATE TABLE game_participants (
  session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0,
  ready INTEGER NOT NULL DEFAULT 0 CHECK (ready IN (0,1)),
  PRIMARY KEY (session_id, user_id)
);
CREATE TABLE game_actions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  turn_number INTEGER NOT NULL,
  type TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX game_actions_session_id_turn_number ON game_actions(session_id, turn_number);
CREATE TABLE game_results (
  session_id TEXT PRIMARY KEY REFERENCES game_sessions(id) ON DELETE CASCADE,
  scores TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
