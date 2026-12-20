-- Phase 10: NOOR Academy — Islamic Marriage Academy and interactive relationship education.
-- Additive only. Catalog tables are seeded from @noor-together/academy (database/seeds/academy_content.sql)
-- so new content can be published from Academy Studio without an app update. User tables are private by
-- default: lesson reflections, journal bodies and assessment answers are owner-only rows and are never
-- returned through couple, admin, widget or analytics surfaces. Safety-path content is never seeded as
-- published shared content; the safety path ships as a draft with private support resources only.

CREATE TABLE academy_learning_paths (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  topics TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(topics)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('published','draft','archived')),
  sensitive INTEGER NOT NULL DEFAULT 0 CHECK (sensitive IN (0,1)),
  adult_required INTEGER NOT NULL DEFAULT 0 CHECK (adult_required IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE academy_sources (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('quran','hadith','scholarly','professional','organisation','original')),
  title TEXT NOT NULL,
  reference TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  review_status TEXT NOT NULL DEFAULT 'verification_pending',
  last_verified TEXT,
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE academy_courses (
  id TEXT PRIMARY KEY,
  path_key TEXT NOT NULL REFERENCES academy_learning_paths(key) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'introductory' CHECK (difficulty IN ('introductory','core','advanced')),
  cover_key TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free','premium_future')),
  classification TEXT NOT NULL DEFAULT 'editorial' CHECK (classification IN ('editorial','religious','professional')),
  review_status TEXT NOT NULL DEFAULT 'draft',
  religious_review TEXT NOT NULL DEFAULT 'verification_pending',
  professional_review TEXT NOT NULL DEFAULT 'verification_pending',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','archived')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX academy_courses_path ON academy_courses(path_key, status, title);

CREATE TABLE academy_modules (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (course_id, position)
);

CREATE TABLE academy_lessons (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES academy_courses(id) ON DELETE CASCADE,
  module_id TEXT REFERENCES academy_modules(id) ON DELETE SET NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL DEFAULT '',
  minutes INTEGER NOT NULL DEFAULT 5 CHECK (minutes >= 1 AND minutes <= 60),
  illustration_key TEXT NOT NULL DEFAULT '',
  blocks TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(blocks)),
  source_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(source_ids)),
  classification TEXT NOT NULL DEFAULT 'editorial' CHECK (classification IN ('editorial','religious','professional')),
  review_status TEXT NOT NULL DEFAULT 'draft',
  religious_review TEXT NOT NULL DEFAULT 'verification_pending',
  professional_review TEXT NOT NULL DEFAULT 'verification_pending',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','archived','correction_required')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  UNIQUE (course_id, slug)
);
CREATE INDEX academy_lessons_course ON academy_lessons(course_id, status, position);

-- Publication gate: editorial lessons need editorial approval; religious/professional classifications
-- additionally need their matching review. Nothing unreviewed publishes through SQL or the API.
CREATE TRIGGER academy_lesson_publish_gate
BEFORE INSERT ON academy_lessons
WHEN NEW.status = 'published' AND (NEW.review_status <> 'editorial_approved' AND NEW.review_status <> 'scholarly_approved' AND NEW.review_status <> 'professionally_reviewed')
BEGIN SELECT RAISE(ABORT, 'academy lesson requires review before publication'); END;
CREATE TRIGGER academy_lesson_publish_gate_update
BEFORE UPDATE OF status ON academy_lessons
WHEN NEW.status = 'published' AND (NEW.review_status <> 'editorial_approved' AND NEW.review_status <> 'scholarly_approved' AND NEW.review_status <> 'professionally_reviewed')
BEGIN SELECT RAISE(ABORT, 'academy lesson requires review before publication'); END;
CREATE TRIGGER academy_course_publish_gate
BEFORE INSERT ON academy_courses
WHEN NEW.status = 'published' AND NEW.review_status = 'draft'
BEGIN SELECT RAISE(ABORT, 'academy course requires review before publication'); END;
CREATE TRIGGER academy_course_publish_gate_update
BEFORE UPDATE OF status ON academy_courses
WHEN NEW.status = 'published' AND NEW.review_status = 'draft'
BEGIN SELECT RAISE(ABORT, 'academy course requires review before publication'); END;

CREATE TABLE academy_content_source_links (
  content_type TEXT NOT NULL CHECK (content_type IN ('course','lesson','scenario','daily')),
  content_id TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES academy_sources(id) ON DELETE CASCADE,
  PRIMARY KEY (content_type, content_id, source_id)
);

CREATE TABLE academy_content_reviews (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL CHECK (content_type IN ('course','lesson','scenario')),
  content_id TEXT NOT NULL,
  review_type TEXT NOT NULL CHECK (review_type IN ('editorial','religious','professional')),
  status TEXT NOT NULL CHECK (status IN ('pending','approved','changes_requested','rejected')),
  reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX academy_reviews_content ON academy_content_reviews(content_type, content_id, created_at);

CREATE TABLE academy_scenarios (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  context TEXT NOT NULL,
  characters TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(characters)),
  illustration_key TEXT NOT NULL DEFAULT '',
  reflection_prompt TEXT NOT NULL DEFAULT '',
  review_status TEXT NOT NULL DEFAULT 'draft',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE academy_scenario_nodes (
  id TEXT PRIMARY KEY,
  scenario_key TEXT NOT NULL REFERENCES academy_scenarios(key) ON DELETE CASCADE,
  node_id TEXT NOT NULL,
  speaker TEXT NOT NULL,
  dialogue TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (scenario_key, node_id)
);
CREATE TABLE academy_scenario_choices (
  id TEXT PRIMARY KEY,
  scenario_key TEXT NOT NULL REFERENCES academy_scenarios(key) ON DELETE CASCADE,
  node_id TEXT NOT NULL,
  choice_id TEXT NOT NULL,
  label TEXT NOT NULL,
  explanation TEXT NOT NULL,
  perspective TEXT NOT NULL DEFAULT '',
  next_node_id TEXT,
  UNIQUE (scenario_key, node_id, choice_id)
);

CREATE TABLE academy_daily_lessons (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  insight TEXT NOT NULL,
  example TEXT NOT NULL DEFAULT '',
  activity TEXT NOT NULL DEFAULT '',
  source_id TEXT REFERENCES academy_sources(id) ON DELETE SET NULL,
  minutes INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived'))
);

CREATE TABLE academy_programs (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  days INTEGER NOT NULL CHECK (days IN (7,14,21,30,60,90)),
  course_key TEXT NOT NULL REFERENCES academy_courses(id) ON DELETE CASCADE,
  summary TEXT NOT NULL DEFAULT '',
  shared INTEGER NOT NULL DEFAULT 1 CHECK (shared IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived'))
);

CREATE TABLE academy_worksheets (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  fields TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(fields)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived'))
);

CREATE TABLE academy_artwork_assets (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  character_key TEXT,
  provenance TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived'))
);

CREATE TABLE academy_entitlement_mappings (
  course_id TEXT PRIMARY KEY REFERENCES academy_courses(id) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'free',
  entitlement TEXT,
  always_free INTEGER NOT NULL DEFAULT 1 CHECK (always_free IN (0,1))
);

-- ---- Per-user learning state (private by default) -----------------------------------------------------------
CREATE TABLE academy_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  interests TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(interests)),
  life_stage TEXT CHECK (life_stage IS NULL OR life_stage IN ('preparing','newlywed','established','parents','expecting','long_distance')),
  preferred_minutes INTEGER,
  preferred_formats TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(preferred_formats)),
  personalization_enabled INTEGER NOT NULL DEFAULT 1 CHECK (personalization_enabled IN (0,1)),
  daily_categories TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(daily_categories)),
  adult_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (adult_confirmed IN (0,1)),
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE academy_enrollments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES academy_courses(id) ON DELETE CASCADE,
  enrolled_at INTEGER NOT NULL,
  completed_at INTEGER,
  UNIQUE (user_id, course_id)
);
CREATE INDEX academy_enrollments_user ON academy_enrollments(user_id, enrolled_at);

CREATE TABLE academy_lesson_progress (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES academy_lessons(id) ON DELETE CASCADE,
  completed_at INTEGER,
  saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0,
  reflection TEXT,
  answers TEXT CHECK (answers IS NULL OR json_valid(answers)),
  time_spent_seconds INTEGER NOT NULL DEFAULT 0,
  audio_position_seconds INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, lesson_id)
);
CREATE INDEX academy_progress_user ON academy_lesson_progress(user_id, updated_at);

CREATE TABLE academy_assessment_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES academy_courses(id) ON DELETE CASCADE,
  percent INTEGER NOT NULL CHECK (percent >= 0 AND percent <= 100),
  passed INTEGER NOT NULL CHECK (passed IN (0,1)),
  answers TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(answers)),
  created_at INTEGER NOT NULL
);

CREATE TABLE academy_scenario_responses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scenario_key TEXT NOT NULL REFERENCES academy_scenarios(key) ON DELETE CASCADE,
  node_id TEXT NOT NULL,
  choice_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, scenario_key, node_id)
);

CREATE TABLE academy_bookmarks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES academy_lessons(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE academy_journal_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  lesson_id TEXT REFERENCES academy_lessons(id) ON DELETE SET NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX academy_journal_user ON academy_journal_entries(user_id, updated_at);

CREATE TABLE academy_shared_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  course_id TEXT REFERENCES academy_courses(id) ON DELETE SET NULL,
  lesson_id TEXT NOT NULL REFERENCES academy_lessons(id) ON DELETE CASCADE,
  invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','paused','completed','cancelled')),
  current_block INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  shared_takeaway TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE academy_shared_session_participants (
  session_id TEXT NOT NULL REFERENCES academy_shared_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'participant',
  joined_at INTEGER,
  PRIMARY KEY (session_id, user_id)
);

CREATE TABLE academy_program_enrollments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_key TEXT NOT NULL REFERENCES academy_programs(key) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','abandoned')),
  current_day INTEGER NOT NULL DEFAULT 0,
  completed_days TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(completed_days)),
  skipped_days TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(skipped_days)),
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, program_key)
);

CREATE TABLE academy_worksheet_responses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  worksheet_key TEXT NOT NULL REFERENCES academy_worksheets(key) ON DELETE CASCADE,
  answers TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(answers)),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, worksheet_key)
);

CREATE TABLE academy_certificates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES academy_courses(id) ON DELETE CASCADE,
  participant_name TEXT NOT NULL,
  identifier TEXT NOT NULL UNIQUE,
  design_key TEXT NOT NULL DEFAULT 'academy-certificate-emerald-v1',
  issued_at INTEGER NOT NULL,
  UNIQUE (user_id, course_id)
);

CREATE TABLE academy_downloads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL,
  content_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  downloaded_at INTEGER NOT NULL,
  expires_at INTEGER,
  status TEXT NOT NULL DEFAULT 'downloaded' CHECK (status IN ('downloaded','removed','expired')),
  UNIQUE (user_id, content_type, content_id)
);
