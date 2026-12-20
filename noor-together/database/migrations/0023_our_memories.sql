-- Phase 7 — Our Memories.
-- Additive migration: existing tables and rows are preserved. Reuses memories, memory_albums, media_assets and
-- future_letters; extends them with additive columns. All private media stays in R2; D1 stores metadata only.

-- ------------------------------------------------------------------------------------------------------------
-- Relationship milestones & timeline
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS relationship_milestones (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'custom' CHECK (category IN (
    'first_meeting','engagement','nikah','wedding','first_home','first_trip','first_ramadan','first_eid',
    'graduation','career','hajj','umrah','family','anniversary','custom'
  )),
  custom_category TEXT,
  happened_on TEXT NOT NULL,
  location_label TEXT,
  location_city TEXT,
  location_country TEXT,
  location_precision TEXT NOT NULL DEFAULT 'none' CHECK (location_precision IN ('none','approximate','city','country')),
  location_lat REAL,
  location_lng REAL,
  cover_media_id TEXT,
  illustration_key TEXT,
  is_first INTEGER NOT NULL DEFAULT 0 CHECK (is_first IN (0,1)),
  is_visible INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0,1)),
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  related_scrapbook_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS relationship_milestones_couple ON relationship_milestones(couple_id, happened_on);
CREATE INDEX IF NOT EXISTS relationship_milestones_first ON relationship_milestones(couple_id, is_first, is_visible);

CREATE TABLE IF NOT EXISTS relationship_milestone_media (
  milestone_id TEXT NOT NULL REFERENCES relationship_milestones(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'image' CHECK (kind IN ('image','video','audio')),
  caption TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (milestone_id, media_id)
);
CREATE INDEX IF NOT EXISTS relationship_milestone_media_media ON relationship_milestone_media(media_id);

CREATE TABLE IF NOT EXISTS timeline_entries (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  milestone_id TEXT REFERENCES relationship_milestones(id) ON DELETE CASCADE,
  memory_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('milestone','memory','custom')),
  title TEXT NOT NULL,
  description TEXT,
  happened_on TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS timeline_entries_couple ON timeline_entries(couple_id, happened_on);

-- ------------------------------------------------------------------------------------------------------------
-- Extend existing media_assets
-- ------------------------------------------------------------------------------------------------------------
ALTER TABLE media_assets ADD COLUMN kind TEXT NOT NULL DEFAULT 'image' CHECK (kind IN ('image','video','audio','export'));
ALTER TABLE media_assets ADD COLUMN status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('pending','uploading','processing','available','failed','archived','pending_deletion','deleted'));
ALTER TABLE media_assets ADD COLUMN visibility TEXT NOT NULL DEFAULT 'couple' CHECK (visibility IN ('private','couple'));
ALTER TABLE media_assets ADD COLUMN width INTEGER;
ALTER TABLE media_assets ADD COLUMN height INTEGER;
ALTER TABLE media_assets ADD COLUMN duration_ms INTEGER;
ALTER TABLE media_assets ADD COLUMN taken_at INTEGER;
ALTER TABLE media_assets ADD COLUMN original_name TEXT;
ALTER TABLE media_assets ADD COLUMN checksum TEXT;
ALTER TABLE media_assets ADD COLUMN metadata_removed INTEGER NOT NULL DEFAULT 0 CHECK (metadata_removed IN (0,1));
ALTER TABLE media_assets ADD COLUMN upload_session_id TEXT;
ALTER TABLE media_assets ADD COLUMN deleted_at INTEGER;
ALTER TABLE media_assets ADD COLUMN purged_at INTEGER;
CREATE INDEX IF NOT EXISTS media_assets_couple_status ON media_assets(couple_id, status);
CREATE INDEX IF NOT EXISTS media_assets_owner_status ON media_assets(owner_id, status);
CREATE INDEX IF NOT EXISTS media_assets_kind ON media_assets(kind);

CREATE TABLE IF NOT EXISTS media_variants (
  id TEXT PRIMARY KEY,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('original','thumbnail','gallery','fullscreen','preview','export')),
  r2_key TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  width INTEGER,
  height INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (media_id, kind)
);
CREATE INDEX IF NOT EXISTS media_variants_media ON media_variants(media_id);

CREATE TABLE IF NOT EXISTS media_upload_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'couple',
  mime TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image','video','audio','export')),
  declared_bytes INTEGER NOT NULL CHECK (declared_bytes > 0),
  max_bytes INTEGER NOT NULL CHECK (max_bytes > 0),
  reserved_bytes INTEGER NOT NULL CHECK (reserved_bytes >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','uploading','processing','completed','failed','expired','aborted')),
  r2_key_temp TEXT,
  r2_key_final TEXT,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  checksum TEXT,
  idempotency_key TEXT,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER,
  error_code TEXT
);
CREATE INDEX IF NOT EXISTS media_upload_sessions_owner ON media_upload_sessions(owner_id, status);
CREATE INDEX IF NOT EXISTS media_upload_sessions_couple ON media_upload_sessions(couple_id, status);
CREATE INDEX IF NOT EXISTS media_upload_sessions_expiry ON media_upload_sessions(status, expires_at);

CREATE TABLE IF NOT EXISTS media_references (
  id TEXT PRIMARY KEY,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  ref_type TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (media_id, ref_type, ref_id)
);
CREATE INDEX IF NOT EXISTS media_references_media ON media_references(media_id);
CREATE INDEX IF NOT EXISTS media_references_ref ON media_references(ref_type, ref_id);

CREATE TABLE IF NOT EXISTS media_processing_jobs (
  id TEXT PRIMARY KEY,
  media_id TEXT REFERENCES media_assets(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  error TEXT,
  result TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS media_processing_jobs_status ON media_processing_jobs(status, created_at);

CREATE TABLE IF NOT EXISTS media_deletion_jobs (
  id TEXT PRIMARY KEY,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  requested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled')),
  delete_after INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  processed_at INTEGER
);
CREATE INDEX IF NOT EXISTS media_deletion_jobs_due ON media_deletion_jobs(status, delete_after);

CREATE TABLE IF NOT EXISTS media_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, media_id)
);

CREATE TABLE IF NOT EXISTS storage_accounts (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  used_bytes INTEGER NOT NULL DEFAULT 0 CHECK (used_bytes >= 0),
  reserved_bytes INTEGER NOT NULL DEFAULT 0 CHECK (reserved_bytes >= 0),
  limit_bytes INTEGER NOT NULL DEFAULT 1073741824 CHECK (limit_bytes > 0),
  plan_key TEXT NOT NULL DEFAULT 'free',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS storage_transactions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  media_id TEXT,
  kind TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS storage_transactions_couple ON storage_transactions(couple_id, created_at);

-- ------------------------------------------------------------------------------------------------------------
-- Extend existing memories + memory albums; memory tags, media links, visibility, preferences
-- ------------------------------------------------------------------------------------------------------------
ALTER TABLE memories ADD COLUMN description TEXT;
ALTER TABLE memories ADD COLUMN personal_notes TEXT;
ALTER TABLE memories ADD COLUMN happened_at INTEGER;
ALTER TABLE memories ADD COLUMN timezone TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE memories ADD COLUMN category TEXT NOT NULL DEFAULT 'everyday';
ALTER TABLE memories ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared'));
ALTER TABLE memories ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','archived'));
ALTER TABLE memories ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0,1));
ALTER TABLE memories ADD COLUMN is_first INTEGER NOT NULL DEFAULT 0 CHECK (is_first IN (0,1));
ALTER TABLE memories ADD COLUMN cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL;
ALTER TABLE memories ADD COLUMN milestone_id TEXT REFERENCES relationship_milestones(id) ON DELETE SET NULL;
ALTER TABLE memories ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE memories ADD COLUMN deleted_at INTEGER;
ALTER TABLE memories ADD COLUMN search_text TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS memories_couple_date ON memories(couple_id, happened_on);
CREATE INDEX IF NOT EXISTS memories_couple_status ON memories(couple_id, status, visibility);
CREATE INDEX IF NOT EXISTS memories_author ON memories(author_id, status);
CREATE INDEX IF NOT EXISTS memories_category ON memories(couple_id, category);
CREATE INDEX IF NOT EXISTS memories_milestone ON memories(milestone_id);

CREATE TABLE IF NOT EXISTS memory_categories (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'sparkles-outline',
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE IF NOT EXISTS memory_tags (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_normalized TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (couple_id, name_normalized)
);
CREATE INDEX IF NOT EXISTS memory_tags_couple ON memory_tags(couple_id);

CREATE TABLE IF NOT EXISTS memory_tag_links (
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES memory_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (memory_id, tag_id)
);
CREATE INDEX IF NOT EXISTS memory_tag_links_tag ON memory_tag_links(tag_id);

CREATE TABLE IF NOT EXISTS memory_visibility (
  memory_id TEXT PRIMARY KEY REFERENCES memories(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  visibility TEXT NOT NULL CHECK (visibility IN ('private','shared')),
  can_export INTEGER NOT NULL DEFAULT 1 CHECK (can_export IN (0,1)),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS memory_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, memory_id)
);

CREATE TABLE IF NOT EXISTS memory_milestones (
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES relationship_milestones(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (memory_id, milestone_id)
);
CREATE INDEX IF NOT EXISTS memory_milestones_milestone ON memory_milestones(milestone_id);

CREATE TABLE IF NOT EXISTS memory_media (
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'gallery' CHECK (role IN ('gallery','voice','video','cover')),
  caption TEXT,
  alt_text TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (memory_id, media_id)
);
CREATE INDEX IF NOT EXISTS memory_media_media ON memory_media(media_id);

CREATE TABLE IF NOT EXISTS memory_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  couple_id TEXT REFERENCES couples(id) ON DELETE SET NULL,
  resurfacing_enabled INTEGER NOT NULL DEFAULT 1 CHECK (resurfacing_enabled IN (0,1)),
  on_this_day_enabled INTEGER NOT NULL DEFAULT 1 CHECK (on_this_day_enabled IN (0,1)),
  anniversaries_enabled INTEGER NOT NULL DEFAULT 1 CHECK (anniversaries_enabled IN (0,1)),
  capsule_reminders_enabled INTEGER NOT NULL DEFAULT 1 CHECK (capsule_reminders_enabled IN (0,1)),
  export_notifications_enabled INTEGER NOT NULL DEFAULT 1 CHECK (export_notifications_enabled IN (0,1)),
  include_private_in_own_recap INTEGER NOT NULL DEFAULT 1 CHECK (include_private_in_own_recap IN (0,1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS memory_hidden_surfaces (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  hidden_until INTEGER,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, memory_id)
);

CREATE TABLE IF NOT EXISTS memory_excluded_albums (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  album_id TEXT NOT NULL REFERENCES memory_albums(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, album_id)
);

CREATE TABLE IF NOT EXISTS memory_sharing_events (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_sharing_events_couple ON memory_sharing_events(couple_id, created_at);

CREATE TABLE IF NOT EXISTS memory_locations (
  memory_id TEXT PRIMARY KEY REFERENCES memories(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  label TEXT,
  city TEXT,
  country TEXT,
  precision TEXT NOT NULL DEFAULT 'none' CHECK (precision IN ('none','approximate','city','country')),
  approx_lat REAL,
  approx_lng REAL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_locations_couple ON memory_locations(couple_id, city, country);

CREATE TABLE IF NOT EXISTS travel_collections (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  destination TEXT NOT NULL,
  country TEXT,
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  start_date TEXT,
  end_date TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS travel_collections_couple ON travel_collections(couple_id, status);

CREATE TABLE IF NOT EXISTS travel_collection_memories (
  travel_id TEXT NOT NULL REFERENCES travel_collections(id) ON DELETE CASCADE,
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  day_date TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (travel_id, memory_id)
);
CREATE INDEX IF NOT EXISTS travel_collection_memories_memory ON travel_collection_memories(memory_id);

-- ------------------------------------------------------------------------------------------------------------
-- Albums: extend memory_albums + album members, media, cover settings, templates
-- ------------------------------------------------------------------------------------------------------------
ALTER TABLE memory_albums ADD COLUMN description TEXT;
ALTER TABLE memory_albums ADD COLUMN template_key TEXT;
ALTER TABLE memory_albums ADD COLUMN category TEXT;
ALTER TABLE memory_albums ADD COLUMN cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL;
ALTER TABLE memory_albums ADD COLUMN owner_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE memory_albums ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived'));
ALTER TABLE memory_albums ADD COLUMN visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared'));
ALTER TABLE memory_albums ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE memory_albums ADD COLUMN deleted_at INTEGER;
CREATE INDEX IF NOT EXISTS memory_albums_status ON memory_albums(couple_id, status);

CREATE TABLE IF NOT EXISTS album_members (
  album_id TEXT NOT NULL REFERENCES memory_albums(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'contributor' CHECK (role IN ('owner','contributor')),
  added_at INTEGER NOT NULL,
  removed_at INTEGER,
  PRIMARY KEY (album_id, user_id)
);

CREATE TABLE IF NOT EXISTS album_media (
  id TEXT PRIMARY KEY,
  album_id TEXT NOT NULL REFERENCES memory_albums(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  added_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  caption TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0,1)),
  created_at INTEGER NOT NULL,
  UNIQUE (album_id, media_id)
);
CREATE INDEX IF NOT EXISTS album_media_album ON album_media(album_id, position);
CREATE INDEX IF NOT EXISTS album_media_media ON album_media(media_id);

CREATE TABLE IF NOT EXISTS album_cover_settings (
  album_id TEXT PRIMARY KEY REFERENCES memory_albums(id) ON DELETE CASCADE,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  crop_x REAL NOT NULL DEFAULT 0,
  crop_y REAL NOT NULL DEFAULT 0,
  crop_scale REAL NOT NULL DEFAULT 1,
  frame_style TEXT NOT NULL DEFAULT 'none',
  background_key TEXT NOT NULL DEFAULT 'paper-default',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS album_templates (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'everyday',
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

-- ------------------------------------------------------------------------------------------------------------
-- Scrapbooks
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scrapbooks (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  cover_settings TEXT NOT NULL DEFAULT '{}',
  palette_key TEXT NOT NULL DEFAULT 'wedding_elegance',
  template_key TEXT,
  style_key TEXT NOT NULL DEFAULT 'linen',
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private','shared')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  page_count INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  last_edited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS scrapbooks_couple ON scrapbooks(couple_id, status);

CREATE TABLE IF NOT EXISTS scrapbook_pages (
  id TEXT PRIMARY KEY,
  scrapbook_id TEXT NOT NULL REFERENCES scrapbooks(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  page_index INTEGER NOT NULL,
  template_key TEXT,
  background_key TEXT NOT NULL DEFAULT 'paper-default',
  document TEXT NOT NULL DEFAULT '{"schemaVersion":1,"backgroundKey":"paper-default","elements":[]}',
  version INTEGER NOT NULL DEFAULT 1,
  preview_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  UNIQUE (scrapbook_id, page_index)
);
CREATE INDEX IF NOT EXISTS scrapbook_pages_book ON scrapbook_pages(scrapbook_id, page_index);

CREATE TABLE IF NOT EXISTS scrapbook_page_versions (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES scrapbook_pages(id) ON DELETE CASCADE,
  scrapbook_id TEXT NOT NULL REFERENCES scrapbooks(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  document TEXT NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  note TEXT,
  UNIQUE (page_id, version)
);
CREATE INDEX IF NOT EXISTS scrapbook_page_versions_page ON scrapbook_page_versions(page_id, version);

CREATE TABLE IF NOT EXISTS scrapbook_templates (
  key TEXT PRIMARY KEY,
  collection TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'page',
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  page_size TEXT NOT NULL DEFAULT 'portrait' CHECK (page_size IN ('portrait','square','landscape')),
  layout TEXT NOT NULL,
  palette TEXT NOT NULL DEFAULT '[]',
  decorations TEXT NOT NULL DEFAULT '[]',
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  provenance TEXT NOT NULL DEFAULT 'Original NOOR Together procedural artwork',
  license TEXT NOT NULL DEFAULT 'NOOR Together original work',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS scrapbook_templates_status ON scrapbook_templates(status, collection, position);

CREATE TABLE IF NOT EXISTS scrapbook_template_assets (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL REFERENCES scrapbook_templates(key) ON DELETE CASCADE,
  asset_key TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'sticker',
  role TEXT NOT NULL DEFAULT 'decoration',
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (template_key, asset_key, role)
);

CREATE TABLE IF NOT EXISTS scrapbook_covers (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  style TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  palette TEXT NOT NULL DEFAULT '[]',
  pattern_key TEXT NOT NULL DEFAULT 'linen',
  texture_key TEXT NOT NULL DEFAULT 'texture-paper',
  illustration_key TEXT NOT NULL DEFAULT 'linen',
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  provenance TEXT NOT NULL DEFAULT 'Original NOOR Together procedural artwork',
  license TEXT NOT NULL DEFAULT 'NOOR Together original work',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS scrapbook_covers_status ON scrapbook_covers(status, style, position);

CREATE TABLE IF NOT EXISTS scrapbook_edit_sessions (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES scrapbook_pages(id) ON DELETE CASCADE,
  scrapbook_id TEXT NOT NULL REFERENCES scrapbooks(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  base_version INTEGER NOT NULL,
  acquired_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  released_at INTEGER,
  last_heartbeat_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS scrapbook_edit_sessions_active ON scrapbook_edit_sessions(page_id) WHERE released_at IS NULL;
CREATE INDEX IF NOT EXISTS scrapbook_edit_sessions_expiry ON scrapbook_edit_sessions(expires_at);

CREATE TABLE IF NOT EXISTS scrapbook_comments (
  id TEXT PRIMARY KEY,
  scrapbook_id TEXT NOT NULL REFERENCES scrapbooks(id) ON DELETE CASCADE,
  page_id TEXT REFERENCES scrapbook_pages(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS scrapbook_comments_book ON scrapbook_comments(scrapbook_id, created_at);

CREATE TABLE IF NOT EXISTS scrapbook_bookmarks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scrapbook_id TEXT NOT NULL REFERENCES scrapbooks(id) ON DELETE CASCADE,
  page_id TEXT NOT NULL REFERENCES scrapbook_pages(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, page_id)
);

CREATE TABLE IF NOT EXISTS scrapbook_memory_links (
  scrapbook_id TEXT NOT NULL REFERENCES scrapbooks(id) ON DELETE CASCADE,
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (scrapbook_id, memory_id)
);
CREATE INDEX IF NOT EXISTS scrapbook_memory_links_memory ON scrapbook_memory_links(memory_id);

-- ------------------------------------------------------------------------------------------------------------
-- Original decor asset library + admin studio version history
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS memories_asset_library (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  collection TEXT NOT NULL DEFAULT 'general',
  description TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  premium INTEGER NOT NULL DEFAULT 0 CHECK (premium IN (0,1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  provenance TEXT NOT NULL DEFAULT 'Original NOOR Together procedural artwork',
  license TEXT NOT NULL DEFAULT 'NOOR Together original work',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (kind, key)
);
CREATE INDEX IF NOT EXISTS memories_asset_library_kind ON memories_asset_library(kind, status, position);

CREATE TABLE IF NOT EXISTS memories_admin_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '{}',
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS memory_admin_versions (
  id TEXT PRIMARY KEY,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  snapshot TEXT NOT NULL,
  note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_admin_versions_resource ON memory_admin_versions(resource_type, resource_id, version);

-- ------------------------------------------------------------------------------------------------------------
-- Time capsules, anniversaries, films, exports, recaps, keepsakes, virtual home displays, wedding books
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS time_capsules (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  capsule_style_key TEXT NOT NULL DEFAULT 'minimal-ivory',
  open_on TEXT NOT NULL,
  open_at INTEGER NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sealed','opened','cancelled')),
  sealed_at INTEGER,
  opened_at INTEGER,
  opened_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  cancelled_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS time_capsules_couple ON time_capsules(couple_id, status);
CREATE INDEX IF NOT EXISTS time_capsules_due ON time_capsules(status, open_at);

CREATE TABLE IF NOT EXISTS time_capsule_items (
  id TEXT PRIMARY KEY,
  capsule_id TEXT NOT NULL REFERENCES time_capsules(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('letter','photo','video','voice','aspiration','goal','reflection','scrapbook_page','memory')),
  title TEXT,
  body TEXT,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  scrapbook_page_id TEXT REFERENCES scrapbook_pages(id) ON DELETE SET NULL,
  future_letter_id TEXT REFERENCES future_letters(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS time_capsule_items_capsule ON time_capsule_items(capsule_id, position);

CREATE TABLE IF NOT EXISTS time_capsule_delivery_jobs (
  id TEXT PRIMARY KEY,
  capsule_id TEXT NOT NULL UNIQUE REFERENCES time_capsules(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  due_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','delivered','failed','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  processed_at INTEGER
);
CREATE INDEX IF NOT EXISTS time_capsule_delivery_jobs_due ON time_capsule_delivery_jobs(status, due_at);

CREATE TABLE IF NOT EXISTS anniversary_settings (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  reminders_enabled INTEGER NOT NULL DEFAULT 1 CHECK (reminders_enabled IN (0,1)),
  celebration_types TEXT NOT NULL DEFAULT '["wedding","nikah"]',
  theme_key TEXT NOT NULL DEFAULT 'anniversary_luxury',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS anniversary_dates (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'custom' CHECK (kind IN ('wedding','nikah','custom')),
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  month INTEGER NOT NULL,
  day INTEGER NOT NULL,
  year INTEGER,
  calendar TEXT NOT NULL DEFAULT 'gregorian' CHECK (calendar IN ('gregorian','hijri')),
  yearly INTEGER NOT NULL DEFAULT 1 CHECK (yearly IN (0,1)),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (couple_id, kind, title)
);

CREATE TABLE IF NOT EXISTS anniversary_presentations (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  anniversary_id TEXT REFERENCES anniversary_dates(id) ON DELETE SET NULL,
  event_date TEXT,
  theme_key TEXT NOT NULL DEFAULT 'anniversary_luxury',
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  items TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','presented')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS anniversary_presentations_couple ON anniversary_presentations(couple_id, updated_at);

CREATE TABLE IF NOT EXISTS memory_films (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  template_key TEXT NOT NULL,
  theme_key TEXT NOT NULL DEFAULT 'modern_minimalist',
  aspect_ratio TEXT NOT NULL DEFAULT '16:9' CHECK (aspect_ratio IN ('16:9','9:16','1:1','4:5')),
  transition_style TEXT NOT NULL DEFAULT 'fade',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  audio_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','exporting','exported','failed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_films_couple ON memory_films(couple_id, updated_at);

CREATE TABLE IF NOT EXISTS memory_film_items (
  id TEXT PRIMARY KEY,
  film_id TEXT NOT NULL REFERENCES memory_films(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL CHECK (kind IN ('photo','video','title','text','date','voice')),
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  title TEXT,
  body TEXT,
  caption TEXT,
  date TEXT,
  duration_ms INTEGER,
  pan_zoom TEXT,
  transition TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_film_items_film ON memory_film_items(film_id, position);

CREATE TABLE IF NOT EXISTS memory_export_jobs (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  requested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('keepsake','scrapbook_book','scrapbook_page','wedding_book','album_export','film_export','timeline_poster','travel_book')),
  ref_id TEXT,
  format TEXT NOT NULL DEFAULT 'pdf' CHECK (format IN ('png','jpeg','pdf','json','mp4')),
  options TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','completed','failed','cancelled')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  result_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  result_payload TEXT,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS memory_export_jobs_couple ON memory_export_jobs(couple_id, created_at);
CREATE INDEX IF NOT EXISTS memory_export_jobs_status ON memory_export_jobs(status, created_at);

CREATE TABLE IF NOT EXISTS annual_recaps (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  note TEXT,
  message TEXT,
  hopes TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  items TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  published_at INTEGER,
  UNIQUE (couple_id, year)
);

CREATE TABLE IF NOT EXISTS memory_keepsakes (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  template_key TEXT,
  config TEXT NOT NULL DEFAULT '{}',
  export_job_id TEXT REFERENCES memory_export_jobs(id) ON DELETE SET NULL,
  result_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_keepsakes_couple ON memory_keepsakes(couple_id, created_at);

CREATE TABLE IF NOT EXISTS memory_wall_frames (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  frame_key TEXT NOT NULL DEFAULT 'frame-champagne',
  style_key TEXT NOT NULL DEFAULT 'champagne',
  placement TEXT NOT NULL DEFAULT 'wall' CHECK (placement IN ('wall','desk','shelf','chest','postcard_board','digital_frame')),
  room_key TEXT NOT NULL DEFAULT 'living',
  x REAL NOT NULL DEFAULT 0.5,
  y REAL NOT NULL DEFAULT 0.5,
  scale REAL NOT NULL DEFAULT 1,
  rotation REAL NOT NULL DEFAULT 0,
  memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  slideshow_enabled INTEGER NOT NULL DEFAULT 0 CHECK (slideshow_enabled IN (0,1)),
  slideshow_interval_seconds INTEGER NOT NULL DEFAULT 8,
  crop_x REAL NOT NULL DEFAULT 0,
  crop_y REAL NOT NULL DEFAULT 0,
  crop_scale REAL NOT NULL DEFAULT 1,
  caption TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_wall_frames_couple ON memory_wall_frames(couple_id, room_key);

CREATE TABLE IF NOT EXISTS memory_garden_plants (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  plant_key TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT,
  planted_on TEXT NOT NULL,
  memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  marker_key TEXT,
  flower_key TEXT NOT NULL DEFAULT 'rose',
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_garden_plants_couple ON memory_garden_plants(couple_id, position);

CREATE TABLE IF NOT EXISTS wedding_books (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Our Wedding Book',
  subtitle TEXT,
  cover_style_key TEXT NOT NULL DEFAULT 'wedding-champagne-vows',
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  date TEXT,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS wedding_book_sections (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES wedding_books(couple_id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  memory_ids TEXT NOT NULL DEFAULT '[]',
  media_ids TEXT NOT NULL DEFAULT '[]',
  milestone_ids TEXT NOT NULL DEFAULT '[]',
  position INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  UNIQUE (couple_id, key)
);

-- ------------------------------------------------------------------------------------------------------------
-- Search index (D1 FTS5)
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS memory_search_documents (
  memory_id TEXT PRIMARY KEY REFERENCES memories(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  visibility TEXT NOT NULL,
  status TEXT NOT NULL,
  body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_search_documents_couple ON memory_search_documents(couple_id, status, visibility);

CREATE VIRTUAL TABLE IF NOT EXISTS memory_search_fts USING fts5(
  memory_id UNINDEXED,
  couple_id UNINDEXED,
  body,
  tokenize = 'unicode61'
);

CREATE TRIGGER IF NOT EXISTS memories_fts_delete AFTER DELETE ON memories BEGIN
  DELETE FROM memory_search_fts WHERE memory_id = old.id;
  DELETE FROM memory_search_documents WHERE memory_id = old.id;
END;
