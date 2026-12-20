CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0,1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE auth_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google','apple')),
  subject TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (provider, subject),
  UNIQUE (user_id, provider)
);
CREATE TABLE user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_media_id TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  birthday TEXT,
  onboarded_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  appearance TEXT NOT NULL DEFAULT 'system' CHECK (appearance IN ('system','light','dark')),
  season TEXT NOT NULL DEFAULT 'default' CHECK (season IN ('default','ramadan','eid')),
  reduce_motion INTEGER NOT NULL DEFAULT 0 CHECK (reduce_motion IN (0,1)),
  haptics INTEGER NOT NULL DEFAULT 1 CHECK (haptics IN (0,1)),
  quiet_start INTEGER CHECK (quiet_start BETWEEN 0 AND 1439),
  quiet_end INTEGER CHECK (quiet_end BETWEEN 0 AND 1439),
  show_previews INTEGER NOT NULL DEFAULT 0 CHECK (show_previews IN (0,1)),
  share_mood INTEGER NOT NULL DEFAULT 1 CHECK (share_mood IN (0,1)),
  muted_categories TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id TEXT NOT NULL,
  access_hash TEXT NOT NULL UNIQUE,
  refresh_hash TEXT NOT NULL UNIQUE,
  access_expires_at INTEGER NOT NULL,
  refresh_expires_at INTEGER NOT NULL,
  rotated_at INTEGER,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX user_sessions_family_id ON user_sessions(family_id);
CREATE INDEX user_sessions_refresh_expires_at ON user_sessions(refresh_expires_at);
CREATE TABLE one_time_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE (user_id, purpose)
);
-- Written only when ENVIRONMENT is local or test, in place of sending email.
CREATE TABLE dev_outbox (
  id TEXT PRIMARY KEY,
  recipient TEXT NOT NULL,
  purpose TEXT NOT NULL,
  code TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE oauth_attempts (
  state TEXT PRIMARY KEY,
  app_challenge TEXT NOT NULL,
  provider_verifier TEXT,
  subject TEXT,
  email TEXT,
  expires_at INTEGER NOT NULL
);
CREATE INDEX oauth_attempts_expires_at ON oauth_attempts(expires_at);
CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('ios','android')),
  label TEXT,
  last_seen_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX devices_user_id ON devices(user_id);
CREATE TABLE user_consents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  granted INTEGER NOT NULL DEFAULT 0 CHECK (granted IN (0,1)),
  version TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX user_consents_user_id_kind ON user_consents(user_id, kind);
CREATE TABLE idempotency_keys (
  key TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  route TEXT NOT NULL,
  status INTEGER,
  response TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  PRIMARY KEY (user_id, route, key)
);
CREATE INDEX idempotency_keys_created_at ON idempotency_keys(created_at);
CREATE TABLE couples (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','dissolved')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  wedding_date TEXT,
  dissolved_at INTEGER,
  purge_after INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX couples_purge_after ON couples(purge_after);
CREATE TABLE couple_members (
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','left')),
  joined_at INTEGER NOT NULL,
  left_at INTEGER,
  PRIMARY KEY (couple_id, user_id)
);
-- One active couple per user, enforced by the database so concurrent requests cannot break it.
CREATE UNIQUE INDEX couple_members_one_active ON couple_members(user_id) WHERE status='active';
CREATE TRIGGER couple_members_max_two BEFORE INSERT ON couple_members
WHEN NEW.status='active' AND (SELECT COUNT(*) FROM couple_members WHERE couple_id=NEW.couple_id AND status='active') >= 2
BEGIN SELECT RAISE(ABORT, 'couple_full'); END;
CREATE TABLE couple_invitations (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  inviter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','requested','accepted','rejected','revoked','expired')),
  requester_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX couple_invitations_couple_id ON couple_invitations(couple_id);
CREATE INDEX couple_invitations_requester_id ON couple_invitations(requester_id);
CREATE UNIQUE INDEX couple_invitations_one_open ON couple_invitations(couple_id) WHERE status IN ('pending','requested');
CREATE TABLE couple_settings (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  settings TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE TABLE couple_milestones (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  happened_on TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX couple_milestones_couple_id ON couple_milestones(couple_id);
CREATE TABLE couple_activity_events (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
CREATE INDEX couple_activity_events_couple_id_created_at ON couple_activity_events(couple_id, created_at);
