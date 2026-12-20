-- Phase 4.1: Advanced relationship experience and emotional connection refinement.

-- Daily activity engine metadata on questions. ---------------------------------------------------------------
ALTER TABLE questions ADD COLUMN activity_type TEXT NOT NULL DEFAULT 'open_question';
ALTER TABLE questions ADD COLUMN interaction_type TEXT NOT NULL DEFAULT 'text';
ALTER TABLE questions ADD COLUMN choice_options TEXT;
ALTER TABLE questions ADD COLUMN modes TEXT NOT NULL DEFAULT '["quick","meaningful","deep"]';
ALTER TABLE questions ADD COLUMN completion_rules TEXT;
ALTER TABLE questions ADD COLUMN curated INTEGER NOT NULL DEFAULT 0;

ALTER TABLE question_answers ADD COLUMN media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL;
ALTER TABLE question_answers ADD COLUMN drawing_id TEXT;
ALTER TABLE question_answers ADD COLUMN response_choice TEXT;
ALTER TABLE question_answers ADD COLUMN response_meta TEXT;

CREATE TABLE follow_up_prompts (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'general',
  text TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

-- Emotional check-ins refinement. ----------------------------------------------------------------------------
ALTER TABLE mood_entries ADD COLUMN what_happened TEXT;
ALTER TABLE mood_entries ADD COLUMN support_note TEXT;

-- Letter studio templates, favorites and customization. ------------------------------------------------------
ALTER TABLE stationery_definitions ADD COLUMN texture_key TEXT;
ALTER TABLE stationery_definitions ADD COLUMN border_key TEXT;
ALTER TABLE stationery_definitions ADD COLUMN floral_key TEXT;
ALTER TABLE stationery_definitions ADD COLUMN sticker_key TEXT;
ALTER TABLE stationery_definitions ADD COLUMN paper_color TEXT;
ALTER TABLE stationery_definitions ADD COLUMN envelope_style TEXT;
ALTER TABLE love_notes ADD COLUMN customizations TEXT CHECK(customizations IS NULL OR json_valid(customizations));
ALTER TABLE love_notes ADD COLUMN signature TEXT;
ALTER TABLE love_notes ADD COLUMN drawing_id TEXT;
CREATE TABLE stationery_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stationery_key TEXT NOT NULL REFERENCES stationery_definitions(key) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (user_id, stationery_key)
);

-- Drawings and handwritten notes (vector strokes). -----------------------------------------------------------
CREATE TABLE drawings (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT,
  strokes TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(strokes)),
  background TEXT NOT NULL DEFAULT 'cream',
  width INTEGER NOT NULL DEFAULT 320 CHECK (width BETWEEN 64 AND 2048),
  height INTEGER NOT NULL DEFAULT 420 CHECK (height BETWEEN 64 AND 2048),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','deleted')),
  opened_at INTEGER,
  saved_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  deleted_at INTEGER
);
CREATE INDEX drawings_couple_created ON drawings(couple_id, created_at DESC);

-- Voice love letters. ----------------------------------------------------------------------------------------
CREATE TABLE voice_letters (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  cover_key TEXT NOT NULL DEFAULT 'voice-cover-1',
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms BETWEEN 0 AND 1800000),
  waveform TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(waveform)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','deleted')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  sent_at INTEGER,
  opened_at INTEGER,
  saved_at INTEGER,
  deleted_at INTEGER,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX voice_letters_couple_created ON voice_letters(couple_id, created_at DESC);

-- Postcards. -------------------------------------------------------------------------------------------------
CREATE TABLE postcard_templates (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  collection TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  background TEXT NOT NULL,
  accent TEXT NOT NULL,
  ink TEXT NOT NULL,
  artwork_key TEXT NOT NULL,
  stamp_key TEXT NOT NULL DEFAULT 'stamp-sun',
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE TABLE postcards (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  template_key TEXT NOT NULL REFERENCES postcard_templates(key) ON DELETE RESTRICT,
  title TEXT,
  message TEXT NOT NULL DEFAULT '',
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  drawing_id TEXT REFERENCES drawings(id) ON DELETE SET NULL,
  stamp_key TEXT,
  location_label TEXT,
  date_label TEXT,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','opened','deleted')),
  opened_at INTEGER,
  saved_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX postcards_couple_created ON postcards(couple_id, created_at DESC);

-- Open When letters. -----------------------------------------------------------------------------------------
CREATE TABLE open_when_templates (
  key TEXT PRIMARY KEY,
  condition TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon_key TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE TABLE open_when_letters (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  condition_key TEXT REFERENCES open_when_templates(key) ON DELETE SET NULL,
  custom_condition TEXT,
  title TEXT,
  body TEXT NOT NULL DEFAULT '',
  stationery_key TEXT REFERENCES stationery_definitions(key) ON DELETE SET NULL,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  voice_letter_id TEXT REFERENCES voice_letters(id) ON DELETE SET NULL,
  drawing_id TEXT REFERENCES drawings(id) ON DELETE SET NULL,
  available_from TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','opened','deleted')),
  opened_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  deleted_at INTEGER
);
CREATE INDEX open_when_couple_created ON open_when_letters(couple_id, created_at DESC);

-- Special message subtypes share the existing authorized messaging pipeline.
ALTER TABLE messages ADD COLUMN subtype TEXT;
ALTER TABLE messages ADD COLUMN reference_id TEXT;
CREATE INDEX messages_couple_subtype ON messages(couple_id, subtype);

-- Long-distance mode. ----------------------------------------------------------------------------------------
CREATE TABLE couple_long_distance (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  reunion_date TEXT,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE long_distance_availability (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  share_availability INTEGER NOT NULL DEFAULT 0 CHECK (share_availability IN (0,1)),
  slots TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(slots)),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);

-- Together Time synchronized sessions. ----------------------------------------------------------------------
CREATE TABLE together_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'guided_conversation',
  title TEXT,
  steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(steps)),
  current_step INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','completed','declined','cancelled')),
  started_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  partner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  version INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  accepted_at INTEGER,
  completed_at INTEGER,
  ended_at INTEGER,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX together_sessions_couple_status ON together_sessions(couple_id, status, updated_at DESC);
CREATE TABLE together_session_events (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES together_sessions(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  step INTEGER,
  response TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);

-- Curated date ideas. ---------------------------------------------------------------------------------------
CREATE TABLE date_ideas (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 10 AND 1440),
  cost_category TEXT NOT NULL CHECK (cost_category IN ('free','low','moderate')),
  preparation TEXT NOT NULL DEFAULT '',
  setting TEXT NOT NULL DEFAULT 'either' CHECK (setting IN ('indoor','outdoor','either')),
  long_distance INTEGER NOT NULL DEFAULT 0 CHECK (long_distance IN (0,1)),
  illustration_key TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','in_review','published','retired')),
  review_status TEXT NOT NULL DEFAULT 'approved' CHECK (review_status IN ('pending','approved','changes_requested','rejected')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX date_ideas_category ON date_ideas(category, status);
CREATE TABLE couple_date_ideas (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  idea_id TEXT NOT NULL REFERENCES date_ideas(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'saved' CHECK (status IN ('saved','suggested','accepted','declined','planned','completed')),
  suggested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT,
  planned_for TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (couple_id, idea_id)
);

-- Appreciation wall pinning and custom rituals. -------------------------------------------------------------
ALTER TABLE appreciations ADD COLUMN pinned_at INTEGER;
ALTER TABLE ritual_definitions ADD COLUMN couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE;
ALTER TABLE ritual_definitions ADD COLUMN custom INTEGER NOT NULL DEFAULT 0 CHECK (custom IN (0,1));
ALTER TABLE ritual_definitions ADD COLUMN schedule_note TEXT;

-- Journey private reflections and completion keepsakes. -----------------------------------------------------
ALTER TABLE journey_activity_completions ADD COLUMN private_reflection TEXT;
CREATE TABLE journey_keepsakes (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  enrollment_id TEXT NOT NULL UNIQUE REFERENCES couple_journeys(id) ON DELETE CASCADE,
  journey_key TEXT NOT NULL REFERENCES journey_definitions(key) ON DELETE CASCADE,
  title TEXT NOT NULL,
  cover_key TEXT,
  note TEXT,
  completed_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX journey_keepsakes_couple ON journey_keepsakes(couple_id, created_at DESC);

-- Monthly connection recaps with explicit user selection. ---------------------------------------------------
CREATE TABLE connection_recaps (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Our month together',
  note TEXT,
  items TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(items)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (couple_id, month)
);

-- Unified emotional interaction inbox archive state. --------------------------------------------------------
CREATE TABLE inbox_states (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  archived_at INTEGER,
  saved_at INTEGER,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (user_id, item_type, item_id)
);
CREATE INDEX inbox_states_user ON inbox_states(user_id, item_type);

-- Recommendation feedback signals (like / hide) kept local to the couple's engine. --------------------------
CREATE TABLE recommendation_feedback (
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('question','category','activity_type')),
  target_id TEXT NOT NULL,
  signal TEXT NOT NULL CHECK (signal IN ('more','less','hide')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (couple_id, user_id, target_type, target_id)
);
