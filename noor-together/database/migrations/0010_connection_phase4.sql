-- Phase 4: Daily Connection & Emotional Relationship Experience
-- Every table that stores personal content carries ownership (user_id / author_id / sender_id)
-- and, where relevant, an explicit visibility or status column enforced by the API.

-- Couple-level configuration (question schedule time zone, etc.). -------------------------------------------------
ALTER TABLE couples ADD COLUMN time_zone TEXT;
ALTER TABLE user_preferences ADD COLUMN notify_privacy INTEGER NOT NULL DEFAULT 1 CHECK (notify_privacy IN (0,1));
ALTER TABLE user_preferences ADD COLUMN read_receipts INTEGER NOT NULL DEFAULT 1 CHECK (read_receipts IN (0,1));
ALTER TABLE user_preferences ADD COLUMN content_sensitivity TEXT NOT NULL DEFAULT 'reflective';
ALTER TABLE notification_preferences ADD COLUMN updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000);

-- Question library metadata. -------------------------------------------------------------------------------------
ALTER TABLE question_categories ADD COLUMN name TEXT;
ALTER TABLE question_categories ADD COLUMN description TEXT;
ALTER TABLE question_categories ADD COLUMN icon TEXT;
ALTER TABLE question_categories ADD COLUMN illustration TEXT;
ALTER TABLE question_categories ADD COLUMN accent TEXT;
ALTER TABLE question_categories ADD COLUMN status TEXT NOT NULL DEFAULT 'published';

ALTER TABLE questions ADD COLUMN subcategory TEXT NOT NULL DEFAULT 'general';
ALTER TABLE questions ADD COLUMN emotional_depth INTEGER NOT NULL DEFAULT 2;
ALTER TABLE questions ADD COLUMN estimated_seconds INTEGER NOT NULL DEFAULT 90;
ALTER TABLE questions ADD COLUMN stages TEXT NOT NULL DEFAULT '["newlywed","established","parents"]';
ALTER TABLE questions ADD COLUMN sensitivity TEXT NOT NULL DEFAULT 'general';
ALTER TABLE questions ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE questions ADD COLUMN review_status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE questions ADD COLUMN review_notes TEXT;
ALTER TABLE questions ADD COLUMN illustration TEXT;
ALTER TABLE questions ADD COLUMN follow_up TEXT;
ALTER TABLE questions ADD COLUMN reviewed_at INTEGER;
ALTER TABLE questions ADD COLUMN reviewed_by TEXT;
ALTER TABLE questions ADD COLUMN updated_by TEXT;
ALTER TABLE questions ADD COLUMN archived_at INTEGER;
CREATE INDEX questions_category_status ON questions(category_key, status);
CREATE INDEX questions_sensitivity ON questions(sensitivity);

CREATE TABLE question_translations (
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  text TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','changes_requested','rejected')),
  reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (question_id, language)
);
CREATE TABLE question_versions (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  changed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (question_id, version)
);
CREATE TABLE question_packs (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_key TEXT,
  category_key TEXT REFERENCES question_categories(key),
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','retired')),
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','changes_requested','rejected')),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE question_pack_items (
  pack_key TEXT NOT NULL REFERENCES question_packs(key) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (pack_key, question_id)
);

-- Daily question engine. -----------------------------------------------------------------------------------------
ALTER TABLE daily_questions ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE daily_questions ADD COLUMN skipped_at INTEGER;
ALTER TABLE daily_questions ADD COLUMN skipped_by TEXT;
ALTER TABLE daily_questions ADD COLUMN replaced_at INTEGER;
ALTER TABLE daily_questions ADD COLUMN source TEXT NOT NULL DEFAULT 'daily';
ALTER TABLE question_answers ADD COLUMN withdrawn_at INTEGER;

CREATE TABLE couple_seen_questions (
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  reason TEXT NOT NULL DEFAULT 'assigned',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (couple_id, question_id)
);
CREATE TABLE question_drafts (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  daily_question_id TEXT NOT NULL REFERENCES daily_questions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (daily_question_id, user_id)
);
CREATE INDEX question_drafts_user_id ON question_drafts(user_id);
CREATE TABLE question_answer_reactions (
  daily_question_id TEXT NOT NULL REFERENCES daily_questions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (daily_question_id, user_id)
);
CREATE TABLE question_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (user_id, question_id)
);
CREATE TABLE question_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  resolution_note TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  resolved_at INTEGER
);
CREATE INDEX question_reports_status ON question_reports(status);
CREATE TABLE answer_reveal_events (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  daily_question_id TEXT NOT NULL UNIQUE REFERENCES daily_questions(id) ON DELETE CASCADE,
  trigger_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  revealed_at INTEGER NOT NULL
);
CREATE TABLE question_assignments (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  daily_question_id TEXT REFERENCES daily_questions(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'extra' CHECK (kind IN ('extra','pack')),
  pack_key TEXT REFERENCES question_packs(key) ON DELETE SET NULL,
  assigned_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX question_assignments_couple_id ON question_assignments(couple_id, created_at);
CREATE TABLE question_assignment_answers (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES question_assignments(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (assignment_id, user_id)
);
CREATE TABLE couple_recommendation_settings (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  settings TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(settings)),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);

-- Shared reflections (question follow-ups, journey notes, general shared/private reflections). ---------------------
CREATE TABLE connection_reflections (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL DEFAULT 'general',
  source_id TEXT,
  body TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX connection_reflections_couple_visibility ON connection_reflections(couple_id, visibility, created_at);

-- Emotional check-ins. -------------------------------------------------------------------------------------------
CREATE TABLE mood_definitions (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  illustration TEXT NOT NULL,
  hue TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE mood_support_options (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
ALTER TABLE mood_entries ADD COLUMN intensity INTEGER;
ALTER TABLE mood_entries ADD COLUMN support_preference TEXT;
ALTER TABLE mood_entries ADD COLUMN visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared'));
ALTER TABLE mood_entries ADD COLUMN updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000);
ALTER TABLE mood_entries ADD COLUMN deleted_at INTEGER;
CREATE INDEX mood_entries_user_id_created_at ON mood_entries(user_id, created_at);
CREATE TABLE mood_reactions (
  id TEXT PRIMARY KEY,
  mood_entry_id TEXT NOT NULL REFERENCES mood_entries(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL,
  message TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX mood_reactions_mood_entry_id ON mood_reactions(mood_entry_id);
CREATE TABLE emotional_reflections (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood_entry_id TEXT REFERENCES mood_entries(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX emotional_reflections_user_id ON emotional_reflections(user_id, created_at);

-- Letters, stationery, interactions and appreciation. -----------------------------------------------------------
CREATE TABLE stationery_definitions (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  collection TEXT NOT NULL,
  background TEXT NOT NULL,
  accent TEXT NOT NULL,
  ink TEXT NOT NULL,
  font_key TEXT NOT NULL DEFAULT 'display',
  envelope_key TEXT NOT NULL,
  illustration_key TEXT,
  animation TEXT NOT NULL DEFAULT 'unfold',
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','retired')),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
ALTER TABLE love_notes ADD COLUMN title TEXT;
ALTER TABLE love_notes ADD COLUMN stationery_key TEXT REFERENCES stationery_definitions(key) ON DELETE SET NULL;
ALTER TABLE love_notes ADD COLUMN media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL;
ALTER TABLE love_notes ADD COLUMN status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('draft','sent','delivered','deleted'));
ALTER TABLE love_notes ADD COLUMN delivered_at INTEGER;
ALTER TABLE love_notes ADD COLUMN opened_at INTEGER;
ALTER TABLE love_notes ADD COLUMN reply_to_id TEXT REFERENCES love_notes(id) ON DELETE SET NULL;
ALTER TABLE love_notes ADD COLUMN updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000);
ALTER TABLE love_notes ADD COLUMN deleted_at INTEGER;
CREATE INDEX love_notes_couple_status ON love_notes(couple_id, status, created_at);
CREATE TABLE love_note_reactions (
  love_note_id TEXT NOT NULL REFERENCES love_notes(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (love_note_id, user_id)
);
CREATE TABLE emotional_interaction_definitions (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  illustration_key TEXT NOT NULL,
  accent TEXT NOT NULL DEFAULT '#D45D8C',
  animation TEXT NOT NULL DEFAULT 'float',
  category TEXT NOT NULL DEFAULT 'affection',
  home_object TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE emotional_interactions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  interaction_key TEXT NOT NULL REFERENCES emotional_interaction_definitions(key) ON DELETE RESTRICT,
  message TEXT,
  delivery_state TEXT NOT NULL DEFAULT 'sent' CHECK (delivery_state IN ('sent','seen','reacted')),
  seen_at INTEGER,
  reaction TEXT,
  reacted_at INTEGER,
  home_visible INTEGER NOT NULL DEFAULT 1 CHECK (home_visible IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX emotional_interactions_couple_created ON emotional_interactions(couple_id, created_at);
CREATE TABLE appreciation_prompts (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  text TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE TABLE appreciations (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  prompt_key TEXT REFERENCES appreciation_prompts(key) ON DELETE SET NULL,
  body TEXT NOT NULL,
  card_key TEXT NOT NULL DEFAULT 'classic',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  saved_by_recipient_at INTEGER,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX appreciations_couple_created ON appreciations(couple_id, created_at);

-- Future letters (time capsules). ----------------------------------------------------------------------------
ALTER TABLE future_letters ADD COLUMN title TEXT;
ALTER TABLE future_letters ADD COLUMN stationery_key TEXT REFERENCES stationery_definitions(key) ON DELETE SET NULL;
ALTER TABLE future_letters ADD COLUMN media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL;
ALTER TABLE future_letters ADD COLUMN status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('draft','scheduled','delivered','cancelled'));
ALTER TABLE future_letters ADD COLUMN deliver_on TEXT;
ALTER TABLE future_letters ADD COLUMN timezone TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE future_letters ADD COLUMN opened_at INTEGER;
ALTER TABLE future_letters ADD COLUMN cancelled_at INTEGER;
ALTER TABLE future_letters ADD COLUMN updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000);
CREATE INDEX future_letters_status_deliver_at ON future_letters(status, deliver_at);
CREATE TABLE future_letter_delivery_events (
  id TEXT PRIMARY KEY,
  future_letter_id TEXT NOT NULL REFERENCES future_letters(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('delivered','cancelled','skipped')),
  detail TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX future_letter_delivery_events_letter ON future_letter_delivery_events(future_letter_id);

-- Connection journeys. -------------------------------------------------------------------------------------------
CREATE TABLE journey_definitions (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_key TEXT NOT NULL,
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  category TEXT NOT NULL DEFAULT 'connection',
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','retired')),
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','changes_requested','rejected')),
  professional_review TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE journey_activities (
  id TEXT PRIMARY KEY,
  journey_key TEXT NOT NULL REFERENCES journey_definitions(key) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number > 0),
  title TEXT NOT NULL,
  activity TEXT NOT NULL,
  question TEXT,
  reflection_prompt TEXT,
  optional INTEGER NOT NULL DEFAULT 0 CHECK (optional IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (journey_key, day_number)
);
CREATE TABLE couple_journeys (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  journey_key TEXT NOT NULL REFERENCES journey_definitions(key) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','abandoned')),
  current_day INTEGER NOT NULL DEFAULT 1,
  started_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  started_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  paused_at INTEGER,
  completed_at INTEGER,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX couple_journeys_couple_status ON couple_journeys(couple_id, status);
CREATE TABLE journey_activity_completions (
  id TEXT PRIMARY KEY,
  couple_journey_id TEXT NOT NULL REFERENCES couple_journeys(id) ON DELETE CASCADE,
  activity_id TEXT NOT NULL REFERENCES journey_activities(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reflection TEXT,
  skipped INTEGER NOT NULL DEFAULT 0 CHECK (skipped IN (0,1)),
  completed_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (couple_journey_id, activity_id, user_id)
);
CREATE INDEX journey_completions_journey ON journey_activity_completions(couple_journey_id);

-- Rituals. -------------------------------------------------------------------------------------------------------
CREATE TABLE ritual_definitions (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  period TEXT NOT NULL CHECK (period IN ('morning','evening','weekly')),
  steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(steps)),
  icon TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE user_ritual_settings (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ritual_key TEXT NOT NULL REFERENCES ritual_definitions(key) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  reminder_minute INTEGER CHECK (reminder_minute BETWEEN 0 AND 1439),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (user_id, ritual_key)
);
CREATE TABLE ritual_completions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  ritual_key TEXT NOT NULL REFERENCES ritual_definitions(key) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  responses TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(responses)),
  completed_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (couple_id, ritual_key, user_id, local_date)
);
CREATE INDEX ritual_completions_couple_date ON ritual_completions(couple_id, local_date);

-- Relationship preferences. --------------------------------------------------------------------------------------
CREATE TABLE preference_categories (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE relationship_preference_definitions (
  key TEXT PRIMARY KEY,
  category_key TEXT NOT NULL REFERENCES preference_categories(key),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  prompt TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE TABLE preference_questions (
  key TEXT PRIMARY KEY,
  category_key TEXT NOT NULL REFERENCES preference_categories(key),
  text TEXT NOT NULL,
  options TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(options)),
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE TABLE preference_discovery_responses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_key TEXT NOT NULL REFERENCES preference_questions(key) ON DELETE CASCADE,
  response TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (user_id, question_key)
);
CREATE TABLE user_relationship_preferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL REFERENCES preference_categories(key),
  preference_key TEXT REFERENCES relationship_preference_definitions(key) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  importance INTEGER NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
  shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX user_relationship_preferences_user ON user_relationship_preferences(user_id);
CREATE TABLE user_relationship_preference_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preference_id TEXT,
  action TEXT NOT NULL,
  snapshot TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(snapshot)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);

-- Private couple messaging. --------------------------------------------------------------------------------------
CREATE TABLE couple_conversations (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL UNIQUE REFERENCES couples(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES couple_conversations(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT,
  kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text','photo','voice','love_note','interaction','gift')),
  body TEXT,
  reply_to_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  edited_at INTEGER,
  delivered_at INTEGER,
  read_at INTEGER,
  deleted_at INTEGER
);
CREATE INDEX messages_conversation_created ON messages(conversation_id, created_at DESC);
CREATE UNIQUE INDEX messages_sender_client ON messages(sender_id, client_id) WHERE client_id IS NOT NULL;
CREATE TABLE message_attachments (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'photo' CHECK (kind IN ('photo','voice')),
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  duration_ms INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX message_attachments_message_id ON message_attachments(message_id);
CREATE TABLE message_reactions (
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (message_id, user_id)
);
CREATE TABLE message_delivery_records (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delivered_at INTEGER,
  read_at INTEGER,
  UNIQUE (message_id, user_id)
);
CREATE TABLE message_deletions (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('everyone','me')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (message_id, user_id, scope)
);

-- Connection history, memories, home integration and notification templates. --------------------------------------
CREATE TABLE connection_events (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  ref_id TEXT,
  title TEXT,
  detail TEXT,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('shared','private')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX connection_events_couple_created ON connection_events(couple_id, visibility, created_at DESC);
CREATE TABLE connection_memories (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  title TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (couple_id, source_type, source_id)
);
CREATE TABLE home_object_actions (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL,
  action_key TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  route TEXT NOT NULL,
  illustration_key TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  UNIQUE (object_key, action_key)
);
CREATE TABLE notification_templates (
  category TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
