-- Phase 8 — NOOR Together Our Life: shared household management, finances and future planning.
-- Additive only. Existing Phase 1–7.1 tables and data are preserved. Reuses calendar_events,
-- shared_tasks, shared_goals, goal_milestones, savings_goals, dream_boards, date_ideas/couple_date_ideas,
-- meal_plan_entries and grocery_items (migrated into the canonical shopping tables below).

-- -----------------------------------------------------------------------------------------------------------------
-- Calendar
-- -----------------------------------------------------------------------------------------------------------------
ALTER TABLE calendar_events ADD COLUMN calendar_id TEXT;
ALTER TABLE calendar_events ADD COLUMN owner_id TEXT;
ALTER TABLE calendar_events ADD COLUMN created_by TEXT;
ALTER TABLE calendar_events ADD COLUMN updated_by TEXT;
ALTER TABLE calendar_events ADD COLUMN description TEXT;
ALTER TABLE calendar_events ADD COLUMN all_day INTEGER NOT NULL DEFAULT 0 CHECK (all_day IN (0,1));
ALTER TABLE calendar_events ADD COLUMN time_zone TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE calendar_events ADD COLUMN location TEXT;
ALTER TABLE calendar_events ADD COLUMN category TEXT NOT NULL DEFAULT 'shared';
ALTER TABLE calendar_events ADD COLUMN custom_category TEXT;
ALTER TABLE calendar_events ADD COLUMN color TEXT;
ALTER TABLE calendar_events ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared','availability'));
ALTER TABLE calendar_events ADD COLUMN recurrence_rule_id TEXT;
ALTER TABLE calendar_events ADD COLUMN related_task_id TEXT;
ALTER TABLE calendar_events ADD COLUMN related_trip_id TEXT;
ALTER TABLE calendar_events ADD COLUMN source TEXT NOT NULL DEFAULT 'noor' CHECK (source IN ('noor','ics_import','device_import','external'));
ALTER TABLE calendar_events ADD COLUMN external_uid TEXT;
ALTER TABLE calendar_events ADD COLUMN external_connection_id TEXT;
ALTER TABLE calendar_events ADD COLUMN status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','tentative','cancelled'));
ALTER TABLE calendar_events ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE calendar_events ADD COLUMN deleted_at INTEGER;
CREATE INDEX calendar_events_calendar_start ON calendar_events(calendar_id, starts_at);
CREATE INDEX calendar_events_owner ON calendar_events(owner_id, starts_at);
CREATE INDEX calendar_events_external_uid ON calendar_events(couple_id, external_uid);

CREATE TABLE calendars (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#4263EB',
  kind TEXT NOT NULL DEFAULT 'personal' CHECK (kind IN ('personal','shared','household','work','family')),
  default_sharing TEXT NOT NULL DEFAULT 'none' CHECK (default_sharing IN ('none','availability','details','categories')),
  shared_categories TEXT NOT NULL DEFAULT '[]',
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX calendars_couple_owner ON calendars(couple_id, owner_id);

CREATE TABLE calendar_shares (
  calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  grantee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level TEXT NOT NULL DEFAULT 'none' CHECK (level IN ('none','availability','details','categories')),
  shared_categories TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  revoked_at INTEGER,
  PRIMARY KEY (calendar_id, grantee_id)
);

CREATE TABLE calendar_event_participants (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','accepted','declined','tentative','removed')),
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  responded_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (event_id, user_id)
);
CREATE INDEX calendar_participants_user ON calendar_event_participants(user_id, status);

CREATE TABLE calendar_recurrence_rules (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily','weekly','monthly','yearly')),
  interval INTEGER NOT NULL DEFAULT 1 CHECK (interval BETWEEN 1 AND 52),
  weekdays TEXT NOT NULL DEFAULT '[]',
  count INTEGER CHECK (count IS NULL OR count BETWEEN 1 AND 750),
  until INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE calendar_event_attachments (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  label TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE calendar_external_connections (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('apple','google','outlook','device','ics')),
  account_label TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','connected','revoked','unsupported','error')),
  scopes TEXT NOT NULL DEFAULT '[]',
  read_only INTEGER NOT NULL DEFAULT 1 CHECK (read_only IN (0,1)),
  token_ref TEXT,
  last_sync_at INTEGER,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX calendar_external_connections_couple ON calendar_external_connections(couple_id, provider);

CREATE TABLE calendar_external_event_links (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES calendar_external_connections(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  event_id TEXT REFERENCES calendar_events(id) ON DELETE SET NULL,
  external_uid TEXT NOT NULL,
  calendar_ref TEXT,
  last_seen_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (connection_id, external_uid)
);

-- -----------------------------------------------------------------------------------------------------------------
-- Shared tasks and household responsibilities
-- -----------------------------------------------------------------------------------------------------------------
ALTER TABLE shared_tasks ADD COLUMN description TEXT;
ALTER TABLE shared_tasks ADD COLUMN notes TEXT;
ALTER TABLE shared_tasks ADD COLUMN category TEXT NOT NULL DEFAULT 'general';
ALTER TABLE shared_tasks ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high'));
ALTER TABLE shared_tasks ADD COLUMN scope TEXT NOT NULL DEFAULT 'shared' CHECK (scope IN ('personal','shared'));
ALTER TABLE shared_tasks ADD COLUMN visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared'));
ALTER TABLE shared_tasks ADD COLUMN created_by TEXT;
ALTER TABLE shared_tasks ADD COLUMN updated_by TEXT;
ALTER TABLE shared_tasks ADD COLUMN status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done','cancelled'));
ALTER TABLE shared_tasks ADD COLUMN due_at INTEGER;
ALTER TABLE shared_tasks ADD COLUMN reminder_at INTEGER;
ALTER TABLE shared_tasks ADD COLUMN list_id TEXT;
ALTER TABLE shared_tasks ADD COLUMN recurrence TEXT;
ALTER TABLE shared_tasks ADD COLUMN recurrence_parent_id TEXT;
ALTER TABLE shared_tasks ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shared_tasks ADD COLUMN completed_by TEXT;
ALTER TABLE shared_tasks ADD COLUMN completed_at INTEGER;
ALTER TABLE shared_tasks ADD COLUMN deleted_at INTEGER;
ALTER TABLE shared_tasks ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE shared_tasks ADD COLUMN client_mutation_id TEXT;
CREATE INDEX shared_tasks_couple_status ON shared_tasks(couple_id, status, due_at);
CREATE UNIQUE INDEX shared_tasks_client_mutation ON shared_tasks(couple_id, client_mutation_id) WHERE client_mutation_id IS NOT NULL;

CREATE TABLE task_lists (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'shared' CHECK (kind IN ('shared','personal')),
  color TEXT NOT NULL DEFAULT '#286B68',
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE task_categories (
  id TEXT PRIMARY KEY,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#286B68',
  icon TEXT NOT NULL DEFAULT 'checkbox-outline',
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX task_categories_couple_key ON task_categories(couple_id, key);

CREATE TABLE task_assignments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES shared_tasks(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  from_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','accepted','declined','reassignment_requested','cancelled')),
  note TEXT,
  responded_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX task_assignments_task ON task_assignments(task_id, status);

CREATE TABLE task_checklist_items (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES shared_tasks(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE task_comments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES shared_tasks(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX task_comments_task ON task_comments(task_id, created_at);

CREATE TABLE task_attachments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES shared_tasks(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  label TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE task_completion_history (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES shared_tasks(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  completed_at INTEGER NOT NULL,
  note TEXT
);
CREATE INDEX task_completion_history_task ON task_completion_history(task_id, completed_at);

CREATE TABLE household_responsibilities (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'household',
  notes TEXT,
  cadence TEXT NOT NULL DEFAULT 'weekly' CHECK (cadence IN ('daily','weekly','biweekly','monthly','quarterly','semi_annual','annual','custom_days')),
  interval_days INTEGER,
  weekdays TEXT NOT NULL DEFAULT '[]',
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  rotation_mode TEXT NOT NULL DEFAULT 'none' CHECK (rotation_mode IN ('none','alternate','custom')),
  rotation_users TEXT NOT NULL DEFAULT '[]',
  rotation_index INTEGER NOT NULL DEFAULT 0,
  next_due_date TEXT,
  last_completed_at INTEGER,
  last_completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  estimated_minutes INTEGER,
  reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK (reminder_enabled IN (0,1)),
  reminder_time TEXT,
  paused_until TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','archived')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX household_responsibilities_couple ON household_responsibilities(couple_id, status, next_due_date);

CREATE TABLE household_responsibility_completions (
  id TEXT PRIMARY KEY,
  responsibility_id TEXT NOT NULL REFERENCES household_responsibilities(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  due_date TEXT,
  completed_at INTEGER NOT NULL,
  note TEXT
);
CREATE INDEX household_resp_completions_resp ON household_responsibility_completions(responsibility_id, completed_at);

CREATE TABLE household_routines (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  template_key TEXT,
  title TEXT NOT NULL,
  description TEXT,
  cadence TEXT NOT NULL DEFAULT 'daily' CHECK (cadence IN ('daily','weekly','monthly')),
  time_of_day TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE household_routine_items (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL REFERENCES household_routines(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'administrative',
  minutes INTEGER,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE household_routine_completions (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL REFERENCES household_routines(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  local_date TEXT NOT NULL,
  item_ids TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (routine_id, local_date, user_id)
);

-- -----------------------------------------------------------------------------------------------------------------
-- Shopping lists, templates and pantry
-- -----------------------------------------------------------------------------------------------------------------
CREATE TABLE shopping_categories (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  color TEXT NOT NULL,
  icon TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE product_dictionary (
  id TEXT PRIMARY KEY,
  term TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE shopping_lists (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'shared' CHECK (kind IN ('shared','personal')),
  color TEXT NOT NULL DEFAULT '#286B68',
  store_name TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived','template')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX shopping_lists_couple ON shopping_lists(couple_id, status);

CREATE TABLE shopping_list_items (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  quantity REAL,
  unit TEXT,
  estimated_price_minor INTEGER CHECK (estimated_price_minor IS NULL OR estimated_price_minor >= 0),
  actual_price_minor INTEGER CHECK (actual_price_minor IS NULL OR actual_price_minor >= 0),
  currency TEXT,
  notes TEXT,
  photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  store_name TEXT,
  favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0,1)),
  checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0,1)),
  checked_at INTEGER,
  checked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','recipe','pantry','template','import')),
  source_ref TEXT,
  category_manual INTEGER NOT NULL DEFAULT 0 CHECK (category_manual IN (0,1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  client_mutation_id TEXT
);
CREATE INDEX shopping_items_list ON shopping_list_items(list_id, checked, position);
CREATE UNIQUE INDEX shopping_items_client_mutation ON shopping_list_items(list_id, client_mutation_id) WHERE client_mutation_id IS NOT NULL;
-- Idempotent check marks survive concurrent shopping from two devices.
CREATE TABLE shopping_item_mutations (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
  item_id TEXT REFERENCES shopping_list_items(id) ON DELETE SET NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  client_mutation_id TEXT NOT NULL,
  result_status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (list_id, client_mutation_id)
);

CREATE TABLE shopping_templates (
  id TEXT PRIMARY KEY,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  key TEXT,
  title TEXT NOT NULL,
  description TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX shopping_templates_key ON shopping_templates(key) WHERE key IS NOT NULL;

CREATE TABLE shopping_template_items (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES shopping_templates(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  quantity REAL,
  unit TEXT,
  estimated_price_minor INTEGER,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE pantry_items (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  quantity REAL,
  unit TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  expires_on TEXT,
  storage_location TEXT,
  purchased_on TEXT,
  minimum_quantity REAL,
  notes TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX pantry_items_couple ON pantry_items(couple_id, category, expires_on);

-- Migrate existing Ramadan Kitchen grocery items into one shared list per couple. Legacy table stays readable.
INSERT OR IGNORE INTO shopping_lists (id, couple_id, owner_id, name, kind, color, status, created_at, updated_at)
SELECT 'legacy-' || couple_id, couple_id, NULL, 'Grocery list', 'shared', '#286B68', 'active', COALESCE(MIN(created_at), 0), COALESCE(MAX(updated_at), 0)
FROM grocery_items GROUP BY couple_id;
INSERT OR IGNORE INTO shopping_list_items (id, list_id, couple_id, name, normalized_name, category, quantity, unit, checked, created_by, created_at, updated_at, position)
SELECT 'legacy-' || id, 'legacy-' || couple_id, couple_id, label, lower(trim(label)), 'other',
  CASE WHEN quantity GLOB '*[0-9]*' THEN CAST(quantity AS REAL) END,
  CASE WHEN quantity IS NOT NULL AND quantity NOT GLOB '*[0-9]*' THEN quantity END,
  checked, created_by, created_at, updated_at, rowid
FROM grocery_items;

-- -----------------------------------------------------------------------------------------------------------------
-- Recipes and year-round meal planning (rebuild meal_plan_entries to widen the meal CHECK, preserving data)
-- -----------------------------------------------------------------------------------------------------------------
CREATE TABLE recipes (
  id TEXT PRIMARY KEY,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  key TEXT,
  title TEXT NOT NULL,
  description TEXT,
  cover_art_key TEXT,
  prep_minutes INTEGER NOT NULL DEFAULT 0 CHECK (prep_minutes >= 0),
  cook_minutes INTEGER NOT NULL DEFAULT 0 CHECK (cook_minutes >= 0),
  servings INTEGER NOT NULL DEFAULT 2 CHECK (servings BETWEEN 1 AND 100),
  cuisine TEXT,
  meal_slots TEXT NOT NULL DEFAULT '[]',
  dietary_tags TEXT NOT NULL DEFAULT '[]',
  allergens TEXT NOT NULL DEFAULT '[]',
  source_attribution TEXT,
  visibility TEXT NOT NULL DEFAULT 'system' CHECK (visibility IN ('system','couple','private')),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','draft','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX recipes_key ON recipes(key) WHERE key IS NOT NULL;
CREATE INDEX recipes_couple ON recipes(couple_id, visibility, status);

CREATE TABLE recipe_ingredients (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  quantity_milli INTEGER CHECK (quantity_milli IS NULL OR quantity_milli >= 0),
  unit TEXT,
  note TEXT,
  category TEXT,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE recipe_steps (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  instruction TEXT NOT NULL,
  timer_seconds INTEGER CHECK (timer_seconds IS NULL OR timer_seconds >= 0)
);

CREATE TABLE recipe_collections (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_key TEXT,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE recipe_collection_items (
  collection_key TEXT NOT NULL REFERENCES recipe_collections(key) ON DELETE CASCADE,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_key, recipe_id)
);

CREATE TABLE life_recipe_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, recipe_id)
);

CREATE TABLE meal_plan_entries_v2 (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  meal TEXT NOT NULL,
  custom_meal TEXT,
  title TEXT NOT NULL,
  notes TEXT,
  recipe_key TEXT,
  recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
  servings INTEGER NOT NULL DEFAULT 2 CHECK (servings BETWEEN 1 AND 50),
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  guest_count INTEGER NOT NULL DEFAULT 0 CHECK (guest_count BETWEEN 0 AND 100),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  leftover_plan TEXT,
  prep_tasks TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','prepared','skipped')),
  prepared_at INTEGER,
  prepared_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  leftover_of_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('shared','private')),
  version INTEGER NOT NULL DEFAULT 1,
  client_mutation_id TEXT
);
INSERT INTO meal_plan_entries_v2 (id,couple_id,day,meal,title,notes,recipe_key,servings,assigned_to,guest_count,created_by,created_at,updated_at,leftover_plan,prep_tasks)
SELECT id,couple_id,day,meal,title,notes,recipe_key,servings,assigned_to,guest_count,created_by,created_at,updated_at,leftover_plan,prep_tasks FROM meal_plan_entries;
DROP TABLE meal_plan_entries;
ALTER TABLE meal_plan_entries_v2 RENAME TO meal_plan_entries;
CREATE INDEX meal_plan_entries_couple_day ON meal_plan_entries(couple_id, day);
CREATE INDEX meal_plan_entries_couple_status ON meal_plan_entries(couple_id, status);
CREATE UNIQUE INDEX meal_plan_client_mutation ON meal_plan_entries(couple_id, client_mutation_id) WHERE client_mutation_id IS NOT NULL;

-- -----------------------------------------------------------------------------------------------------------------
-- Finances (private by default; no bank connections, no money movement)
-- -----------------------------------------------------------------------------------------------------------------
CREATE TABLE life_financial_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_currency TEXT NOT NULL DEFAULT 'USD',
  reporting_currency TEXT NOT NULL DEFAULT 'USD',
  locale TEXT NOT NULL DEFAULT 'en',
  hide_amounts INTEGER NOT NULL DEFAULT 0 CHECK (hide_amounts IN (0,1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE financial_accounts (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'cash' CHECK (kind IN ('cash','wallet','savings_pot','other')),
  currency TEXT NOT NULL DEFAULT 'USD',
  opening_balance_minor INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE expense_categories (
  id TEXT PRIMARY KEY,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'pricetag-outline',
  color TEXT NOT NULL DEFAULT '#1F6F5C',
  position INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX expense_categories_couple_key ON expense_categories(couple_id, key);

CREATE TABLE exchange_rate_snapshots (
  id TEXT PRIMARY KEY,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  base_currency TEXT NOT NULL,
  quote_currency TEXT NOT NULL,
  rate_numerator INTEGER NOT NULL CHECK (rate_numerator > 0),
  rate_denominator INTEGER NOT NULL CHECK (rate_denominator > 0),
  source TEXT NOT NULL DEFAULT 'user_entered' CHECK (source IN ('user_entered','licensed_provider','manual_reference')),
  provider TEXT,
  effective_at INTEGER NOT NULL,
  captured_at INTEGER NOT NULL,
  note TEXT
);

CREATE TABLE financial_transactions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense','income','refund','adjustment')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor BETWEEN -1000000000000 AND 1000000000000),
  currency TEXT NOT NULL DEFAULT 'USD',
  occurred_on TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  description TEXT NOT NULL,
  paid_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  payment_method_label TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  receipt_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  account_id TEXT REFERENCES financial_accounts(id) ON DELETE SET NULL,
  budget_id TEXT,
  trip_id TEXT,
  calendar_event_id TEXT REFERENCES calendar_events(id) ON DELETE SET NULL,
  household_item_id TEXT,
  exchange_rate_snapshot_id TEXT REFERENCES exchange_rate_snapshots(id) ON DELETE SET NULL,
  note TEXT,
  void_of_id TEXT REFERENCES financial_transactions(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  split_mode TEXT CHECK (split_mode IS NULL OR split_mode IN ('equal','percentage','custom','income')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  client_mutation_id TEXT
);
CREATE INDEX financial_transactions_couple_date ON financial_transactions(couple_id, occurred_on);
CREATE INDEX financial_transactions_owner_vis ON financial_transactions(couple_id, owner_id, visibility);
CREATE UNIQUE INDEX financial_transactions_client_mutation ON financial_transactions(couple_id, client_mutation_id) WHERE client_mutation_id IS NOT NULL;

CREATE TABLE expense_allocations (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL REFERENCES financial_transactions(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  share_minor INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('equal','percentage','custom','income')),
  percentage_bp INTEGER,
  note TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (transaction_id, user_id)
);

CREATE TABLE expense_settlements (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_id TEXT REFERENCES financial_transactions(id) ON DELETE SET NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  occurred_on TEXT NOT NULL,
  note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE budgets (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  period_type TEXT NOT NULL DEFAULT 'monthly' CHECK (period_type IN ('monthly','custom')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('personal','shared')),
  rollover INTEGER NOT NULL DEFAULT 0 CHECK (rollover IN (0,1)),
  alert_enabled INTEGER NOT NULL DEFAULT 1 CHECK (alert_enabled IN (0,1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX budgets_couple_period ON budgets(couple_id, period_start, period_end);

CREATE TABLE budget_categories (
  id TEXT PRIMARY KEY,
  budget_id TEXT NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  planned_minor INTEGER NOT NULL DEFAULT 0 CHECK (planned_minor >= 0),
  rollover_minor INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (budget_id, category)
);

CREATE TABLE recurring_expenses (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  frequency TEXT NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('weekly','biweekly','monthly','quarterly','semiannual','annual','custom_days')),
  custom_days INTEGER CHECK (custom_days IS NULL OR custom_days BETWEEN 1 AND 3660),
  next_due_date TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  reminder_enabled INTEGER NOT NULL DEFAULT 1 CHECK (reminder_enabled IN (0,1)),
  responsible_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','archived')),
  last_paid_on TEXT,
  last_paid_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX recurring_expenses_couple_due ON recurring_expenses(couple_id, status, next_due_date);

CREATE TABLE recurring_expense_payments (
  id TEXT PRIMARY KEY,
  recurring_id TEXT NOT NULL REFERENCES recurring_expenses(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  due_date TEXT NOT NULL,
  paid_on TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  paid_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  transaction_id TEXT REFERENCES financial_transactions(id) ON DELETE SET NULL,
  note TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (recurring_id, due_date)
);

ALTER TABLE savings_goals ADD COLUMN name TEXT;
ALTER TABLE savings_goals ADD COLUMN illustration_key TEXT NOT NULL DEFAULT 'jar';
ALTER TABLE savings_goals ADD COLUMN visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared'));
ALTER TABLE savings_goals ADD COLUMN owner_id TEXT;
ALTER TABLE savings_goals ADD COLUMN planned_monthly_minor INTEGER;
ALTER TABLE savings_goals ADD COLUMN notes TEXT;
ALTER TABLE savings_goals ADD COLUMN target_date TEXT;
ALTER TABLE savings_goals ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','achieved','paused','archived'));
ALTER TABLE savings_goals ADD COLUMN created_by TEXT;
ALTER TABLE savings_goals ADD COLUMN deleted_at INTEGER;
ALTER TABLE savings_goals ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
CREATE INDEX savings_goals_status ON savings_goals(couple_id, status);

CREATE TABLE savings_contributions (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor <> 0),
  currency TEXT NOT NULL,
  contributed_on TEXT NOT NULL,
  note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reversed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX savings_contributions_goal ON savings_contributions(goal_id, contributed_on);

CREATE TABLE financial_obligations (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  original_amount_minor INTEGER NOT NULL CHECK (original_amount_minor > 0),
  remaining_amount_minor INTEGER NOT NULL CHECK (remaining_amount_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_schedule TEXT,
  next_due_date TEXT,
  notes TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','settled','paused')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER
);

CREATE TABLE obligation_payments (
  id TEXT PRIMARY KEY,
  obligation_id TEXT NOT NULL REFERENCES financial_obligations(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  paid_on TEXT NOT NULL,
  note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE financial_audit_log (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  transaction_id TEXT,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX financial_audit_couple ON financial_audit_log(couple_id, created_at);

-- -----------------------------------------------------------------------------------------------------------------
-- Future planning: goals (reusing shared_goals/goal_milestones), dream boards, roadmap
-- -----------------------------------------------------------------------------------------------------------------
ALTER TABLE shared_goals ADD COLUMN description TEXT;
ALTER TABLE shared_goals ADD COLUMN scope TEXT NOT NULL DEFAULT 'shared' CHECK (scope IN ('personal','shared'));
ALTER TABLE shared_goals ADD COLUMN owner_id TEXT;
ALTER TABLE shared_goals ADD COLUMN visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared'));
ALTER TABLE shared_goals ADD COLUMN horizon TEXT NOT NULL DEFAULT 'medium_term' CHECK (horizon IN ('short_term','medium_term','long_term'));
ALTER TABLE shared_goals ADD COLUMN category TEXT NOT NULL DEFAULT 'other';
ALTER TABLE shared_goals ADD COLUMN target_date TEXT;
ALTER TABLE shared_goals ADD COLUMN progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100);
ALTER TABLE shared_goals ADD COLUMN illustration_key TEXT;
ALTER TABLE shared_goals ADD COLUMN related_savings_goal_id TEXT;
ALTER TABLE shared_goals ADD COLUMN document_ids TEXT NOT NULL DEFAULT '[]';
ALTER TABLE shared_goals ADD COLUMN created_by TEXT;
ALTER TABLE shared_goals ADD COLUMN paused_at INTEGER;
ALTER TABLE shared_goals ADD COLUMN abandoned_at INTEGER;
ALTER TABLE shared_goals ADD COLUMN deleted_at INTEGER;
ALTER TABLE shared_goals ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE shared_goals ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE goal_milestones ADD COLUMN description TEXT;
ALTER TABLE goal_milestones ADD COLUMN due_date TEXT;
ALTER TABLE goal_milestones ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
ALTER TABLE goal_milestones ADD COLUMN completed_by TEXT;

CREATE TABLE life_goal_checklist_items (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES shared_goals(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE life_goal_updates (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES shared_goals(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  progress INTEGER CHECK (progress IS NULL OR progress BETWEEN 0 AND 100),
  created_at INTEGER NOT NULL
);

CREATE TABLE life_goal_links (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  goal_id TEXT NOT NULL REFERENCES shared_goals(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('task','savings_goal','document','calendar_event','trip')),
  target_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (goal_id, kind, target_id)
);

ALTER TABLE dream_boards ADD COLUMN owner_id TEXT;
ALTER TABLE dream_boards ADD COLUMN visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared'));
ALTER TABLE dream_boards ADD COLUMN category TEXT NOT NULL DEFAULT 'custom';
ALTER TABLE dream_boards ADD COLUMN description TEXT;
ALTER TABLE dream_boards ADD COLUMN cover_key TEXT;
ALTER TABLE dream_boards ADD COLUMN template_key TEXT;
ALTER TABLE dream_boards ADD COLUMN document TEXT NOT NULL DEFAULT '{}';
ALTER TABLE dream_boards ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE dream_boards ADD COLUMN updated_by TEXT;
ALTER TABLE dream_boards ADD COLUMN deleted_at INTEGER;
CREATE INDEX dream_boards_couple ON dream_boards(couple_id, deleted_at);

CREATE TABLE dream_board_elements (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES dream_boards(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('text','image','illustration','sticker','goal','savings','milestone','shape')),
  title TEXT,
  body TEXT,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  savings_goal_id TEXT REFERENCES savings_goals(id) ON DELETE SET NULL,
  life_goal_id TEXT REFERENCES shared_goals(id) ON DELETE SET NULL,
  x REAL NOT NULL DEFAULT 0.1,
  y REAL NOT NULL DEFAULT 0.1,
  width REAL NOT NULL DEFAULT 0.3,
  height REAL NOT NULL DEFAULT 0.2,
  rotation REAL NOT NULL DEFAULT 0,
  z_index INTEGER NOT NULL DEFAULT 0,
  style TEXT NOT NULL DEFAULT '{}',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX dream_board_elements_board ON dream_board_elements(board_id, z_index);

CREATE TABLE dream_board_templates (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  palette TEXT NOT NULL DEFAULT '[]',
  layout TEXT NOT NULL DEFAULT 'editorial_grid',
  cover_key TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE life_roadmap_entries (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  horizon TEXT NOT NULL DEFAULT 'next_year' CHECK (horizon IN ('next_month','three_months','next_year','three_years','five_years','ten_years','custom')),
  start_on TEXT,
  target_on TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','achieved','paused','abandoned')),
  related_goal_id TEXT REFERENCES shared_goals(id) ON DELETE SET NULL,
  illustration_key TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

-- -----------------------------------------------------------------------------------------------------------------
-- Date planner extensions (reusing date_ideas / couple_date_ideas)
-- -----------------------------------------------------------------------------------------------------------------
ALTER TABLE couple_date_ideas ADD COLUMN estimated_budget_minor INTEGER;
ALTER TABLE couple_date_ideas ADD COLUMN currency TEXT;
ALTER TABLE couple_date_ideas ADD COLUMN location TEXT;
ALTER TABLE couple_date_ideas ADD COLUMN calendar_event_id TEXT;
ALTER TABLE couple_date_ideas ADD COLUMN memory_id TEXT;
ALTER TABLE couple_date_ideas ADD COLUMN completed_at INTEGER;
ALTER TABLE couple_date_ideas ADD COLUMN created_by TEXT;
ALTER TABLE couple_date_ideas ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE couple_date_ideas ADD COLUMN collection_key TEXT;

CREATE TABLE date_plan_tasks (
  id TEXT PRIMARY KEY,
  couple_date_idea_id TEXT NOT NULL REFERENCES couple_date_ideas(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE life_date_collections (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  cover_key TEXT,
  setting TEXT NOT NULL DEFAULT 'either' CHECK (setting IN ('indoor','outdoor','either')),
  long_distance INTEGER NOT NULL DEFAULT 0 CHECK (long_distance IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE life_date_collection_items (
  collection_key TEXT NOT NULL REFERENCES life_date_collections(key) ON DELETE CASCADE,
  idea_id TEXT NOT NULL REFERENCES date_ideas(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_key, idea_id)
);

-- -----------------------------------------------------------------------------------------------------------------
-- Travel planner
-- -----------------------------------------------------------------------------------------------------------------
CREATE TABLE trips (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  travel_collection_id TEXT,
  title TEXT NOT NULL,
  destination TEXT,
  start_date TEXT,
  end_date TEXT,
  travelers TEXT NOT NULL DEFAULT '[]',
  estimated_budget_minor INTEGER CHECK (estimated_budget_minor IS NULL OR estimated_budget_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  transportation_notes TEXT,
  accommodation_notes TEXT,
  cover_art_key TEXT,
  emergency_contacts TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planning' CHECK (status IN ('planning','confirmed_by_user','completed','cancelled')),
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX trips_couple ON trips(couple_id, status, start_date);

CREATE TABLE trip_members (
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'traveler',
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','accepted','declined','removed')),
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  responded_at INTEGER,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (trip_id, user_id)
);

CREATE TABLE trip_itinerary_items (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  day_date TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  title TEXT NOT NULL,
  description TEXT,
  location TEXT,
  activity_type TEXT NOT NULL DEFAULT 'activity',
  transportation_notes TEXT,
  duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  estimated_cost_minor INTEGER CHECK (estimated_cost_minor IS NULL OR estimated_cost_minor >= 0),
  currency TEXT,
  meal_plan TEXT,
  reservation_reference_id TEXT,
  attachments TEXT NOT NULL DEFAULT '[]',
  calendar_event_id TEXT REFERENCES calendar_events(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX trip_itinerary_trip ON trip_itinerary_items(trip_id, day_date, position);

CREATE TABLE trip_reservation_references (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  reference TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'other',
  notes TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE trip_saved_places (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  notes TEXT,
  address_label TEXT,
  link TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE trip_packing_lists (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'shared' CHECK (kind IN ('shared','individual')),
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  template_key TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE trip_packing_items (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL REFERENCES trip_packing_lists(id) ON DELETE CASCADE,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'custom',
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 999),
  note TEXT,
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  packed INTEGER NOT NULL DEFAULT 0 CHECK (packed IN (0,1)),
  packed_at INTEGER,
  packed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE trip_budget_items (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  estimated_minor INTEGER NOT NULL DEFAULT 0 CHECK (estimated_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (trip_id, category)
);

CREATE TABLE trip_expense_links (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  transaction_id TEXT NOT NULL REFERENCES financial_transactions(id) ON DELETE CASCADE,
  budget_category TEXT NOT NULL DEFAULT 'other',
  created_at INTEGER NOT NULL,
  UNIQUE (trip_id, transaction_id)
);

CREATE TABLE packing_templates (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE packing_template_items (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL REFERENCES packing_templates(key) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'custom',
  quantity INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  assignment TEXT NOT NULL DEFAULT 'individual' CHECK (assignment IN ('shared','individual')),
  position INTEGER NOT NULL DEFAULT 0
);

-- -----------------------------------------------------------------------------------------------------------------
-- Household inventory, maintenance and document vault
-- -----------------------------------------------------------------------------------------------------------------
CREATE TABLE household_inventory (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  purchase_date TEXT,
  purchase_price_minor INTEGER CHECK (purchase_price_minor IS NULL OR purchase_price_minor >= 0),
  currency TEXT,
  warranty_expires_on TEXT,
  serial_number TEXT,
  receipt_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  maintenance_notes TEXT,
  location_label TEXT,
  ownership TEXT NOT NULL DEFAULT 'shared' CHECK (ownership IN ('shared','owner','other')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX household_inventory_couple ON household_inventory(couple_id, category);

CREATE TABLE household_maintenance (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  description TEXT,
  inventory_id TEXT REFERENCES household_inventory(id) ON DELETE SET NULL,
  last_service_date TEXT,
  next_service_date TEXT,
  recurrence TEXT,
  estimated_cost_minor INTEGER CHECK (estimated_cost_minor IS NULL OR estimated_cost_minor >= 0),
  currency TEXT,
  service_provider_notes TEXT,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK (reminder_enabled IN (0,1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','archived')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE household_service_records (
  id TEXT PRIMARY KEY,
  maintenance_id TEXT NOT NULL REFERENCES household_maintenance(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  serviced_on TEXT NOT NULL,
  cost_minor INTEGER CHECK (cost_minor IS NULL OR cost_minor >= 0),
  currency TEXT,
  provider TEXT,
  notes TEXT,
  receipt_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE vault_documents (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('marriage_certificate','travel_document','insurance','rental_agreement','warranty','education','receipt','property','other')),
  description TEXT,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  file_name TEXT,
  mime TEXT,
  size_bytes INTEGER CHECK (size_bytes IS NULL OR size_bytes >= 0),
  expires_on TEXT,
  renewal_reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK (renewal_reminder_enabled IN (0,1)),
  renewal_reminder_days INTEGER NOT NULL DEFAULT 30,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived','deleted')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER
);
CREATE INDEX vault_documents_couple ON vault_documents(couple_id, owner_id, visibility);

CREATE TABLE vault_document_sharing_events (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES vault_documents(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('shared','revoked','downloaded','deleted')),
  created_at INTEGER NOT NULL
);

-- -----------------------------------------------------------------------------------------------------------------
-- Family organizer, life planning, collaborative decisions, reviews
-- -----------------------------------------------------------------------------------------------------------------
CREATE TABLE family_contacts (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT,
  contact_note TEXT,
  birth_date TEXT,
  anniversary_date TEXT,
  notes TEXT,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE family_occasions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  contact_id TEXT REFERENCES family_contacts(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  occasion_type TEXT NOT NULL DEFAULT 'other' CHECK (occasion_type IN ('birthday','anniversary','visit','gathering','gift','other')),
  occasion_date TEXT NOT NULL,
  yearly INTEGER NOT NULL DEFAULT 1 CHECK (yearly IN (0,1)),
  notes TEXT,
  reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK (reminder_enabled IN (0,1)),
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER
);
CREATE INDEX family_occasions_date ON family_occasions(couple_id, occasion_date);

CREATE TABLE family_visits (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  contact_id TEXT REFERENCES family_contacts(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  planned_on TEXT,
  location_label TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','done','cancelled')),
  calendar_event_id TEXT REFERENCES calendar_events(id) ON DELETE SET NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE family_gift_ideas (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  contact_id TEXT REFERENCES family_contacts(id) ON DELETE SET NULL,
  occasion_id TEXT REFERENCES family_occasions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  estimated_cost_minor INTEGER CHECK (estimated_cost_minor IS NULL OR estimated_cost_minor >= 0),
  currency TEXT,
  status TEXT NOT NULL DEFAULT 'idea' CHECK (status IN ('idea','bought','wrapped','given')),
  notes TEXT,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE family_plans (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  template_key TEXT,
  title TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  archived_at INTEGER,
  deleted_at INTEGER,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE family_plan_items (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES family_plans(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE family_planning_templates (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE shared_decisions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','revealed','decided','archived')),
  voting_mode TEXT NOT NULL DEFAULT 'open' CHECK (voting_mode IN ('open','private_until_both')),
  final_option_id TEXT,
  final_notes TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  decided_at INTEGER,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE decision_options (
  id TEXT PRIMARY KEY,
  decision_id TEXT NOT NULL REFERENCES shared_decisions(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  link TEXT,
  photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  estimated_cost_minor INTEGER CHECK (estimated_cost_minor IS NULL OR estimated_cost_minor >= 0),
  currency TEXT,
  advantages TEXT,
  disadvantages TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE decision_criteria (
  id TEXT PRIMARY KEY,
  decision_id TEXT NOT NULL REFERENCES shared_decisions(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  weight INTEGER NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 10),
  position INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE decision_responses (
  id TEXT PRIMARY KEY,
  decision_id TEXT NOT NULL REFERENCES shared_decisions(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  option_id TEXT REFERENCES decision_options(id) ON DELETE SET NULL,
  scores TEXT NOT NULL DEFAULT '{}',
  preference_note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (decision_id, user_id)
);

CREATE TABLE decision_comments (
  id TEXT PRIMARY KEY,
  decision_id TEXT NOT NULL REFERENCES shared_decisions(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE life_review_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'weekly' CHECK (kind IN ('weekly','monthly')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed','cancelled')),
  started_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  current_section TEXT,
  together_session_id TEXT,
  summary TEXT NOT NULL DEFAULT '{}',
  notes TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX life_review_sessions_couple ON life_review_sessions(couple_id, kind, period_start);

CREATE TABLE life_review_items (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES life_review_sessions(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  section_key TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  decision TEXT,
  included_shared INTEGER NOT NULL DEFAULT 1 CHECK (included_shared IN (0,1)),
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  position INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE weekly_review_templates (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  sections TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL,
  license TEXT NOT NULL
);

-- -----------------------------------------------------------------------------------------------------------------
-- Reminders, activity inbox, dashboard preferences and shared sync receipts
-- -----------------------------------------------------------------------------------------------------------------
CREATE TABLE life_reminders (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT,
  category TEXT NOT NULL CHECK (category IN ('calendar','task','household','shopping','meal','bill','savings','maintenance','document','travel','date','family','review')),
  source_type TEXT,
  source_id TEXT,
  kind TEXT NOT NULL DEFAULT 'one_time' CHECK (kind IN ('one_time','recurring')),
  due_at INTEGER NOT NULL,
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  recurrence TEXT,
  snoozed_until INTEGER,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','dismissed','completed','cancelled')),
  last_triggered_at INTEGER,
  next_trigger_at INTEGER,
  trigger_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX life_reminders_couple_status ON life_reminders(couple_id, status, next_trigger_at);
CREATE INDEX life_reminders_owner ON life_reminders(owner_id, status);

CREATE TABLE life_reminder_deliveries (
  id TEXT PRIMARY KEY,
  reminder_id TEXT NOT NULL REFERENCES life_reminders(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scheduled_for INTEGER NOT NULL,
  delivered_at INTEGER,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','skipped_quiet','skipped_disabled','failed','snoozed')),
  channel TEXT NOT NULL DEFAULT 'in_app',
  error TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (reminder_id, user_id, scheduled_for)
);

CREATE TABLE life_reminder_preferences (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  quiet_start INTEGER,
  quiet_end INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, category)
);

CREATE TABLE life_dashboard_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hidden_sections TEXT NOT NULL DEFAULT '[]',
  section_order TEXT NOT NULL DEFAULT '[]',
  compact_mode INTEGER NOT NULL DEFAULT 0 CHECK (compact_mode IN (0,1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE life_activity_items (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  route TEXT,
  source_type TEXT,
  source_id TEXT,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread','open','read','accepted','declined','archived')),
  metadata TEXT NOT NULL DEFAULT '{}',
  read_at INTEGER,
  archived_at INTEGER,
  responded_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX life_activity_recipient ON life_activity_items(recipient_id, status, created_at);

CREATE TABLE life_sync_receipts (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  client_mutation_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  result_status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (couple_id, client_mutation_id)
);

-- -----------------------------------------------------------------------------------------------------------------
-- Content studio catalogs (original artwork, templates, categories, versioning)
-- -----------------------------------------------------------------------------------------------------------------
CREATE TABLE life_artwork_assets (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  art_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE life_templates (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','in_review','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE life_admin_versions (
  id TEXT PRIMARY KEY,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  snapshot TEXT NOT NULL,
  note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX life_admin_versions_resource ON life_admin_versions(resource_type, resource_id, version);

CREATE TABLE life_admin_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE life_household_categories (
  id TEXT PRIMARY KEY,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX life_household_categories_couple_key ON life_household_categories(couple_id, key);
