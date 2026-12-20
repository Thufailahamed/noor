-- Phase 7.1 — Creative Studio, Cinematic Memory Films and Interactive Keepsakes.
-- Additive migration. Reuses existing couples/users/media_assets/memories tables and the Phase 7
-- memories_asset_library for decorative assets. Large structured documents and binaries stay out of D1
-- where appropriate: D1 stores bounded JSON metadata/snapshots; R2 stores private media and exports.

-- ------------------------------------------------------------------------------------------------------------
-- Creative project organisation
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS creative_project_folders (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#C4A16D',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS creative_project_folders_couple ON creative_project_folders(couple_id, owner_id, position);

-- ------------------------------------------------------------------------------------------------------------
-- Creative projects, documents, pages and versions
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS creative_projects (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  folder_id TEXT REFERENCES creative_project_folders(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('scrapbook','collage','card','invitation','poster','film','memory_book','wedding_book','travel_journal','printable','social','gift','timeline_poster')),
  category TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','completed','archived','deleted')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0,1)),
  template_key TEXT,
  template_version INTEGER,
  source_type TEXT CHECK (source_type IS NULL OR source_type IN ('blank','template','photos','memory','album','milestone','scrapbook','project')),
  source_id TEXT,
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  page_count INTEGER NOT NULL DEFAULT 1 CHECK (page_count >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  last_edited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  client_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER,
  archived_at INTEGER,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS creative_projects_couple ON creative_projects(couple_id, owner_id, status, updated_at);
CREATE INDEX IF NOT EXISTS creative_projects_template ON creative_projects(template_key, template_version);
CREATE INDEX IF NOT EXISTS creative_projects_folder ON creative_projects(folder_id, updated_at);
CREATE INDEX IF NOT EXISTS creative_projects_deleted ON creative_projects(couple_id, deleted_at);
CREATE UNIQUE INDEX IF NOT EXISTS creative_projects_client_id ON creative_projects(owner_id, client_id) WHERE client_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS creative_documents (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL UNIQUE REFERENCES creative_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  schema_version INTEGER NOT NULL DEFAULT 2 CHECK (schema_version >= 1),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  document TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS creative_documents_couple ON creative_documents(couple_id, updated_at);
CREATE INDEX IF NOT EXISTS creative_documents_fingerprint ON creative_documents(fingerprint);

CREATE TABLE IF NOT EXISTS creative_pages (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES creative_documents(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES creative_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  page_index INTEGER NOT NULL CHECK (page_index >= 0),
  name TEXT NOT NULL,
  page_size TEXT NOT NULL DEFAULT '{}',
  document TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  template_key TEXT,
  preview_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (document_id, page_index)
);
CREATE INDEX IF NOT EXISTS creative_pages_document ON creative_pages(document_id, page_index);
CREATE INDEX IF NOT EXISTS creative_pages_project ON creative_pages(project_id);

CREATE TABLE IF NOT EXISTS creative_document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES creative_documents(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES creative_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  page_id TEXT REFERENCES creative_pages(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('document','page')),
  version INTEGER NOT NULL CHECK (version >= 1),
  version_key TEXT NOT NULL,
  document TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  stats TEXT NOT NULL DEFAULT '{}',
  kind TEXT NOT NULL DEFAULT 'autosave' CHECK (kind IN ('autosave','manual','restore','duplicate','pre_restore')),
  note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (document_id, version_key)
);
CREATE INDEX IF NOT EXISTS creative_document_versions_project ON creative_document_versions(project_id, scope, created_at);
CREATE INDEX IF NOT EXISTS creative_document_versions_page ON creative_document_versions(page_id, version);

CREATE TABLE IF NOT EXISTS creative_project_members (
  project_id TEXT NOT NULL REFERENCES creative_projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('owner','editor','viewer')),
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS creative_project_members_user ON creative_project_members(user_id);

CREATE TABLE IF NOT EXISTS creative_project_comments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES creative_projects(id) ON DELETE CASCADE,
  page_id TEXT REFERENCES creative_pages(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS creative_project_comments_project ON creative_project_comments(project_id, created_at);

CREATE TABLE IF NOT EXISTS creative_edit_sessions (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES creative_pages(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES creative_documents(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES creative_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  base_version INTEGER NOT NULL CHECK (base_version >= 0),
  acquired_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  released_at INTEGER,
  last_heartbeat_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS creative_edit_sessions_active ON creative_edit_sessions(page_id) WHERE released_at IS NULL;
CREATE INDEX IF NOT EXISTS creative_edit_sessions_expiry ON creative_edit_sessions(expires_at);

-- ------------------------------------------------------------------------------------------------------------
-- Versioned templates, collections and decorative asset favourites
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS creative_templates (
  key TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('scrapbook_page','scrapbook_cover','collage','wedding','anniversary','love_card','ramadan','eid','travel','invitation','film','annual_recap','gift')),
  collection TEXT NOT NULL DEFAULT 'general',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  supported_dimensions TEXT NOT NULL DEFAULT '[]',
  supported_media_types TEXT NOT NULL DEFAULT '[]',
  editable_placeholders TEXT NOT NULL DEFAULT '[]',
  required_assets TEXT NOT NULL DEFAULT '[]',
  optional_assets TEXT NOT NULL DEFAULT '[]',
  typography TEXT NOT NULL DEFAULT '{}',
  color_palette TEXT NOT NULL DEFAULT '[]',
  layout_constraints TEXT NOT NULL DEFAULT '{}',
  animation TEXT NOT NULL DEFAULT '{}',
  preview TEXT NOT NULL DEFAULT '{}',
  licensing TEXT NOT NULL DEFAULT '{}',
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft','published','archived')),
  entitlement TEXT NOT NULL DEFAULT 'free' CHECK (entitlement IN ('free','plus_future')),
  engine TEXT NOT NULL DEFAULT '{}',
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS creative_templates_category ON creative_templates(publication_status, category, collection, position);
CREATE INDEX IF NOT EXISTS creative_templates_collection ON creative_templates(collection, publication_status);

CREATE TABLE IF NOT EXISTS creative_template_versions (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL REFERENCES creative_templates(key) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version >= 1),
  snapshot TEXT NOT NULL,
  note TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (template_key, version)
);
CREATE INDEX IF NOT EXISTS creative_template_versions_key ON creative_template_versions(template_key, version);

CREATE TABLE IF NOT EXISTS creative_template_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  template_key TEXT NOT NULL REFERENCES creative_templates(key) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, template_key)
);
CREATE INDEX IF NOT EXISTS creative_template_favorites_user ON creative_template_favorites(user_id, created_at);

CREATE TABLE IF NOT EXISTS creative_template_assets (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL REFERENCES creative_templates(key) ON DELETE CASCADE,
  asset_key TEXT NOT NULL,
  asset_id TEXT REFERENCES memories_asset_library(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'decorative',
  role TEXT NOT NULL DEFAULT 'optional' CHECK (role IN ('required','optional','decoration','accent')),
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (template_key, asset_key, role)
);
CREATE INDEX IF NOT EXISTS creative_template_assets_template ON creative_template_assets(template_key, position);

CREATE TABLE IF NOT EXISTS creative_asset_collections (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_asset_id TEXT REFERENCES memories_asset_library(id) ON DELETE SET NULL,
  seasonal INTEGER NOT NULL DEFAULT 0 CHECK (seasonal IN (0,1)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS creative_asset_collections_status ON creative_asset_collections(status, position);

CREATE TABLE IF NOT EXISTS creative_asset_collection_items (
  collection_id TEXT NOT NULL REFERENCES creative_asset_collections(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES memories_asset_library(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (collection_id, asset_id)
);
CREATE INDEX IF NOT EXISTS creative_asset_collection_items_asset ON creative_asset_collection_items(asset_id);

CREATE TABLE IF NOT EXISTS creative_asset_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES memories_asset_library(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, asset_id)
);
CREATE INDEX IF NOT EXISTS creative_asset_favorites_user ON creative_asset_favorites(user_id, created_at);

-- ------------------------------------------------------------------------------------------------------------
-- Export jobs and export artifacts
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS creative_export_jobs (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES creative_projects(id) ON DELETE SET NULL,
  requested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('collage','card','invitation','scrapbook_page','scrapbook_book','print_project','film','gift','manifest')),
  format TEXT NOT NULL CHECK (format IN ('png','jpeg','pdf','json','mp4')),
  resolution TEXT,
  options TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','completed','failed','cancelled')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  stage TEXT,
  result_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  result_payload TEXT,
  error TEXT,
  idempotency_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  started_at INTEGER,
  completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS creative_export_jobs_couple ON creative_export_jobs(couple_id, created_at);
CREATE INDEX IF NOT EXISTS creative_export_jobs_project ON creative_export_jobs(project_id, created_at);
CREATE INDEX IF NOT EXISTS creative_export_jobs_status ON creative_export_jobs(status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS creative_export_jobs_idempotency ON creative_export_jobs(couple_id, requested_by, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS creative_exports (
  id TEXT PRIMARY KEY,
  job_id TEXT REFERENCES creative_export_jobs(id) ON DELETE SET NULL,
  film_job_id TEXT REFERENCES film_render_jobs(id) ON DELETE SET NULL,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES creative_projects(id) ON DELETE SET NULL,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('png','jpeg','pdf','json','mp4')),
  mime TEXT,
  bytes INTEGER NOT NULL DEFAULT 0 CHECK (bytes >= 0),
  page_count INTEGER NOT NULL DEFAULT 1 CHECK (page_count >= 1),
  width INTEGER,
  height INTEGER,
  checksum TEXT,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  source_fingerprint TEXT,
  retention_until INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS creative_exports_couple ON creative_exports(couple_id, created_at);
CREATE INDEX IF NOT EXISTS creative_exports_project ON creative_exports(project_id, created_at);
CREATE INDEX IF NOT EXISTS creative_exports_retention ON creative_exports(retention_until);

-- ------------------------------------------------------------------------------------------------------------
-- Print Studio projects
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS print_projects (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creative_project_id TEXT REFERENCES creative_projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  page_size_key TEXT NOT NULL DEFAULT 'a4',
  width_mm REAL NOT NULL CHECK (width_mm >= 50 AND width_mm <= 600),
  height_mm REAL NOT NULL CHECK (height_mm >= 50 AND height_mm <= 900),
  orientation TEXT NOT NULL DEFAULT 'portrait' CHECK (orientation IN ('portrait','landscape')),
  margin_mm REAL NOT NULL DEFAULT 10 CHECK (margin_mm >= 0 AND margin_mm <= 50),
  bleed_mm REAL NOT NULL DEFAULT 0 CHECK (bleed_mm >= 0 AND bleed_mm <= 10),
  safe_area_mm REAL NOT NULL DEFAULT 6 CHECK (safe_area_mm >= 0 AND safe_area_mm <= 40),
  dpi INTEGER NOT NULL DEFAULT 300 CHECK (dpi BETWEEN 72 AND 600),
  paper_type TEXT NOT NULL DEFAULT 'matte' CHECK (paper_type IN ('matte','gloss','linen','cotton')),
  page_count INTEGER NOT NULL DEFAULT 1 CHECK (page_count >= 1 AND page_count <= 100),
  spec TEXT NOT NULL DEFAULT '{}',
  validation TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','exporting','exported','archived')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  last_export_id TEXT REFERENCES creative_exports(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS print_projects_couple ON print_projects(couple_id, owner_id, updated_at);

-- ------------------------------------------------------------------------------------------------------------
-- Cinematic Memory Film Studio
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS film_projects (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creative_project_id TEXT REFERENCES creative_projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  template_key TEXT NOT NULL,
  template_version INTEGER NOT NULL DEFAULT 1,
  category TEXT,
  aspect_ratio TEXT NOT NULL DEFAULT '16:9' CHECK (aspect_ratio IN ('16:9','9:16','1:1','4:5','4:3','3:2')),
  resolution TEXT NOT NULL DEFAULT '1080p' CHECK (resolution IN ('720p','1080p','4k')),
  fps INTEGER NOT NULL DEFAULT 30 CHECK (fps BETWEEN 24 AND 60),
  timebase_ms INTEGER NOT NULL DEFAULT 1000 CHECK (timebase_ms = 1000),
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  scene_count INTEGER NOT NULL DEFAULT 0 CHECK (scene_count >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','exporting','exported','archived')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  theme TEXT NOT NULL DEFAULT '{}',
  rules TEXT NOT NULL DEFAULT '{}',
  audio_settings TEXT NOT NULL DEFAULT '{}',
  metadata TEXT NOT NULL DEFAULT '{}',
  timeline_json TEXT NOT NULL DEFAULT '{}',
  source_memory_ids TEXT NOT NULL DEFAULT '[]',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  client_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS film_projects_couple ON film_projects(couple_id, owner_id, updated_at);
CREATE INDEX IF NOT EXISTS film_projects_template ON film_projects(template_key);
CREATE UNIQUE INDEX IF NOT EXISTS film_projects_client_id ON film_projects(owner_id, client_id) WHERE client_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS film_scenes (
  id TEXT PRIMARY KEY,
  film_id TEXT NOT NULL REFERENCES film_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  start_ms INTEGER NOT NULL CHECK (start_ms >= 0),
  end_ms INTEGER NOT NULL CHECK (end_ms >= start_ms),
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
  chapter TEXT,
  scene_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (film_id, position)
);
CREATE INDEX IF NOT EXISTS film_scenes_film ON film_scenes(film_id, position);

CREATE TABLE IF NOT EXISTS film_tracks (
  id TEXT PRIMARY KEY,
  film_id TEXT NOT NULL REFERENCES film_projects(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  track_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('scene','photo','video','text','audio','overlay','animation','transition')),
  name TEXT NOT NULL,
  locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0,1)),
  muted INTEGER NOT NULL DEFAULT 0 CHECK (muted IN (0,1)),
  volume REAL NOT NULL DEFAULT 1 CHECK (volume >= 0 AND volume <= 1),
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (film_id, track_key)
);
CREATE INDEX IF NOT EXISTS film_tracks_film ON film_tracks(film_id, position);

CREATE TABLE IF NOT EXISTS film_timeline_items (
  id TEXT PRIMARY KEY,
  film_id TEXT NOT NULL REFERENCES film_projects(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES film_tracks(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  scene_id TEXT REFERENCES film_scenes(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('scene','photo','video','text','audio','overlay','animation','transition')),
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  start_ms INTEGER NOT NULL CHECK (start_ms >= 0),
  end_ms INTEGER NOT NULL CHECK (end_ms >= start_ms),
  duration_ms INTEGER NOT NULL CHECK (duration_ms >= 0),
  trim_start_ms INTEGER NOT NULL DEFAULT 0 CHECK (trim_start_ms >= 0),
  trim_end_ms INTEGER,
  transform TEXT NOT NULL DEFAULT '{}',
  crop TEXT,
  opacity REAL NOT NULL DEFAULT 1 CHECK (opacity >= 0 AND opacity <= 1),
  animation TEXT,
  transition TEXT,
  volume REAL,
  muted INTEGER NOT NULL DEFAULT 0 CHECK (muted IN (0,1)),
  label TEXT
);
CREATE INDEX IF NOT EXISTS film_timeline_items_film ON film_timeline_items(film_id, start_ms);
CREATE INDEX IF NOT EXISTS film_timeline_items_track ON film_timeline_items(track_id, start_ms);
CREATE INDEX IF NOT EXISTS film_timeline_items_media ON film_timeline_items(media_id);

CREATE TABLE IF NOT EXISTS film_audio_assets (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('narration','imported','licensed','original_video','quran_recitation')),
  label TEXT NOT NULL,
  duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
  license TEXT,
  license_notes TEXT,
  is_music INTEGER NOT NULL DEFAULT 0 CHECK (is_music IN (0,1)),
  consent_note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS film_audio_assets_couple ON film_audio_assets(couple_id, created_at);

CREATE TABLE IF NOT EXISTS film_render_jobs (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  film_id TEXT NOT NULL REFERENCES film_projects(id) ON DELETE CASCADE,
  requested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  format TEXT NOT NULL CHECK (format IN ('mp4','json')),
  resolution TEXT NOT NULL CHECK (resolution IN ('720p','1080p','4k')),
  fps INTEGER NOT NULL DEFAULT 30 CHECK (fps BETWEEN 24 AND 60),
  device_tier TEXT NOT NULL DEFAULT 'mid' CHECK (device_tier IN ('low','mid','high')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','preparing','rendering','encoding','uploading','completed','cancelled','failed','recovering')),
  progress REAL NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  stage TEXT,
  request TEXT NOT NULL DEFAULT '{}',
  plan TEXT NOT NULL DEFAULT '{}',
  result_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  result_bytes INTEGER CHECK (result_bytes IS NULL OR result_bytes >= 0),
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  started_at INTEGER,
  completed_at INTEGER,
  cancelled_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS film_render_jobs_film ON film_render_jobs(film_id, created_at);
CREATE INDEX IF NOT EXISTS film_render_jobs_couple ON film_render_jobs(couple_id, status);

CREATE TABLE IF NOT EXISTS film_viewing_sessions (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  film_id TEXT NOT NULL REFERENCES film_projects(id) ON DELETE CASCADE,
  host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','ready','playing','paused','reconnecting','ended')),
  position_ms INTEGER NOT NULL DEFAULT 0 CHECK (position_ms >= 0),
  playing INTEGER NOT NULL DEFAULT 0 CHECK (playing IN (0,1)),
  playback_rate REAL NOT NULL DEFAULT 1 CHECK (playback_rate > 0 AND playback_rate <= 4),
  host_heartbeat_at INTEGER NOT NULL,
  reactions TEXT NOT NULL DEFAULT '[]',
  saved_experience_memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE INDEX IF NOT EXISTS film_viewing_sessions_couple ON film_viewing_sessions(couple_id, status, updated_at);
CREATE INDEX IF NOT EXISTS film_viewing_sessions_film ON film_viewing_sessions(film_id, updated_at);

-- ------------------------------------------------------------------------------------------------------------
-- Digital gifts and scheduled deliveries
-- ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS digital_gifts (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  archetype_key TEXT NOT NULL,
  template_key TEXT,
  template_version INTEGER,
  title TEXT NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','sent','opened','cancelled')),
  deliver_at INTEGER,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  items TEXT NOT NULL DEFAULT '[]',
  sealed_at INTEGER,
  sent_at INTEGER,
  opened_at INTEGER,
  cancelled_at INTEGER,
  client_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS digital_gifts_couple ON digital_gifts(couple_id, sender_id, recipient_id, status, deliver_at);
CREATE UNIQUE INDEX IF NOT EXISTS digital_gifts_client_id ON digital_gifts(sender_id, client_id) WHERE client_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS scheduled_gift_deliveries (
  id TEXT PRIMARY KEY,
  gift_id TEXT NOT NULL REFERENCES digital_gifts(id) ON DELETE CASCADE,
  couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deliver_at INTEGER NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','delivered','cancelled','failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  delivered_at INTEGER
);
CREATE INDEX IF NOT EXISTS scheduled_gift_deliveries_due ON scheduled_gift_deliveries(status, deliver_at);
CREATE UNIQUE INDEX IF NOT EXISTS scheduled_gift_deliveries_active ON scheduled_gift_deliveries(gift_id) WHERE status IN ('queued','processing');
