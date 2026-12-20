-- Phase 6.1 — Our Deen V2: Ramadan Journey, Quran Immersion, Dua Letters/Garden, Islamic Discovery,
-- Spiritual Journey, shared reading sessions, Ramadan sessions, kitchen expansion and content studio.
-- Additive only. Existing Phase 1–6 tables and data are preserved.

-- Personal preferences additions -----------------------------------------------------------------------------------
ALTER TABLE user_deen_preferences ADD COLUMN ramadan_countdown_enabled INTEGER NOT NULL DEFAULT 1 CHECK (ramadan_countdown_enabled IN (0,1));
ALTER TABLE user_deen_preferences ADD COLUMN personalization_enabled INTEGER NOT NULL DEFAULT 1 CHECK (personalization_enabled IN (0,1));
ALTER TABLE user_deen_preferences ADD COLUMN personalization_topics TEXT NOT NULL DEFAULT '[]';
ALTER TABLE user_deen_preferences ADD COLUMN quran_immersion_environment TEXT NOT NULL DEFAULT 'galaxy-stars';
ALTER TABLE user_deen_preferences ADD COLUMN quran_immersion_static INTEGER NOT NULL DEFAULT 0 CHECK (quran_immersion_static IN (0,1));
-- Extended tasbih palette without rebuilding the existing CHECK-constrained column.
ALTER TABLE user_deen_preferences ADD COLUMN tasbih_style_v2 TEXT;

ALTER TABLE deen_reminders ADD COLUMN relative_kind TEXT;
ALTER TABLE deen_reminders ADD COLUMN relative_offset_minutes INTEGER NOT NULL DEFAULT 0 CHECK (relative_offset_minutes BETWEEN -180 AND 180);

ALTER TABLE quran_listening_sessions ADD COLUMN environment_key TEXT NOT NULL DEFAULT 'moonlit-courtyard';

ALTER TABLE meal_plan_entries ADD COLUMN leftover_plan TEXT;
ALTER TABLE meal_plan_entries ADD COLUMN prep_tasks TEXT NOT NULL DEFAULT '[]';
ALTER TABLE eid_greetings ADD COLUMN opened_at INTEGER;

ALTER TABLE pilgrimage_goals ADD COLUMN itinerary TEXT NOT NULL DEFAULT '[]';
ALTER TABLE pilgrimage_goals ADD COLUMN contacts TEXT NOT NULL DEFAULT '[]';
ALTER TABLE pilgrimage_goals ADD COLUMN expenses TEXT NOT NULL DEFAULT '[]';
ALTER TABLE pilgrimage_goals ADD COLUMN packing TEXT NOT NULL DEFAULT '[]';

ALTER TABLE deen_learning_lessons ADD COLUMN reflection_questions TEXT NOT NULL DEFAULT '[]';
ALTER TABLE deen_learning_lessons ADD COLUMN discussion_prompts TEXT NOT NULL DEFAULT '[]';

-- Ramadan Journey (30 editorial days; 29 or 30 used depending on the actual calculated Ramadan) --------------------
CREATE TABLE deen_ramadan_journey_days (
  ramadan_day INTEGER PRIMARY KEY CHECK (ramadan_day BETWEEN 1 AND 30),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  theme TEXT NOT NULL,
  environment_key TEXT NOT NULL,
  quran_surah INTEGER NOT NULL REFERENCES quran_surahs(number) ON DELETE CASCADE,
  quran_from INTEGER NOT NULL CHECK (quran_from >= 1),
  quran_to INTEGER NOT NULL CHECK (quran_to >= quran_from),
  dua_content_id TEXT REFERENCES islamic_content(id) ON DELETE SET NULL,
  reflection_title TEXT NOT NULL,
  reflection_body TEXT NOT NULL,
  reflection_attribution TEXT NOT NULL DEFAULT 'Original NOOR editorial reflection — not a tafsir or religious ruling.',
  activity_title TEXT NOT NULL,
  activity_body TEXT NOT NULL,
  journal_prompt TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'editorial_approved' CHECK (review_status IN ('draft','editorial_approved','scholarly_approved','correction_required')),
  content_status TEXT NOT NULL DEFAULT 'published' CHECK (content_status IN ('draft','published','archived')),
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TRIGGER deen_journey_day_publish_gate
BEFORE INSERT ON deen_ramadan_journey_days
WHEN NEW.content_status = 'published' AND NEW.review_status NOT IN ('editorial_approved','scholarly_approved')
BEGIN
  SELECT RAISE(ABORT, 'journey day requires editorial or scholarly review before publication');
END;

-- Private journal entries used by Ramadan Journey, Last Ten Nights and other reflective prompts ------------------
CREATE TABLE deen_journal_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  context TEXT NOT NULL CHECK (context IN ('ramadan_journey','last_ten','general')),
  ref_key TEXT,
  title TEXT,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX deen_journal_user_context ON deen_journal_entries(user_id, context, updated_at);

-- Dua Letters (private drafts, scheduled delivery, shared keepsakes) ---------------------------------------------
CREATE TABLE deen_dua_letter_stationery (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  collection TEXT NOT NULL,
  description TEXT NOT NULL,
  palette TEXT NOT NULL DEFAULT '[]',
  motif TEXT NOT NULL DEFAULT 'arch',
  premium_hint INTEGER NOT NULL DEFAULT 0 CHECK (premium_hint IN (0,1)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE deen_dua_letters (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  title TEXT,
  body TEXT NOT NULL DEFAULT '',
  letter_kind TEXT NOT NULL DEFAULT 'personal' CHECK (letter_kind IN ('personal','sourced_dua','mixed')),
  stationery_key TEXT NOT NULL DEFAULT 'minimal-ivory',
  dua_content_id TEXT REFERENCES islamic_content(id) ON DELETE SET NULL,
  voice_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','sent','opened','cancelled')),
  scheduled_for INTEGER,
  sent_at INTEGER,
  opened_at INTEGER,
  saved_keepsake INTEGER NOT NULL DEFAULT 0 CHECK (saved_keepsake IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX deen_dua_letters_sender ON deen_dua_letters(sender_id, status, updated_at);
CREATE INDEX deen_dua_letters_recipient ON deen_dua_letters(recipient_id, status, created_at);
CREATE INDEX deen_dua_letters_due ON deen_dua_letters(status, scheduled_for);

-- Dua Garden: optional visual organisation of supplications; no growth, scores or acceptance signals ---------------
CREATE TABLE deen_dua_garden_markers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('family','marriage','health','career','education','children','home','travel','aspirations')),
  note TEXT,
  flower_key TEXT NOT NULL DEFAULT 'jasmine',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX deen_garden_user ON deen_dua_garden_markers(user_id, archived, updated_at);
CREATE INDEX deen_garden_couple ON deen_dua_garden_markers(couple_id, visibility);

-- Our Spiritual Journey: voluntary shared timeline (Phase 7 scrapbook-ready fields) ------------------------------
CREATE TABLE deen_spiritual_journey_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT,
  category TEXT NOT NULL DEFAULT 'gratitude' CHECK (category IN ('first_ramadan','quran_session','reflection','learning','hajj_umrah','eid','family_milestone','charity','gratitude','other')),
  entry_date TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX deen_journey_timeline ON deen_spiritual_journey_entries(couple_id, visibility, entry_date);

-- Quran Immersion environments (12 original layered environments; static fallback always available) --------------
CREATE TABLE deen_immersion_environments (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  art_key TEXT NOT NULL,
  ambient TEXT NOT NULL CHECK (ambient IN ('stars','ocean','rain','sunrise','desert','moon','garden','waterfall','clouds','room','snow','lanterns')),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0,
  premium_hint INTEGER NOT NULL DEFAULT 0 CHECK (premium_hint IN (0,1))
);

-- Quran reflection cards (verified ayah text fetched live from D1; editorial context clearly distinguished) ------
CREATE TABLE deen_reflection_cards (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  surah INTEGER NOT NULL REFERENCES quran_surahs(number) ON DELETE CASCADE,
  ayah_from INTEGER NOT NULL CHECK (ayah_from >= 1),
  ayah_to INTEGER NOT NULL CHECK (ayah_to >= ayah_from),
  translation_key TEXT NOT NULL DEFAULT 'english_saheeh',
  context_note TEXT NOT NULL,
  prompt TEXT,
  style_key TEXT NOT NULL DEFAULT 'emerald-arch',
  review_status TEXT NOT NULL DEFAULT 'editorial_approved' CHECK (review_status IN ('draft','editorial_approved','scholarly_approved','correction_required')),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TRIGGER deen_reflection_card_publish_gate
BEFORE INSERT ON deen_reflection_cards
WHEN NEW.status = 'published' AND NEW.review_status NOT IN ('editorial_approved','scholarly_approved')
BEGIN
  SELECT RAISE(ABORT, 'reflection card requires review before publication');
END;

CREATE TABLE deen_reflection_card_shares (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES deen_reflection_cards(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE INDEX deen_card_shares_couple ON deen_reflection_card_shares(couple_id, created_at);

-- Islamic Discovery: editorial cards, timelines, vocabulary and knowledge checks ----------------------------------
CREATE TABLE deen_discovery_cards (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('quran','seerah','history','civilization','manners','marriage_family','ramadan','hajj_umrah','arabic')),
  kind TEXT NOT NULL DEFAULT 'card' CHECK (kind IN ('card','timeline','vocabulary','knowledge_check')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  art_key TEXT NOT NULL DEFAULT 'arch',
  source_note TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'editorial_approved' CHECK (review_status IN ('draft','editorial_approved','scholarly_approved','correction_required')),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TRIGGER deen_discovery_publish_gate
BEFORE INSERT ON deen_discovery_cards
WHEN NEW.status = 'published' AND NEW.review_status NOT IN ('editorial_approved','scholarly_approved')
BEGIN
  SELECT RAISE(ABORT, 'discovery card requires review before publication');
END;

CREATE TABLE deen_discovery_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL REFERENCES deen_discovery_cards(id) ON DELETE CASCADE,
  saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0,1)),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)),
  last_viewed_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, card_id)
);

-- Curated Ramadan Together session templates extending Together Time ---------------------------------------------
CREATE TABLE deen_session_templates (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  session_kind TEXT NOT NULL DEFAULT 'guided_conversation',
  duration_minutes INTEGER NOT NULL DEFAULT 15 CHECK (duration_minutes BETWEEN 5 AND 120),
  steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(steps)),
  season TEXT NOT NULL DEFAULT 'ramadan' CHECK (season IN ('ramadan','eid','general')),
  review_status TEXT NOT NULL DEFAULT 'editorial_approved' CHECK (review_status IN ('draft','editorial_approved','scholarly_approved')),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0
);

-- User-entered recipes, favourite recipes and expanded meal planning ----------------------------------------------
CREATE TABLE deen_user_recipes (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  meal TEXT NOT NULL CHECK (meal IN ('suhoor','iftar','both')),
  collection TEXT NOT NULL DEFAULT 'family',
  summary TEXT NOT NULL DEFAULT '',
  ingredients TEXT NOT NULL DEFAULT '[]',
  steps TEXT NOT NULL DEFAULT '[]',
  allergens TEXT NOT NULL DEFAULT '[]',
  food_safety TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX deen_user_recipes_couple ON deen_user_recipes(couple_id, updated_at);

CREATE TABLE deen_recipe_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, recipe_key)
);

-- Playback progress for continue listening (private) --------------------------------------------------------------
CREATE TABLE deen_audio_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  surah INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  reciter_id INTEGER,
  position_ms INTEGER NOT NULL DEFAULT 0 CHECK (position_ms >= 0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, surah)
);

-- Shared Quran reading sessions (voluntary position sharing; independent reading speed) ---------------------------
CREATE TABLE quran_reading_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  surah INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  ayah_from INTEGER NOT NULL DEFAULT 1 CHECK (ayah_from >= 1),
  ayah_to INTEGER CHECK (ayah_to IS NULL OR ayah_to >= ayah_from),
  title TEXT,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','paused','completed','declined','cancelled')),
  started_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  partner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  version INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX quran_reading_sessions_couple ON quran_reading_sessions(couple_id, status, updated_at);

CREATE TABLE quran_reading_session_positions (
  session_id TEXT NOT NULL REFERENCES quran_reading_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  surah INTEGER NOT NULL,
  ayah INTEGER NOT NULL,
  share_position INTEGER NOT NULL DEFAULT 0 CHECK (share_position IN (0,1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, user_id)
);

-- Seasonal home item customisation (cosmetic; optional per-item enablement) ---------------------------------------
CREATE TABLE home_seasonal_item_preferences (
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL REFERENCES home_seasonal_items(key) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (couple_id, item_key)
);

-- Shared Eid memories (photos from the couple's own private media; never public) ---------------------------------
CREATE TABLE eid_memories (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  caption TEXT,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE INDEX eid_memories_couple ON eid_memories(couple_id, created_at);

-- Version history for Phase 6.1 content studio entities (journey days, discovery cards, etc.) ---------------------
CREATE TABLE deen_studio_versions (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_key TEXT NOT NULL,
  version INTEGER NOT NULL,
  snapshot TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'edit',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (entity_type, entity_key, version)
);
CREATE INDEX deen_studio_versions_entity ON deen_studio_versions(entity_type, entity_key, version);
