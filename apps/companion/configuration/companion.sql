-- Apply after the shared NOOR migrations, on the companion D1 database only.
CREATE TABLE IF NOT EXISTS companion_reviews (
  item_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version>0),
  category TEXT NOT NULL CHECK(category IN ('hadith','dua','lesson','tafsir')),
  status TEXT NOT NULL CHECK(status IN ('draft','reviewed','withdrawn')),
  source TEXT NOT NULL CHECK(length(trim(source))>0),
  content TEXT NOT NULL CHECK(json_valid(content)),
  submitted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewer_id TEXT,
  updated_at INTEGER NOT NULL,
  CHECK (status != 'reviewed' OR reviewer_id IS NOT NULL),
  CHECK (reviewer_id IS NULL OR reviewer_id != submitted_by),
  PRIMARY KEY (item_id,version)
);
CREATE INDEX IF NOT EXISTS review_queue ON companion_reviews(status,updated_at);
CREATE TRIGGER IF NOT EXISTS companion_revision_immutable
BEFORE UPDATE OF item_id, version, category, source, content ON companion_reviews
BEGIN
  SELECT RAISE(ABORT, 'Insert a new content revision instead');
END;
