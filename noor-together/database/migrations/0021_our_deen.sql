-- Phase 6 — Our Deen: Islamic lifestyle, Quran, Salah, Dua, Dhikr, Ramadan, learning, pilgrimage, charity.
-- Additive only. Existing Phase 1–5.1 tables and data are preserved.

-- Religious content source registry and review workflow extensions ------------------------------------------------
ALTER TABLE content_sources ADD COLUMN kind TEXT NOT NULL DEFAULT 'reference';
ALTER TABLE content_sources ADD COLUMN author TEXT;
ALTER TABLE content_sources ADD COLUMN publisher TEXT;
ALTER TABLE content_sources ADD COLUMN edition TEXT;
ALTER TABLE content_sources ADD COLUMN language TEXT NOT NULL DEFAULT 'en';
ALTER TABLE content_sources ADD COLUMN reference_format TEXT NOT NULL DEFAULT 'citation';
ALTER TABLE content_sources ADD COLUMN license_url TEXT;
ALTER TABLE content_sources ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE content_sources ADD COLUMN verified_by TEXT;
ALTER TABLE content_sources ADD COLUMN verified_at TEXT;
ALTER TABLE content_sources ADD COLUMN content_version TEXT;
ALTER TABLE content_sources ADD COLUMN notes TEXT;
ALTER TABLE content_sources ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;

ALTER TABLE islamic_content ADD COLUMN content_type TEXT NOT NULL DEFAULT 'app_guidance';
ALTER TABLE islamic_content ADD COLUMN summary TEXT;
ALTER TABLE islamic_content ADD COLUMN workflow_status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE islamic_content ADD COLUMN approval_kind TEXT;
ALTER TABLE islamic_content ADD COLUMN approval_notes TEXT;
ALTER TABLE islamic_content ADD COLUMN source_reference TEXT;
ALTER TABLE islamic_content ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
ALTER TABLE islamic_content ADD COLUMN sensitivity TEXT NOT NULL DEFAULT 'religious';
ALTER TABLE islamic_content ADD COLUMN scholarly_review TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE islamic_content ADD COLUMN metadata TEXT NOT NULL DEFAULT '{}';
ALTER TABLE islamic_content ADD COLUMN published_at INTEGER;
CREATE INDEX islamic_content_type_status ON islamic_content(content_type, publication_status);
CREATE INDEX islamic_content_workflow ON islamic_content(workflow_status);

ALTER TABLE content_reviews ADD COLUMN reviewer_role TEXT;
ALTER TABLE content_reviews ADD COLUMN approval_kind TEXT;

ALTER TABLE content_reports ADD COLUMN note TEXT;
ALTER TABLE content_reports ADD COLUMN resolved_at INTEGER;
ALTER TABLE content_reports ADD COLUMN resolution_note TEXT;

-- Personal preferences and sharing --------------------------------------------------------------------------------
CREATE TABLE user_deen_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  location_mode TEXT NOT NULL DEFAULT 'none' CHECK (location_mode IN ('none','manual','device')),
  latitude REAL CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude REAL CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  location_label TEXT,
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  prayer_method TEXT NOT NULL DEFAULT 'MuslimWorldLeague',
  madhab TEXT NOT NULL DEFAULT 'shafi' CHECK (madhab IN ('shafi','hanafi')),
  high_latitude TEXT NOT NULL DEFAULT 'auto' CHECK (high_latitude IN ('auto','middle','seventh','angle')),
  adjustments TEXT NOT NULL DEFAULT '{}',
  hijri_method TEXT NOT NULL DEFAULT 'arithmetic' CHECK (hijri_method IN ('arithmetic','umm_al_qura')),
  hijri_offset_days INTEGER NOT NULL DEFAULT 0 CHECK (hijri_offset_days BETWEEN -3 AND 3),
  imsak_minutes INTEGER NOT NULL DEFAULT 10 CHECK (imsak_minutes BETWEEN 0 AND 60),
  tracking_enabled INTEGER NOT NULL DEFAULT 0 CHECK (tracking_enabled IN (0,1)),
  quran_font_size REAL NOT NULL DEFAULT 26,
  quran_translation_key TEXT,
  quran_show_translation INTEGER NOT NULL DEFAULT 1 CHECK (quran_show_translation IN (0,1)),
  quran_layout TEXT NOT NULL DEFAULT 'ayah' CHECK (quran_layout IN ('ayah','continuous','mushaf')),
  quran_theme TEXT NOT NULL DEFAULT 'paper' CHECK (quran_theme IN ('paper','night','sage','rose')),
  tasbih_style TEXT NOT NULL DEFAULT 'wood' CHECK (tasbih_style IN ('wood','emerald','pearl','midnight','blossom','minimal')),
  tasbih_haptics INTEGER NOT NULL DEFAULT 1 CHECK (tasbih_haptics IN (0,1)),
  tasbih_sound INTEGER NOT NULL DEFAULT 0 CHECK (tasbih_sound IN (0,1)),
  ramadan_theme INTEGER NOT NULL DEFAULT 0 CHECK (ramadan_theme IN (0,1)),
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE deen_sharing_permissions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  updated_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, scope)
);

-- Verified Quran corpus -------------------------------------------------------------------------------------------
CREATE TABLE quran_translation_editions (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  language TEXT NOT NULL,
  language_name TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('ltr','rtl')),
  version TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  license TEXT NOT NULL,
  source_url TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);

CREATE TABLE quran_surahs (
  number INTEGER PRIMARY KEY CHECK (number BETWEEN 1 AND 114),
  name_arabic TEXT NOT NULL,
  name_simple TEXT NOT NULL,
  name_translated TEXT NOT NULL,
  revelation_place TEXT NOT NULL,
  ayah_count INTEGER NOT NULL CHECK (ayah_count > 0),
  page_start INTEGER NOT NULL CHECK (page_start BETWEEN 1 AND 604),
  page_end INTEGER NOT NULL CHECK (page_end BETWEEN 1 AND 604)
);

CREATE TABLE quran_ayahs (
  surah INTEGER NOT NULL REFERENCES quran_surahs(number) ON DELETE CASCADE,
  ayah INTEGER NOT NULL CHECK (ayah >= 1),
  text_uthmani TEXT NOT NULL,
  text_simple TEXT NOT NULL,
  juz INTEGER NOT NULL CHECK (juz BETWEEN 1 AND 30),
  page INTEGER NOT NULL CHECK (page BETWEEN 1 AND 604),
  sajda INTEGER NOT NULL DEFAULT 0 CHECK (sajda IN (0,1)),
  PRIMARY KEY (surah, ayah)
);
CREATE INDEX quran_ayahs_page ON quran_ayahs(page, surah, ayah);
CREATE INDEX quran_ayahs_juz ON quran_ayahs(juz, surah, ayah);

CREATE TABLE quran_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE quran_ayah_translations (
  edition_key TEXT NOT NULL REFERENCES quran_translation_editions(key) ON DELETE CASCADE,
  surah INTEGER NOT NULL,
  ayah INTEGER NOT NULL,
  text TEXT NOT NULL,
  footnotes TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (edition_key, surah, ayah),
  FOREIGN KEY (surah, ayah) REFERENCES quran_ayahs(surah, ayah) ON DELETE CASCADE
);
CREATE INDEX quran_translations_surah ON quran_ayah_translations(edition_key, surah, ayah);

CREATE TABLE quran_reciters (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  style TEXT,
  license TEXT NOT NULL,
  source_url TEXT,
  provider_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','unavailable','archived')),
  position INTEGER NOT NULL DEFAULT 0
);

-- Personal Quran reading (private by default) ---------------------------------------------------------------------
CREATE TABLE quran_reading_positions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  surah INTEGER NOT NULL,
  ayah INTEGER NOT NULL,
  page INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE TABLE quran_bookmarks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  surah INTEGER NOT NULL,
  ayah INTEGER NOT NULL,
  label TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, surah, ayah)
);
CREATE INDEX quran_bookmarks_user ON quran_bookmarks(user_id, created_at);

CREATE TABLE quran_reading_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  surah INTEGER NOT NULL,
  ayah_from INTEGER NOT NULL,
  ayah_to INTEGER NOT NULL,
  mode TEXT NOT NULL DEFAULT 'reading' CHECK (mode IN ('reading','listening','reflection')),
  seconds INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX quran_reading_log_user ON quran_reading_log(user_id, created_at);

CREATE TABLE deen_reading_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('surah','juz','range','khatam','listening','reflection')),
  params TEXT NOT NULL DEFAULT '{}',
  start_day TEXT NOT NULL,
  end_day TEXT NOT NULL,
  daily_target INTEGER,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','archived')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX deen_reading_plans_user ON deen_reading_plans(user_id, status);

CREATE TABLE quran_reflections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  surah INTEGER NOT NULL,
  ayah INTEGER NOT NULL,
  body TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  tafsir_source TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  shared_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX quran_reflections_user ON quran_reflections(user_id, created_at);
CREATE INDEX quran_reflections_couple ON quran_reflections(couple_id, visibility, shared_at);

CREATE TABLE quran_reflection_comments (
  id TEXT PRIMARY KEY,
  reflection_id TEXT NOT NULL REFERENCES quran_reflections(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX quran_reflection_comments_ref ON quran_reflection_comments(reflection_id, created_at);

-- Shared Quran goals (existing quran_goals / quran_goal_progress extended) ---------------------------------------
ALTER TABLE quran_goals ADD COLUMN title TEXT;
ALTER TABLE quran_goals ADD COLUMN description TEXT;
ALTER TABLE quran_goals ADD COLUMN created_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE quran_goals ADD COLUMN partner_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE quran_goals ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE quran_goals ADD COLUMN start_day TEXT;
ALTER TABLE quran_goals ADD COLUMN end_day TEXT;
ALTER TABLE quran_goals ADD COLUMN reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK (reminder_enabled IN (0,1));
ALTER TABLE quran_goals ADD COLUMN plan TEXT NOT NULL DEFAULT '{}';
ALTER TABLE quran_goals ADD COLUMN completed_at INTEGER;
CREATE INDEX quran_goals_couple_status ON quran_goals(couple_id, status);

ALTER TABLE quran_goal_progress ADD COLUMN note TEXT;
ALTER TABLE quran_goal_progress ADD COLUMN unit TEXT;
ALTER TABLE quran_goal_progress ADD COLUMN day TEXT;
CREATE INDEX quran_goal_progress_goal_user ON quran_goal_progress(goal_id, user_id);

-- Synchronized Quran listening sessions ---------------------------------------------------------------------------
CREATE TABLE quran_listening_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT,
  surah INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  reciter_id INTEGER,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','paused','completed','declined','cancelled')),
  current_ayah INTEGER NOT NULL DEFAULT 1 CHECK (current_ayah >= 1),
  position_ms INTEGER NOT NULL DEFAULT 0 CHECK (position_ms >= 0),
  position_updated_at INTEGER NOT NULL,
  playing INTEGER NOT NULL DEFAULT 0 CHECK (playing IN (0,1)),
  version INTEGER NOT NULL DEFAULT 0,
  started_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  partner_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX quran_listening_couple ON quran_listening_sessions(couple_id, status);

-- Duas: personal, spouse-focused and shared journal -----------------------------------------------------------------
CREATE TABLE deen_duas (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'personal' CHECK (kind IN ('personal','spouse')),
  title TEXT,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  for_spouse INTEGER NOT NULL DEFAULT 0 CHECK (for_spouse IN (0,1)),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0,1)),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  reflection TEXT,
  card_key TEXT,
  voice_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX deen_duas_user ON deen_duas(user_id, created_at);
CREATE INDEX deen_duas_couple_shared ON deen_duas(couple_id, visibility);

CREATE TABLE dua_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dua_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, dua_id)
);

-- Dhikr (private personal counting; no rewards, no multiplayer) ---------------------------------------------------
CREATE TABLE dhikr_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  dhikr_id TEXT,
  label TEXT NOT NULL,
  target INTEGER NOT NULL CHECK (target > 0),
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  origin TEXT NOT NULL DEFAULT 'personal' CHECK (origin IN ('sourced','personal')),
  style TEXT NOT NULL DEFAULT 'wood',
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX dhikr_sessions_user ON dhikr_sessions(user_id, created_at);

-- Salah companion: private prayer journal and voluntary shared reminders -----------------------------------------
CREATE TABLE prayer_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  prayer TEXT NOT NULL CHECK (prayer IN ('fajr','dhuhr','asr','maghrib','isha')),
  state TEXT NOT NULL CHECK (state IN ('prayed','qada','missed')),
  note TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, day, prayer)
);
CREATE INDEX prayer_records_user_day ON prayer_records(user_id, day);

CREATE TABLE deen_shared_reminders (
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  prayer TEXT NOT NULL CHECK (prayer IN ('fajr','dhuhr','asr','maghrib','isha')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  minutes_before INTEGER NOT NULL DEFAULT 15 CHECK (minutes_before BETWEEN 0 AND 120),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  message TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (couple_id, prayer)
);

CREATE TABLE salah_reminder_log (
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  prayer TEXT NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  sender_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (couple_id, prayer, day, kind)
);

-- Fasting journal (private) and Ramadan plans ---------------------------------------------------------------------
CREATE TABLE fasting_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'ramadan' CHECK (kind IN ('ramadan','voluntary','qada','vow')),
  status TEXT NOT NULL CHECK (status IN ('fasted','missed','excused','not_fasting')),
  note TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, day, kind)
);
CREATE INDEX fasting_records_user_day ON fasting_records(user_id, day);

CREATE TABLE ramadan_personal_plans (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hijri_year INTEGER NOT NULL,
  plan TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, hijri_year)
);

ALTER TABLE ramadan_plans ADD COLUMN title TEXT;
ALTER TABLE ramadan_plans ADD COLUMN created_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE ramadan_plans ADD COLUMN visibility TEXT NOT NULL DEFAULT 'shared';
CREATE UNIQUE INDEX ramadan_plans_couple_year ON ramadan_plans(couple_id, hijri_year);

CREATE TABLE last_ten_plans (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hijri_year INTEGER NOT NULL,
  plan TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, hijri_year)
);

-- Shared meal planning and grocery list ---------------------------------------------------------------------------
CREATE TABLE meal_plan_entries (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  meal TEXT NOT NULL CHECK (meal IN ('suhoor','iftar')),
  title TEXT NOT NULL,
  notes TEXT,
  recipe_key TEXT,
  servings INTEGER NOT NULL DEFAULT 2 CHECK (servings BETWEEN 1 AND 50),
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  guest_count INTEGER NOT NULL DEFAULT 0 CHECK (guest_count BETWEEN 0 AND 100),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX meal_plan_entries_couple_day ON meal_plan_entries(couple_id, day);

CREATE TABLE grocery_items (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  quantity TEXT,
  checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0,1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX grocery_items_couple ON grocery_items(couple_id, checked);

-- Eid Together ----------------------------------------------------------------------------------------------------
CREATE TABLE eid_plans (
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  hijri_year INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('eid_al_fitr','eid_al_adha')),
  plan TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (couple_id, hijri_year, kind)
);

CREATE TABLE eid_greetings (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('eid_al_fitr','eid_al_adha')),
  message TEXT NOT NULL,
  card_key TEXT NOT NULL DEFAULT 'eid-lantern',
  created_at INTEGER NOT NULL
);
CREATE INDEX eid_greetings_couple ON eid_greetings(couple_id, created_at);

-- Islamic calendar personal events --------------------------------------------------------------------------------
CREATE TABLE deen_calendar_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  day TEXT,
  hijri_month INTEGER CHECK (hijri_month IS NULL OR hijri_month BETWEEN 1 AND 12),
  hijri_day INTEGER CHECK (hijri_day IS NULL OR hijri_day BETWEEN 1 AND 30),
  yearly INTEGER NOT NULL DEFAULT 1 CHECK (yearly IN (0,1)),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX deen_calendar_events_user ON deen_calendar_events(user_id);

-- Islamic learning collections, lessons, daily knowledge, activities ---------------------------------------------
CREATE TABLE deen_learning_collections (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'marriage',
  cover TEXT NOT NULL DEFAULT 'deen',
  position INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  review_status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE deen_learning_lessons (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL REFERENCES deen_learning_collections(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  classification TEXT NOT NULL DEFAULT 'editorial' CHECK (classification IN ('editorial','quranic','hadith','scholarly')),
  citations TEXT NOT NULL DEFAULT '[]',
  source_ids TEXT NOT NULL DEFAULT '[]',
  estimated_minutes INTEGER NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  review_status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX deen_learning_lessons_collection ON deen_learning_lessons(collection_id, position);

CREATE TABLE deen_learning_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES deen_learning_lessons(id) ON DELETE CASCADE,
  saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0,1)),
  completed_at INTEGER,
  reflection TEXT,
  shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0,1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE deen_activity_definitions (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'connection',
  classification TEXT NOT NULL CHECK (classification IN ('sunnah','beneficial','editorial')),
  source TEXT,
  source_id TEXT REFERENCES content_sources(id) ON DELETE SET NULL,
  review_status TEXT NOT NULL DEFAULT 'pending',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE deen_activities ADD COLUMN activity_key TEXT;
ALTER TABLE deen_activities ADD COLUMN classification TEXT;
ALTER TABLE deen_activities ADD COLUMN source TEXT;
ALTER TABLE deen_activities ADD COLUMN status TEXT NOT NULL DEFAULT 'completed';
ALTER TABLE deen_activities ADD COLUMN reflection TEXT;
ALTER TABLE deen_activities ADD COLUMN saved INTEGER NOT NULL DEFAULT 0;
ALTER TABLE deen_activities ADD COLUMN created_by TEXT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX deen_activities_couple_key ON deen_activities(couple_id, activity_key);

CREATE TABLE deen_saved_content (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_id TEXT NOT NULL REFERENCES islamic_content(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, content_id)
);

-- Hajj and Umrah planning and savings -----------------------------------------------------------------------------
ALTER TABLE pilgrimage_goals ADD COLUMN title TEXT;
ALTER TABLE pilgrimage_goals ADD COLUMN target_date TEXT;
ALTER TABLE pilgrimage_goals ADD COLUMN status TEXT NOT NULL DEFAULT 'planning';
ALTER TABLE pilgrimage_goals ADD COLUMN notes TEXT;
ALTER TABLE pilgrimage_goals ADD COLUMN created_by TEXT REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE deen_savings_goals (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'hajj' CHECK (kind IN ('hajj','umrah','other')),
  title TEXT NOT NULL,
  target_minor INTEGER NOT NULL CHECK (target_minor > 0),
  currency TEXT NOT NULL,
  target_date TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX deen_savings_goals_couple ON deen_savings_goals(couple_id);

CREATE TABLE deen_savings_contributions (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES deen_savings_goals(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  note TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL
);
CREATE INDEX deen_savings_contributions_goal ON deen_savings_contributions(goal_id);

-- Sadaqah Together and Zakat planning foundation ------------------------------------------------------------------
CREATE TABLE charity_intentions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  currency TEXT NOT NULL,
  target_minor INTEGER CHECK (target_minor IS NULL OR target_minor > 0),
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX charity_intentions_couple ON charity_intentions(couple_id);

CREATE TABLE charity_contributions (
  id TEXT PRIMARY KEY,
  intention_id TEXT REFERENCES charity_intentions(id) ON DELETE SET NULL,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL,
  note TEXT,
  contributed_on TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX charity_contributions_couple ON charity_contributions(couple_id, contributed_on);

CREATE TABLE zakat_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  year_label TEXT NOT NULL,
  currency TEXT NOT NULL,
  assets TEXT NOT NULL DEFAULT '[]',
  liabilities TEXT NOT NULL DEFAULT '[]',
  assumptions TEXT NOT NULL DEFAULT '{}',
  estimate_minor INTEGER,
  shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX zakat_plans_user ON zakat_plans(user_id);

-- Reminders -------------------------------------------------------------------------------------------------------
CREATE TABLE deen_reminders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  time_minute INTEGER NOT NULL CHECK (time_minute BETWEEN 0 AND 1439),
  days TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  last_sent_day TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX deen_reminders_user ON deen_reminders(user_id, enabled);

-- Seasonal home themes (cosmetic only; never unlocked by worship counts) ------------------------------------------
CREATE TABLE home_seasonal_themes (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  season TEXT NOT NULL CHECK (season IN ('ramadan','eid')),
  description TEXT NOT NULL,
  preview_art TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE home_seasonal_items (
  key TEXT PRIMARY KEY,
  theme_key TEXT NOT NULL REFERENCES home_seasonal_themes(key) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  art_key TEXT NOT NULL,
  slot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE home_seasonal_preferences (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  theme_key TEXT REFERENCES home_seasonal_themes(key) ON DELETE SET NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  updated_at INTEGER NOT NULL
);

-- Content version history and rollback -----------------------------------------------------------------------------
CREATE TABLE content_versions (
  id TEXT PRIMARY KEY,
  content_id TEXT NOT NULL REFERENCES islamic_content(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  snapshot TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'edit',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (content_id, version)
);
CREATE INDEX content_versions_content ON content_versions(content_id, version);

-- Publication gates enforced in addition to the application workflow ---------------------------------------------
CREATE TRIGGER islamic_content_sensitive_publication_insert
BEFORE INSERT ON islamic_content
WHEN NEW.publication_status = 'published'
  AND NEW.content_type IN ('marriage_lesson','pilgrimage_guide','zakat_education','ramadan_content','eid_content')
  AND COALESCE(NEW.approval_kind, '') <> 'scholarly'
BEGIN
  SELECT RAISE(ABORT, 'scholarly review required for this content type');
END;

CREATE TRIGGER islamic_content_sensitive_publication_update
BEFORE UPDATE OF publication_status, approval_kind, workflow_status, content_type ON islamic_content
WHEN NEW.publication_status = 'published'
  AND NEW.content_type IN ('marriage_lesson','pilgrimage_guide','zakat_education','ramadan_content','eid_content')
  AND COALESCE(NEW.approval_kind, '') <> 'scholarly'
BEGIN
  SELECT RAISE(ABORT, 'scholarly review required for this content type');
END;

CREATE TRIGGER islamic_content_quran_publication_insert
BEFORE INSERT ON islamic_content
WHEN NEW.publication_status = 'published'
  AND NEW.content_type IN ('quran_text','quran_translation')
  AND COALESCE(NEW.approval_kind, '') <> 'source_integrity'
BEGIN
  SELECT RAISE(ABORT, 'source integrity verification required for Quran content');
END;

CREATE TRIGGER islamic_content_quran_publication_update
BEFORE UPDATE OF publication_status, approval_kind, workflow_status, content_type ON islamic_content
WHEN NEW.publication_status = 'published'
  AND NEW.content_type IN ('quran_text','quran_translation')
  AND COALESCE(NEW.approval_kind, '') <> 'source_integrity'
BEGIN
  SELECT RAISE(ABORT, 'source integrity verification required for Quran content');
END;
