CREATE TABLE furniture_previews (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 collection TEXT NOT NULL,
 category TEXT NOT NULL,
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 10),
 depth INTEGER NOT NULL CHECK(depth BETWEEN 1 AND 10),
 rotatable INTEGER NOT NULL CHECK(rotatable IN(0,1)),
 premium INTEGER NOT NULL CHECK(premium IN(0,1)),
 hash TEXT NOT NULL CHECK(length(hash)=64),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN('draft','published','retired')),
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
