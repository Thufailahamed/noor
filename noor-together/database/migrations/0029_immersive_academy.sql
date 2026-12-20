-- Phase 10.1: Immersive Academy — Our Stories, Conversation Simulator, Skills Lab,
-- Marriage Life Simulator, Financial Harmony Lab and Family Decision Lab.
-- Additive only. Story/simulation definitions are data (never executable code) seeded from
-- @noor-together/academy so new stories publish via Academy Studio without an app update.
-- Learner progress is owner-scoped; subjective choices carry perspectives, never scores.

CREATE TABLE academy_characters (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  couple_key TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  cultural_notes TEXT NOT NULL DEFAULT '',
  palette TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(palette)),
  pose_notes TEXT NOT NULL DEFAULT ''
);
CREATE TABLE academy_environments (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  day TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(day)),
  night TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(night)),
  objects TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(objects))
);

CREATE TABLE academy_stories (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('story','simulation')),
  category TEXT,
  title TEXT NOT NULL,
  synopsis TEXT NOT NULL DEFAULT '',
  objectives TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(objectives)),
  duration_minutes INTEGER NOT NULL DEFAULT 5 CHECK (duration_minutes >= 1 AND duration_minutes <= 60),
  cover_key TEXT NOT NULL DEFAULT '',
  environment_key TEXT NOT NULL,
  character_keys TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(character_keys)),
  chapters TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(chapters)),
  definition TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(definition)),
  start_node_id TEXT NOT NULL,
  source_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(source_ids)),
  skill_keys TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(skill_keys)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','archived')),
  review_status TEXT NOT NULL DEFAULT 'draft',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX academy_stories_kind_status ON academy_stories(kind, status, title);

-- Publication gate mirrors Phase 10: nothing unreviewed publishes through SQL or the API.
CREATE TRIGGER academy_story_publish_gate
BEFORE INSERT ON academy_stories
WHEN NEW.status = 'published' AND NEW.review_status NOT IN ('editorial_approved','scholarly_approved','professionally_reviewed')
BEGIN SELECT RAISE(ABORT, 'academy story requires review before publication'); END;
CREATE TRIGGER academy_story_publish_gate_update
BEFORE UPDATE OF status ON academy_stories
WHEN NEW.status = 'published' AND NEW.review_status NOT IN ('editorial_approved','scholarly_approved','professionally_reviewed')
BEGIN SELECT RAISE(ABORT, 'academy story requires review before publication'); END;

CREATE TABLE academy_story_progress (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  story_key TEXT NOT NULL REFERENCES academy_stories(key) ON DELETE CASCADE,
  node_id TEXT NOT NULL,
  variables TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(variables)),
  history TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(history)),
  completed_chapters TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(completed_chapters)),
  taken_choices TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(taken_choices)),
  finished INTEGER NOT NULL DEFAULT 0 CHECK (finished IN (0,1)),
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, story_key)
);
CREATE INDEX academy_story_progress_user ON academy_story_progress(user_id, updated_at);

CREATE TABLE academy_skills (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'communication',
  explanation TEXT NOT NULL DEFAULT '',
  illustration_key TEXT NOT NULL DEFAULT '',
  exercise_kind TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  stimulus TEXT CHECK (stimulus IS NULL OR json_valid(stimulus)),
  options TEXT CHECK (options IS NULL OR json_valid(options)),
  steps TEXT CHECK (steps IS NULL OR json_valid(steps)),
  fields TEXT CHECK (fields IS NULL OR json_valid(fields)),
  example TEXT NOT NULL DEFAULT '',
  activity TEXT NOT NULL DEFAULT '',
  source_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(source_ids)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived'))
);

CREATE TABLE academy_skill_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_key TEXT NOT NULL REFERENCES academy_skills(key) ON DELETE CASCADE,
  result TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(result)),
  created_at INTEGER NOT NULL
);
CREATE INDEX academy_skill_attempts_user ON academy_skill_attempts(user_id, created_at);

CREATE TABLE academy_family_decisions (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  options TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(options)),
  source_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(source_ids)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived'))
);

CREATE TABLE academy_lab_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('life_sim','finance','family_decision')),
  state TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(state)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX academy_lab_sessions_user ON academy_lab_sessions(user_id, kind, updated_at);
