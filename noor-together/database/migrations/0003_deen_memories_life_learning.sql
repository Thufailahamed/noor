-- Religious content is never published without a source and an approved review.
CREATE TABLE content_sources (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  reference TEXT NOT NULL,
  url TEXT,
  license TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE islamic_content (
  id TEXT PRIMARY KEY,
  classification TEXT NOT NULL CHECK (classification IN ('quran','hadith','dua','scholarly','editorial')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  language TEXT NOT NULL,
  translator TEXT,
  source_id TEXT REFERENCES content_sources(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL DEFAULT 1,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','changes_requested','rejected')),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft','published','withdrawn')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  CHECK (publication_status <> 'published' OR (review_status='approved' AND source_id IS NOT NULL))
);
CREATE INDEX islamic_content_publication_status ON islamic_content(publication_status);
CREATE TABLE content_reviews (
  id TEXT PRIMARY KEY,
  content_id TEXT NOT NULL REFERENCES islamic_content(id) ON DELETE CASCADE,
  content_version INTEGER NOT NULL,
  reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX content_reviews_content_id ON content_reviews(content_id);
CREATE TABLE dua_collections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE duas (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL REFERENCES dua_collections(id) ON DELETE CASCADE,
  content_id TEXT NOT NULL REFERENCES islamic_content(id) ON DELETE RESTRICT,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE shared_duas (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  for_partner INTEGER NOT NULL DEFAULT 0 CHECK (for_partner IN (0,1)),
  shared INTEGER NOT NULL DEFAULT 1 CHECK (shared IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX shared_duas_couple_id ON shared_duas(couple_id);
CREATE TABLE quran_goals (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('reading','listening')),
  target INTEGER NOT NULL CHECK (target > 0),
  unit TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX quran_goals_couple_id ON quran_goals(couple_id);
CREATE TABLE quran_goal_progress (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  goal_id TEXT NOT NULL REFERENCES quran_goals(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX quran_goal_progress_goal_id ON quran_goal_progress(goal_id);
CREATE TABLE deen_activities (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  done_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX deen_activities_couple_id ON deen_activities(couple_id);
CREATE TABLE ramadan_plans (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  hijri_year INTEGER NOT NULL,
  plan TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX ramadan_plans_couple_id ON ramadan_plans(couple_id);
CREATE TABLE pilgrimage_goals (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('hajj','umrah')),
  target_year INTEGER,
  checklist TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX pilgrimage_goals_couple_id ON pilgrimage_goals(couple_id);
CREATE TABLE media_assets (
  id TEXT PRIMARY KEY,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX media_assets_couple_id ON media_assets(couple_id);
CREATE TABLE memories (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  note TEXT,
  happened_on TEXT NOT NULL,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX memories_couple_id ON memories(couple_id);
CREATE TABLE memory_albums (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX memory_albums_couple_id ON memory_albums(couple_id);
CREATE TABLE memory_album_items (
  album_id TEXT NOT NULL REFERENCES memory_albums(id) ON DELETE CASCADE,
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (album_id, memory_id)
);
CREATE TABLE memory_letters (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  open_after TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX memory_letters_couple_id ON memory_letters(couple_id);
CREATE TABLE important_dates (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  yearly INTEGER NOT NULL DEFAULT 1 CHECK (yearly IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX important_dates_couple_id ON important_dates(couple_id);
CREATE TABLE recap_jobs (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX recap_jobs_couple_id ON recap_jobs(couple_id);
CREATE TABLE shared_goals (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','done','archived')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX shared_goals_couple_id ON shared_goals(couple_id);
CREATE TABLE goal_milestones (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES shared_goals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX goal_milestones_goal_id ON goal_milestones(goal_id);
CREATE TABLE shared_checklists (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX shared_checklists_couple_id ON shared_checklists(couple_id);
CREATE TABLE shared_tasks (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  checklist_id TEXT REFERENCES shared_checklists(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  due_date TEXT,
  done_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX shared_tasks_couple_id ON shared_tasks(couple_id);
CREATE TABLE calendar_events (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX calendar_events_couple_id ON calendar_events(couple_id);
CREATE INDEX calendar_events_couple_id_starts_at ON calendar_events(couple_id, starts_at);
CREATE TABLE dream_boards (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX dream_boards_couple_id ON dream_boards(couple_id);
CREATE TABLE dream_board_items (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES dream_boards(id) ON DELETE CASCADE,
  caption TEXT,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX dream_board_items_board_id ON dream_board_items(board_id);
-- Targets and manual progress only. No bank connections or financial credentials.
CREATE TABLE savings_goals (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  goal_id TEXT NOT NULL REFERENCES shared_goals(id) ON DELETE CASCADE,
  currency TEXT NOT NULL,
  target_minor INTEGER NOT NULL CHECK (target_minor > 0),
  saved_minor INTEGER NOT NULL DEFAULT 0 CHECK (saved_minor >= 0),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX savings_goals_couple_id ON savings_goals(couple_id);
CREATE TABLE courses (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  summary TEXT,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected')),
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','retired')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE course_modules (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX course_modules_course_id ON course_modules(course_id);
CREATE TABLE lessons (
  id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected'))
);
CREATE INDEX lessons_module_id ON lessons(module_id);
CREATE TABLE learning_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0,1)),
  completed_at INTEGER,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (user_id, lesson_id)
);
CREATE TABLE guided_exercises (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL
);
CREATE TABLE exercise_responses (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL REFERENCES guided_exercises(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX exercise_responses_user_id ON exercise_responses(user_id);
