-- Phase 8.1 — NOOR Together Intelligent Life Engine, Family Command Center, automation, scheduling,
-- grocery/meal intelligence, advanced financial planning, life projects, celebrations and unified experience.
-- Additive migration. Existing Phase 1–8 tables and rows are preserved. Every couple-scoped row is
-- deleted by cascade if the couple row is purged; APIs remain the authorization boundary.

-- =================================================================================================================
-- 1. Automation (rules, versions, registry, conditions, actions, executions, templates, permissions)
-- =================================================================================================================
CREATE TABLE automation_rules (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal','shared')),
  name TEXT NOT NULL,
  description TEXT,
  trigger_type TEXT NOT NULL,
  trigger_config TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(trigger_config)),
  conditions TEXT CHECK (conditions IS NULL OR json_valid(conditions)),
  actions TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(actions)),
  execution_policy TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(execution_policy)),
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  confirmation_required INTEGER NOT NULL DEFAULT 0 CHECK (confirmation_required IN (0,1)),
  template_key TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX automation_rules_couple_owner ON automation_rules(couple_id, owner_id, deleted_at);
CREATE INDEX automation_rules_enabled_trigger ON automation_rules(enabled, trigger_type);

CREATE TABLE automation_rule_versions (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  definition TEXT NOT NULL CHECK (json_valid(definition)),
  change_note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (rule_id, version)
);

CREATE TABLE automation_triggers (
  key TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  config_schema TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(config_schema)),
  required_permission TEXT NOT NULL,
  owner_only_private INTEGER NOT NULL DEFAULT 0 CHECK (owner_only_private IN (0,1)),
  sensitive INTEGER NOT NULL DEFAULT 0 CHECK (sensitive IN (0,1)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL DEFAULT 'Original NOOR Together automation trigger registry',
  license TEXT NOT NULL DEFAULT 'NOOR Together original work license v1',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE automation_conditions (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
  group_path TEXT NOT NULL DEFAULT 'root',
  field TEXT NOT NULL,
  operator TEXT NOT NULL,
  value TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX automation_conditions_rule ON automation_conditions(rule_id);

CREATE TABLE automation_actions (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  action_type TEXT NOT NULL,
  config TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(config)),
  requires_confirmation INTEGER NOT NULL DEFAULT 0 CHECK (requires_confirmation IN (0,1)),
  created_at INTEGER NOT NULL
);
CREATE INDEX automation_actions_rule ON automation_actions(rule_id, position);

CREATE TABLE automation_executions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  rule_id TEXT REFERENCES automation_rules(id) ON DELETE SET NULL,
  rule_version INTEGER NOT NULL DEFAULT 1,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_scope TEXT NOT NULL DEFAULT 'shared',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('pending_confirmation','queued','running','completed','failed','skipped','cancelled','undone')),
  skip_reason TEXT,
  matched INTEGER NOT NULL DEFAULT 0 CHECK (matched IN (0,1)),
  actions_planned INTEGER NOT NULL DEFAULT 0,
  actions_executed INTEGER NOT NULL DEFAULT 0,
  actions_failed INTEGER NOT NULL DEFAULT 0,
  confirmation_required INTEGER NOT NULL DEFAULT 0 CHECK (confirmation_required IN (0,1)),
  confirmed_at INTEGER,
  confirmed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  depth INTEGER NOT NULL DEFAULT 0,
  correlation_id TEXT,
  causation_chain TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(causation_chain)),
  error_code TEXT,
  error_message TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER,
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (couple_id, rule_id, event_id, rule_version)
);
CREATE INDEX automation_executions_couple_rule ON automation_executions(couple_id, rule_id, created_at);
CREATE INDEX automation_executions_status ON automation_executions(status, created_at);
CREATE INDEX automation_executions_event ON automation_executions(couple_id, event_id);

CREATE TABLE automation_execution_steps (
  id TEXT PRIMARY KEY,
  execution_id TEXT NOT NULL REFERENCES automation_executions(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  action_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','executed','skipped','failed','undone')),
  requires_confirmation INTEGER NOT NULL DEFAULT 0 CHECK (requires_confirmation IN (0,1)),
  target_type TEXT,
  target_id TEXT,
  result_summary TEXT,
  error_code TEXT,
  undo_supported INTEGER NOT NULL DEFAULT 1 CHECK (undo_supported IN (0,1)),
  undo_data TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(undo_data)),
  executed_at INTEGER,
  undone_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX automation_steps_execution ON automation_execution_steps(execution_id, position);

CREATE TABLE automation_templates (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  scope_suggestion TEXT NOT NULL DEFAULT 'shared' CHECK (scope_suggestion IN ('personal','shared')),
  trigger_type TEXT NOT NULL,
  trigger_config TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(trigger_config)),
  conditions TEXT CHECK (conditions IS NULL OR json_valid(conditions)),
  actions TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(actions)),
  execution_policy TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(execution_policy)),
  art_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','in_review','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX automation_templates_category ON automation_templates(category, status);

CREATE TABLE automation_permissions (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
  permission_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'granted' CHECK (status IN ('pending','granted','revoked')),
  requested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  granted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  granted_at INTEGER NOT NULL,
  approved_at INTEGER,
  revoked_at INTEGER,
  UNIQUE (rule_id, permission_key)
);

-- =================================================================================================================
-- 2. Scheduling, planning, briefings and availability
-- =================================================================================================================
CREATE TABLE planner_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  working_hours TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(working_hours)),
  planning_hours TEXT NOT NULL DEFAULT '[{"start":"09:00","end":"21:00"}]' CHECK (json_valid(planning_hours)),
  quiet_hours TEXT NOT NULL DEFAULT '[{"start":"22:00","end":"06:00"}]' CHECK (json_valid(quiet_hours)),
  minimum_notice_minutes INTEGER NOT NULL DEFAULT 0 CHECK (minimum_notice_minutes BETWEEN 0 AND 10080),
  max_continuous_minutes INTEGER NOT NULL DEFAULT 120 CHECK (max_continuous_minutes BETWEEN 15 AND 720),
  break_minutes INTEGER NOT NULL DEFAULT 5 CHECK (break_minutes BETWEEN 0 AND 120),
  travel_buffer_minutes INTEGER NOT NULL DEFAULT 0 CHECK (travel_buffer_minutes BETWEEN 0 AND 240),
  max_flexible_minutes_per_day INTEGER NOT NULL DEFAULT 480 CHECK (max_flexible_minutes_per_day BETWEEN 0 AND 1440),
  hide_optional_suggestions INTEGER NOT NULL DEFAULT 0 CHECK (hide_optional_suggestions IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE daily_plans (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_date TEXT NOT NULL,
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','accepted','archived')),
  timeline TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(timeline)),
  suggestions TEXT NOT NULL DEFAULT '[]',
  accepted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, plan_date)
);
CREATE INDEX daily_plans_couple_date ON daily_plans(couple_id, plan_date);

CREATE TABLE planner_time_blocks (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_date TEXT NOT NULL,
  title TEXT NOT NULL,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  block_type TEXT NOT NULL DEFAULT 'task' CHECK (block_type IN ('task','break','focus','reserved','meal','routine','reminder','custom')),
  task_id TEXT REFERENCES shared_tasks(id) ON DELETE SET NULL,
  flexible INTEGER NOT NULL DEFAULT 1 CHECK (flexible IN (0,1)),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','done','cancelled')),
  color TEXT,
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','suggestion','automation','calendar_draft')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (end_at > start_at)
);
CREATE INDEX planner_blocks_user_date ON planner_time_blocks(user_id, plan_date, start_at);

CREATE TABLE availability_preferences (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  activity_type TEXT NOT NULL DEFAULT 'any',
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 15 AND 720),
  preferred_days TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(preferred_days)),
  preferred_time_of_day TEXT NOT NULL DEFAULT 'any' CHECK (preferred_time_of_day IN ('any','morning','afternoon','evening','night')),
  minimum_notice_minutes INTEGER NOT NULL DEFAULT 30 CHECK (minimum_notice_minutes BETWEEN 0 AND 10080),
  share_availability INTEGER NOT NULL DEFAULT 0 CHECK (share_availability IN (0,1)),
  working_hours TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(working_hours)),
  planning_hours TEXT NOT NULL DEFAULT '[{"start":"09:00","end":"21:00"}]' CHECK (json_valid(planning_hours)),
  quiet_hours TEXT NOT NULL DEFAULT '[{"start":"22:00","end":"06:00"}]' CHECK (json_valid(quiet_hours)),
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, activity_type)
);

CREATE TABLE scheduling_suggestions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'shared_activity' CHECK (kind IN ('daily','weekly','shared_activity','household','date','project')),
  target_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  activity_type TEXT,
  from_at INTEGER,
  to_at INTEGER,
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 15 AND 720),
  slots TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(slots)),
  status TEXT NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested','accepted','declined','countered','expired','cancelled')),
  accepted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  responded_at INTEGER,
  metadata TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX scheduling_suggestions_couple ON scheduling_suggestions(couple_id, status, created_at);

CREATE TABLE briefing_preferences (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'morning' CHECK (kind IN ('morning','evening')),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  delivery_time TEXT NOT NULL DEFAULT '07:30',
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  sections TEXT NOT NULL DEFAULT '["schedule","reminders","household","meal","sharedActivities","deadlines","goals","reflection"]' CHECK (json_valid(sections)),
  include_reflection INTEGER NOT NULL DEFAULT 1 CHECK (include_reflection IN (0,1)),
  notify INTEGER NOT NULL DEFAULT 0 CHECK (notify IN (0,1)),
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, kind)
);

CREATE TABLE briefing_history (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'morning' CHECK (kind IN ('morning','evening')),
  local_date TEXT NOT NULL,
  generated_at INTEGER NOT NULL,
  briefing TEXT NOT NULL CHECK (json_valid(briefing)),
  notification_sent INTEGER NOT NULL DEFAULT 0 CHECK (notification_sent IN (0,1)),
  read_at INTEGER,
  UNIQUE (user_id, kind, local_date)
);

CREATE TABLE evening_review_history (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  review TEXT NOT NULL CHECK (json_valid(review)),
  reflected_on TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, local_date)
);

-- =================================================================================================================
-- 3. Household intelligence, autopilot, grocery and meal intelligence
-- =================================================================================================================
CREATE TABLE household_routine_templates (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  area TEXT NOT NULL,
  cadence TEXT NOT NULL CHECK (cadence IN ('daily','weekly','biweekly','monthly','seasonal')),
  weekday INTEGER CHECK (weekday IS NULL OR weekday BETWEEN 0 AND 6),
  suggested_time TEXT NOT NULL DEFAULT '09:00',
  items TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(items)),
  automation_template_keys TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(automation_template_keys)),
  seasonal TEXT CHECK (seasonal IS NULL OR seasonal IN ('ramadan','eid','summer','winter')),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','in_review','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE household_autopilot_configs (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  template_key TEXT,
  title TEXT NOT NULL,
  description TEXT,
  area TEXT NOT NULL DEFAULT 'cleaning',
  cadence TEXT NOT NULL DEFAULT 'weekly' CHECK (cadence IN ('daily','weekly','biweekly','monthly','seasonal')),
  weekday INTEGER CHECK (weekday IS NULL OR weekday BETWEEN 0 AND 6),
  time_of_day TEXT NOT NULL DEFAULT '09:00',
  items TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(items)),
  rotation_enabled INTEGER NOT NULL DEFAULT 0 CHECK (rotation_enabled IN (0,1)),
  rotation_users TEXT NOT NULL DEFAULT '[]',
  rotation_index INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','vacation','archived')),
  paused_until TEXT,
  seasonal TEXT CHECK (seasonal IS NULL OR seasonal IN ('ramadan','eid','summer','winter')),
  automation_template_keys TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(automation_template_keys)),
  next_run_date TEXT,
  last_run_date TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX household_autopilot_couple ON household_autopilot_configs(couple_id, status, next_run_date);

CREATE TABLE household_autopilot_runs (
  id TEXT PRIMARY KEY,
  autopilot_id TEXT NOT NULL REFERENCES household_autopilot_configs(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  run_date TEXT NOT NULL,
  items_created TEXT NOT NULL DEFAULT '[]',
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','skipped','failed')),
  created_at INTEGER NOT NULL,
  UNIQUE (autopilot_id, run_date)
);

CREATE TABLE responsibility_availability (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL,
  CHECK (ends_at > starts_at)
);
CREATE INDEX responsibility_availability_user ON responsibility_availability(couple_id, user_id, starts_at);

CREATE TABLE responsibility_pool_claims (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  responsibility_id TEXT NOT NULL REFERENCES household_responsibilities(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'offered' CHECK (status IN ('offered','accepted','declined','cancelled')),
  offered_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT,
  created_at INTEGER NOT NULL,
  responded_at INTEGER
);
CREATE INDEX responsibility_pool_resp ON responsibility_pool_claims(responsibility_id, status);

CREATE TABLE ingredient_dictionary (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'other',
  default_unit TEXT,
  density_g_per_ml REAL CHECK (density_g_per_ml IS NULL OR density_g_per_ml > 0),
  aliases TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(aliases)),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  provenance TEXT NOT NULL DEFAULT 'Original NOOR Together ingredient dictionary',
  license TEXT NOT NULL DEFAULT 'NOOR Together original work license v1',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE ingredient_unit_conversions (
  id TEXT PRIMARY KEY,
  from_unit TEXT NOT NULL,
  to_unit TEXT NOT NULL,
  factor TEXT NOT NULL,
  dimension TEXT NOT NULL CHECK (dimension IN ('mass','volume','count','custom')),
  ingredient_name TEXT,
  source TEXT NOT NULL DEFAULT 'standard_kitchen_reference',
  note TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (from_unit, to_unit, ingredient_name)
);

CREATE TABLE grocery_generation_records (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  source_meal_from TEXT,
  source_meal_to TEXT,
  source_recipe_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(source_recipe_ids)),
  list_id TEXT REFERENCES shopping_lists(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'preview' CHECK (status IN ('preview','confirmed','cancelled')),
  draft TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(draft)),
  pantry_confirmed_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(pantry_confirmed_ids)),
  duplicates_skipped INTEGER NOT NULL DEFAULT 0,
  added_count INTEGER NOT NULL DEFAULT 0,
  estimated_total_minor INTEGER CHECK (estimated_total_minor IS NULL OR estimated_total_minor >= 0),
  currency TEXT,
  idempotency_key TEXT,
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  UNIQUE (couple_id, idempotency_key)
);
CREATE INDEX grocery_generation_couple ON grocery_generation_records(couple_id, created_at);

CREATE TABLE meal_recommendation_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  cuisines TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(cuisines)),
  dietary TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(dietary)),
  allergies TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(allergies)),
  max_prep_minutes INTEGER CHECK (max_prep_minutes IS NULL OR max_prep_minutes BETWEEN 5 AND 600),
  max_cost_per_serving_minor INTEGER CHECK (max_cost_per_serving_minor IS NULL OR max_cost_per_serving_minor >= 0),
  servings INTEGER NOT NULL DEFAULT 2 CHECK (servings BETWEEN 1 AND 50),
  pantry_priority INTEGER NOT NULL DEFAULT 1 CHECK (pantry_priority IN (0,1)),
  strict_dietary INTEGER NOT NULL DEFAULT 0 CHECK (strict_dietary IN (0,1)),
  ramadan_mode INTEGER NOT NULL DEFAULT 0 CHECK (ramadan_mode IN (0,1)),
  variety_window_days INTEGER NOT NULL DEFAULT 7 CHECK (variety_window_days BETWEEN 0 AND 60),
  slot_preferences TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(slot_preferences)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE meal_recommendation_runs (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  week_start TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested','partially_accepted','accepted','discarded')),
  suggestions TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(suggestions)),
  filtered TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(filtered)),
  preferences_snapshot TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(preferences_snapshot)),
  created_at INTEGER NOT NULL
);
CREATE INDEX meal_recommendation_runs_couple ON meal_recommendation_runs(couple_id, week_start);

CREATE TABLE leftover_items (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  meal_entry_id TEXT REFERENCES meal_plan_entries(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  quantity REAL CHECK (quantity IS NULL OR quantity >= 0),
  unit TEXT,
  stored_on TEXT,
  storage_location TEXT NOT NULL DEFAULT 'fridge' CHECK (storage_location IN ('fridge','freezer','pantry','other')),
  is_frozen INTEGER NOT NULL DEFAULT 0 CHECK (is_frozen IN (0,1)),
  use_by TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','used','discarded','frozen')),
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX leftover_items_couple ON leftover_items(couple_id, status, use_by);

-- =================================================================================================================
-- 4. Advanced financial planning
-- =================================================================================================================
CREATE TABLE financial_scenarios (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  currency TEXT NOT NULL DEFAULT 'USD',
  base_scenario_id TEXT REFERENCES financial_scenarios(id) ON DELETE SET NULL,
  horizon_months INTEGER NOT NULL DEFAULT 12 CHECK (horizon_months BETWEEN 1 AND 240),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX financial_scenarios_couple ON financial_scenarios(couple_id, visibility, status);

CREATE TABLE financial_scenario_assumptions (
  id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL REFERENCES financial_scenarios(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  initial_savings_minor INTEGER NOT NULL DEFAULT 0 CHECK (initial_savings_minor >= 0),
  monthly_income_minor INTEGER NOT NULL DEFAULT 0 CHECK (monthly_income_minor >= 0),
  monthly_expenses_minor INTEGER NOT NULL DEFAULT 0 CHECK (monthly_expenses_minor >= 0),
  monthly_contributions_minor INTEGER NOT NULL DEFAULT 0 CHECK (monthly_contributions_minor >= 0),
  annual_return_basis_points INTEGER NOT NULL DEFAULT 0 CHECK (annual_return_basis_points BETWEEN 0 AND 3000),
  one_time_events TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(one_time_events)),
  goals TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(goals)),
  notes TEXT,
  updated_at INTEGER NOT NULL,
  UNIQUE (scenario_id)
);

CREATE TABLE financial_forecast_snapshots (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  currency TEXT NOT NULL DEFAULT 'USD',
  start_date TEXT NOT NULL,
  horizon_days INTEGER NOT NULL CHECK (horizon_days BETWEEN 1 AND 730),
  opening_balance_minor INTEGER NOT NULL DEFAULT 0,
  inputs_fingerprint TEXT NOT NULL,
  forecast TEXT NOT NULL CHECK (json_valid(forecast)),
  lowest_balance_minor INTEGER,
  ending_projected_minor INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX financial_forecast_snapshots_couple ON financial_forecast_snapshots(couple_id, created_at);

CREATE TABLE financial_insights (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  insight_key TEXT NOT NULL,
  category TEXT NOT NULL,
  as_of_date TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','dismissed','expired')),
  dismissed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, insight_key, as_of_date)
);

CREATE TABLE financial_insight_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  disabled_categories TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(disabled_categories)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE financial_calculator_presets (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  calculator_key TEXT NOT NULL,
  name TEXT NOT NULL,
  inputs TEXT NOT NULL CHECK (json_valid(inputs)),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX financial_calculator_presets_couple ON financial_calculator_presets(couple_id, owner_id);

CREATE TABLE financial_calculator_definitions (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  input_schema TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(input_schema)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL DEFAULT 'Original NOOR Together educational calculator',
  license TEXT NOT NULL DEFAULT 'NOOR Together original work license v1',
  updated_at INTEGER NOT NULL
);

CREATE TABLE savings_visual_links (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  savings_goal_id TEXT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  environment_key TEXT NOT NULL CHECK (environment_key IN ('future_home','travel_together','dream_garden','education_journey','business_dream')),
  milestone_config TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(milestone_config)),
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (savings_goal_id)
);

-- =================================================================================================================
-- 5. Life Projects
-- =================================================================================================================
CREATE TABLE life_projects (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'custom',
  cover_art_key TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','archived')),
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  start_date TEXT,
  target_date TEXT,
  estimated_budget_minor INTEGER CHECK (estimated_budget_minor IS NULL OR estimated_budget_minor >= 0),
  currency TEXT,
  completed_at INTEGER,
  archived_at INTEGER,
  template_key TEXT,
  template_version INTEGER,
  template_application_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX life_projects_couple ON life_projects(couple_id, status, target_date);

CREATE TABLE project_members (
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','removed')),
  joined_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE project_milestones (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','done','blocked')),
  completed_at INTEGER,
  completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX project_milestones_project ON project_milestones(project_id, position);

CREATE TABLE project_tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  milestone_id TEXT REFERENCES project_milestones(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  stage TEXT,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','blocked','done','cancelled')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes BETWEEN 0 AND 10000),
  due_date TEXT,
  completed_at INTEGER,
  completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX project_tasks_project ON project_tasks(project_id, status, due_date);
CREATE INDEX project_tasks_couple ON project_tasks(couple_id, assignee_id, status);

CREATE TABLE project_dependencies (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  depends_on_task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  CHECK (task_id <> depends_on_task_id),
  UNIQUE (task_id, depends_on_task_id)
);
CREATE INDEX project_dependencies_project ON project_dependencies(project_id);

CREATE TABLE project_milestone_dependencies (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES project_milestones(id) ON DELETE CASCADE,
  depends_on_milestone_id TEXT NOT NULL REFERENCES project_milestones(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  CHECK (milestone_id <> depends_on_milestone_id),
  UNIQUE (milestone_id, depends_on_milestone_id)
);

CREATE TABLE project_budget_links (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  budget_id TEXT REFERENCES budgets(id) ON DELETE SET NULL,
  budget_category TEXT,
  allocated_minor INTEGER CHECK (allocated_minor IS NULL OR allocated_minor >= 0),
  currency TEXT,
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX project_budget_links_project ON project_budget_links(project_id);

CREATE TABLE project_resource_links (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('calendar_event','task','document','trip','decision','savings_goal','celebration','dream_board','financial_transaction','note','recipe')),
  resource_id TEXT NOT NULL,
  label TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (project_id, resource_type, resource_id)
);

CREATE TABLE project_notes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE project_templates (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_art_key TEXT,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','in_review','published','archived')),
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE project_history (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata)),
  created_at INTEGER NOT NULL
);
CREATE INDEX project_history_project ON project_history(project_id, created_at);

-- =================================================================================================================
-- 6. Celebrations, anniversary planning and gift organizer
-- =================================================================================================================
CREATE TABLE celebrations (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'custom' CHECK (type IN ('anniversary','nikah','wedding','eid','iftar','family_reunion','birthday','personal_milestone','custom')),
  theme TEXT,
  event_date TEXT,
  start_time TEXT,
  end_time TEXT,
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  location_label TEXT,
  menu_notes TEXT,
  decoration_notes TEXT,
  invitation_notes TEXT,
  budget_minor INTEGER CHECK (budget_minor IS NULL OR budget_minor >= 0),
  currency TEXT,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  surprise INTEGER NOT NULL DEFAULT 0 CHECK (surprise IN (0,1)),
  template_key TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planning' CHECK (status IN ('planning','confirmed','completed','cancelled')),
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX celebrations_couple ON celebrations(couple_id, status, event_date);

CREATE TABLE celebration_tasks (
  id TEXT PRIMARY KEY,
  celebration_id TEXT NOT NULL REFERENCES celebrations(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  stage TEXT,
  category TEXT NOT NULL DEFAULT 'planning',
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','cancelled')),
  assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX celebration_tasks_celebration ON celebration_tasks(celebration_id, position);

CREATE TABLE celebration_guest_records (
  id TEXT PRIMARY KEY,
  celebration_id TEXT NOT NULL REFERENCES celebrations(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT,
  contact_note TEXT,
  rsvp TEXT NOT NULL DEFAULT 'invited' CHECK (rsvp IN ('invited','accepted','declined','tentative')),
  dietary_note TEXT,
  plus_ones INTEGER NOT NULL DEFAULT 0 CHECK (plus_ones BETWEEN 0 AND 20),
  notes TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX celebration_guests_celebration ON celebration_guest_records(celebration_id);

CREATE TABLE anniversary_plans (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  celebration_id TEXT REFERENCES celebrations(id) ON DELETE SET NULL,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  anniversary_date TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  surprise INTEGER NOT NULL DEFAULT 1 CHECK (surprise IN (0,1)),
  private_notes TEXT,
  reservation_notes TEXT,
  surprise_notes TEXT,
  countdown_enabled INTEGER NOT NULL DEFAULT 1 CHECK (countdown_enabled IN (0,1)),
  reminder_days_before INTEGER NOT NULL DEFAULT 30 CHECK (reminder_days_before BETWEEN 1 AND 365),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX anniversary_plans_couple ON anniversary_plans(couple_id, owner_id, visibility);

CREATE TABLE gift_ideas (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  recipient_kind TEXT NOT NULL DEFAULT 'family' CHECK (recipient_kind IN ('partner','family','friend','other')),
  recipient_label TEXT,
  recipient_contact_id TEXT REFERENCES family_contacts(id) ON DELETE SET NULL,
  celebration_id TEXT REFERENCES celebrations(id) ON DELETE SET NULL,
  occasion TEXT NOT NULL DEFAULT 'custom' CHECK (occasion IN ('anniversary','birthday','eid','wedding','graduation','thank_you','just_because','custom')),
  title TEXT NOT NULL,
  description TEXT,
  product_url TEXT,
  estimated_budget_minor INTEGER CHECK (estimated_budget_minor IS NULL OR estimated_budget_minor >= 0),
  currency TEXT,
  purchase_status TEXT NOT NULL DEFAULT 'idea' CHECK (purchase_status IN ('idea','considered','purchased','wrapped','given')),
  purchase_price_minor INTEGER CHECK (purchase_price_minor IS NULL OR purchase_price_minor >= 0),
  delivery_notes TEXT,
  wrapping_task TEXT,
  wrapping_done INTEGER NOT NULL DEFAULT 0 CHECK (wrapping_done IN (0,1)),
  personal_message TEXT,
  notes TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  surprise INTEGER NOT NULL DEFAULT 0 CHECK (surprise IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX gift_ideas_couple ON gift_ideas(couple_id, owner_id, visibility);

-- Preserve existing family gift ideas by copying them into the expanded organizer.
INSERT OR IGNORE INTO gift_ideas (id,couple_id,owner_id,recipient_kind,recipient_label,recipient_contact_id,celebration_id,occasion,title,description,estimated_budget_minor,currency,purchase_status,notes,visibility,created_by,created_at,updated_at)
SELECT g.id,g.couple_id,COALESCE(g.created_by,c.created_by),'family',COALESCE(fc.name,'Family'),g.contact_id,g.occasion_id,'custom',g.title,g.description,g.estimated_cost_minor,g.currency,
  CASE g.status WHEN 'bought' THEN 'purchased' WHEN 'wrapped' THEN 'wrapped' WHEN 'given' THEN 'given' ELSE 'idea' END,
  g.notes,g.visibility,g.created_by,g.created_at,g.updated_at
FROM family_gift_ideas g LEFT JOIN couples c ON c.id=g.couple_id LEFT JOIN family_contacts fc ON fc.id=g.contact_id;

CREATE TABLE celebration_templates (
  key TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_art_key TEXT,
  payload TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(payload)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','in_review','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE gift_plans (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  gift_idea_id TEXT REFERENCES gift_ideas(id) ON DELETE CASCADE,
  celebration_id TEXT REFERENCES celebrations(id) ON DELETE SET NULL,
  planned_date TEXT,
  budget_minor INTEGER CHECK (budget_minor IS NULL OR budget_minor >= 0),
  currency TEXT,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','prepared','purchased','wrapped','given','cancelled')),
  wrapping_notes TEXT,
  delivery_notes TEXT,
  reminder_at INTEGER,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  surprise INTEGER NOT NULL DEFAULT 0 CHECK (surprise IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

-- =================================================================================================================
-- 7. Emergency information organizer
-- =================================================================================================================
CREATE TABLE emergency_contacts (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT,
  contact_note TEXT,
  priority INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX emergency_contacts_couple ON emergency_contacts(couple_id, owner_id, visibility);

CREATE TABLE emergency_records (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'other' CHECK (kind IN ('service_provider','household_contact','insurance_reference','instruction','document_location','other')),
  title TEXT NOT NULL,
  provider_name TEXT,
  reference_note TEXT,
  contact_note TEXT,
  address_note TEXT,
  document_location TEXT,
  instructions TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  offline_available INTEGER NOT NULL DEFAULT 1 CHECK (offline_available IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX emergency_records_couple ON emergency_records(couple_id, owner_id, visibility);

-- =================================================================================================================
-- 8. Platform: relationships, templates, recommendations, digests, outbox, quick capture, planning room, sessions
-- =================================================================================================================
CREATE TABLE resource_relationships (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  relationship_type TEXT NOT NULL DEFAULT 'related',
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER,
  UNIQUE (couple_id, source_type, source_id, target_type, target_id, relationship_type)
);
CREATE INDEX resource_relationships_source ON resource_relationships(couple_id, source_type, source_id);
CREATE INDEX resource_relationships_target ON resource_relationships(couple_id, target_type, target_id);

CREATE TABLE planning_templates (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  duration_days INTEGER NOT NULL DEFAULT 30,
  cover_art_key TEXT,
  payload TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(payload)),
  modules TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(modules)),
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','in_review','published','archived')),
  religious_guidance_review_required INTEGER NOT NULL DEFAULT 0 CHECK (religious_guidance_review_required IN (0,1)),
  provenance TEXT NOT NULL,
  license TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX planning_templates_category ON planning_templates(category, status);

CREATE TABLE planning_template_versions (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL REFERENCES planning_templates(key) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  modules TEXT NOT NULL CHECK (json_valid(modules)),
  note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (template_key, version)
);

CREATE TABLE planning_template_applications (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  template_key TEXT NOT NULL,
  template_version INTEGER NOT NULL,
  dedupe_key TEXT NOT NULL,
  applied_options TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(applied_options)),
  created_records TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(created_records)),
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied','undone','failed')),
  applied_at INTEGER NOT NULL,
  undone_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (couple_id, dedupe_key)
);

CREATE TABLE recommendation_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  disabled_categories TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(disabled_categories)),
  less_categories TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(less_categories)),
  hidden_keys TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(hidden_keys)),
  more_keys TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(more_keys)),
  explicit_priorities TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(explicit_priorities)),
  seasonal_enabled INTEGER NOT NULL DEFAULT 1 CHECK (seasonal_enabled IN (0,1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE recommendation_dismissals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  recommendation_key TEXT NOT NULL,
  category TEXT,
  reason TEXT,
  dismissed_at INTEGER NOT NULL,
  UNIQUE (user_id, recommendation_key)
);

CREATE TABLE notification_digest_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  daily_enabled INTEGER NOT NULL DEFAULT 0 CHECK (daily_enabled IN (0,1)),
  daily_time TEXT NOT NULL DEFAULT '08:00',
  weekly_enabled INTEGER NOT NULL DEFAULT 0 CHECK (weekly_enabled IN (0,1)),
  weekly_day INTEGER NOT NULL DEFAULT 0 CHECK (weekly_day BETWEEN 0 AND 6),
  weekly_time TEXT NOT NULL DEFAULT '10:00',
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  categories TEXT NOT NULL DEFAULT '["calendar","task","household","meal","shopping","family","review"]' CHECK (json_valid(categories)),
  include_planning INTEGER NOT NULL DEFAULT 1 CHECK (include_planning IN (0,1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE notification_digest_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('daily','weekly')),
  local_date TEXT NOT NULL,
  summary TEXT NOT NULL CHECK (json_valid(summary)),
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','skipped_quiet','failed')),
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, kind, local_date)
);

CREATE TABLE domain_event_outbox (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_version INTEGER NOT NULL DEFAULT 1,
  occurred_at INTEGER NOT NULL,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  scope TEXT NOT NULL DEFAULT 'shared' CHECK (scope IN ('personal','shared')),
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(payload)),
  depth INTEGER NOT NULL DEFAULT 0 CHECK (depth >= 0),
  causation_id TEXT,
  correlation_id TEXT,
  causation_chain TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(causation_chain)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','processed','failed','dead_letter','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at INTEGER NOT NULL,
  locked_at INTEGER,
  processed_at INTEGER,
  last_error TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX domain_event_outbox_status ON domain_event_outbox(status, available_at);
CREATE INDEX domain_event_outbox_couple ON domain_event_outbox(couple_id, occurred_at);
CREATE INDEX domain_event_outbox_type ON domain_event_outbox(event_type);

CREATE TABLE quick_capture_entries (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_text TEXT NOT NULL,
  parsed_kind TEXT NOT NULL,
  parsed_result TEXT NOT NULL CHECK (json_valid(parsed_result)),
  status TEXT NOT NULL DEFAULT 'parsed' CHECK (status IN ('parsed','executed','cancelled')),
  executed_entity_type TEXT,
  executed_entity_id TEXT,
  executed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX quick_capture_couple ON quick_capture_entries(couple_id, user_id, created_at);

CREATE TABLE quick_notes (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX quick_notes_couple ON quick_notes(couple_id, owner_id, deleted_at);

CREATE TABLE life_search_history (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  types TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(types)),
  created_at INTEGER NOT NULL
);
CREATE INDEX life_search_history_user ON life_search_history(user_id, created_at DESC);

CREATE TABLE review_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  section_order TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(section_order)),
  included_sections TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(included_sections)),
  include_reflection INTEGER NOT NULL DEFAULT 1 CHECK (include_reflection IN (0,1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE planning_room_preferences (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lighting TEXT NOT NULL DEFAULT 'warm' CHECK (lighting IN ('warm','soft','bright','evening')),
  theme TEXT NOT NULL DEFAULT 'ivory' CHECK (theme IN ('ivory','teal','blush','navy')),
  object_layout TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(object_layout)),
  daily_effects TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(daily_effects)),
  enabled_effects TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(enabled_effects)),
  updated_at INTEGER NOT NULL,
  UNIQUE (couple_id, user_id)
);

CREATE TABLE planning_session_states (
  session_id TEXT PRIMARY KEY REFERENCES together_sessions(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  session_type TEXT NOT NULL DEFAULT 'plan_our_week' CHECK (session_type IN ('plan_our_week','plan_our_meals','review_shared_budget','plan_a_trip','discuss_shared_decision','organize_a_celebration','review_a_project','build_dream_board','prepare_for_ramadan')),
  guide_steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(guide_steps)),
  current_step INTEGER NOT NULL DEFAULT 0,
  skipped_steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(skipped_steps)),
  shared_state TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(shared_state)),
  summary TEXT,
  paused_at INTEGER,
  completed_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- =================================================================================================================
-- 9. Extend existing activity inbox to be a unified actionable Smart Inbox (preserves all rows)
-- =================================================================================================================
CREATE TABLE life_activity_items_v2 (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  route TEXT,
  source_type TEXT,
  source_id TEXT,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread','open','read','accepted','declined','archived','snoozed','completed','dismissed')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  group_key TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  read_at INTEGER,
  archived_at INTEGER,
  responded_at INTEGER,
  snoozed_until INTEGER,
  completed_at INTEGER,
  dismissed_at INTEGER,
  created_at INTEGER NOT NULL
);
INSERT INTO life_activity_items_v2 (id,couple_id,recipient_id,actor_id,kind,title,route,source_type,source_id,status,metadata,read_at,archived_at,responded_at,created_at)
SELECT id,couple_id,recipient_id,actor_id,kind,title,route,source_type,source_id,status,metadata,read_at,archived_at,responded_at,created_at FROM life_activity_items;
DROP TABLE life_activity_items;
ALTER TABLE life_activity_items_v2 RENAME TO life_activity_items;
CREATE INDEX life_activity_recipient ON life_activity_items(recipient_id, status, created_at);
CREATE INDEX life_activity_couple_status ON life_activity_items(couple_id, status, priority);

-- Preserve existing Phase 8 artwork metadata and templates (no changes); Phase 8.1 seed adds more.
