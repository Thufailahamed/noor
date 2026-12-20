-- Phase 9: native widgets. Additive only. Widget tables hold configuration, privacy choices,
-- scoped widget credentials and action receipts. They never copy pet, note, drawing, task or
-- prayer data: snapshots are built on request from the authoritative feature tables.

CREATE TABLE widget_configurations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  size TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios','android')),
  theme_key TEXT NOT NULL,
  appearance TEXT NOT NULL DEFAULT 'system' CHECK (appearance IN ('system','light','dark')),
  accent TEXT,
  options TEXT NOT NULL DEFAULT '{}',
  schema_version INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX widget_configurations_user ON widget_configurations(user_id, deleted_at, updated_at);

-- One row per person. A spouse can never read or change the other spouse's widget privacy.
CREATE TABLE widget_privacy_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  prefs TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

-- Scoped credential for native widget extensions. It can only read widget snapshots and post
-- widget actions; it is bound to the issuing session family, so logout invalidates it.
CREATE TABLE widget_credentials (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  family_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('ios','android')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_used_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX widget_credentials_user ON widget_credentials(user_id, revoked_at);

-- Idempotent widget actions: the same key replays the first outcome instead of acting twice.
CREATE TABLE widget_action_receipts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  configuration_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('processing','succeeded','conflict','rejected','expired','failed')),
  message TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  completed_at INTEGER,
  PRIMARY KEY (user_id, idempotency_key)
);
CREATE INDEX widget_action_receipts_created ON widget_action_receipts(created_at);

-- Admin-controlled rollout flags per widget kind. Absent row = registry default.
CREATE TABLE widget_feature_flags (
  kind TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  platforms TEXT NOT NULL DEFAULT '["ios","android"]',
  min_app_version TEXT,
  min_schema_version INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at INTEGER NOT NULL
);
