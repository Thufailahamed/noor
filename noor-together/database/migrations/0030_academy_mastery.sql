-- Phase 10.2: Academy mastery — couples workshops, persistent onboarding preferences and
-- supporting indexes. Additive only; existing Academy data is preserved.
-- Workshop runs are couple-scoped; private preparation responses are owner-scoped rows and
-- only responses explicitly set to visibility='shared' are readable by the current spouse.

ALTER TABLE academy_preferences ADD COLUMN preferred_schedule TEXT NOT NULL DEFAULT 'any' CHECK (preferred_schedule IN ('any','morning','evening','weekend'));
ALTER TABLE academy_preferences ADD COLUMN preferred_mode TEXT NOT NULL DEFAULT 'either' CHECK (preferred_mode IN ('individual','shared','either'));

CREATE TABLE academy_workshops (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  synopsis TEXT NOT NULL DEFAULT '',
  objectives TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(objectives)),
  duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes >= 5 AND duration_minutes <= 120),
  cover_key TEXT NOT NULL DEFAULT '',
  environment_key TEXT NOT NULL,
  character_keys TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(character_keys)),
  steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(steps)),
  source_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(source_ids)),
  action_label TEXT,
  action_route TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','archived')),
  review_status TEXT NOT NULL DEFAULT 'draft',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX academy_workshops_status ON academy_workshops(status, title);

-- Publication gate mirrors lessons and stories: nothing unreviewed publishes through SQL or API.
CREATE TRIGGER academy_workshop_publish_gate
BEFORE INSERT ON academy_workshops
WHEN NEW.status = 'published' AND NEW.review_status NOT IN ('editorial_approved','scholarly_approved','professionally_reviewed')
BEGIN SELECT RAISE(ABORT, 'academy workshop requires review before publication'); END;
CREATE TRIGGER academy_workshop_publish_gate_update
BEFORE UPDATE OF status ON academy_workshops
WHEN NEW.status = 'published' AND NEW.review_status NOT IN ('editorial_approved','scholarly_approved','professionally_reviewed')
BEGIN SELECT RAISE(ABORT, 'academy workshop requires review before publication'); END;

CREATE TABLE academy_workshop_runs (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  workshop_key TEXT NOT NULL REFERENCES academy_workshops(key) ON DELETE CASCADE,
  invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','paused','completed','cancelled')),
  current_step INTEGER NOT NULL DEFAULT 0 CHECK (current_step >= 0),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX academy_workshop_runs_couple ON academy_workshop_runs(couple_id, status, updated_at);

CREATE TABLE academy_workshop_participants (
  run_id TEXT NOT NULL REFERENCES academy_workshop_runs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('host','guest')),
  joined_at INTEGER,
  completed_at INTEGER,
  PRIMARY KEY (run_id, user_id)
);
CREATE INDEX academy_workshop_participants_user ON academy_workshop_participants(user_id, run_id);

CREATE TABLE academy_workshop_responses (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES academy_workshop_runs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  step_key TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (run_id, user_id, step_key)
);
CREATE INDEX academy_workshop_responses_run ON academy_workshop_responses(run_id, visibility, updated_at);

-- Supporting indexes for owner-scoped library/journal reads added in Phase 10.2 audits.
CREATE INDEX IF NOT EXISTS academy_journal_couple_shared ON academy_journal_entries(couple_id, visibility, updated_at);
CREATE INDEX IF NOT EXISTS academy_worksheets_couple_shared ON academy_worksheet_responses(couple_id, visibility);
CREATE INDEX IF NOT EXISTS academy_sources_type ON academy_sources(type, review_status);

-- Review history for immersive content (stories/simulations/workshops). The Phase 10 review
-- table has a CHECK limited to lessons/scenarios, so immersive content gets its own audited log.
CREATE TABLE academy_immersive_reviews (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL CHECK (content_type IN ('story','simulation','workshop')),
  content_id TEXT NOT NULL,
  review_type TEXT NOT NULL CHECK (review_type IN ('editorial','religious','professional')),
  status TEXT NOT NULL CHECK (status IN ('pending','approved','changes_requested','rejected')),
  reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX academy_immersive_reviews_content ON academy_immersive_reviews(content_type, content_id, created_at);
