INSERT INTO pet_catalog(id,key,name,species,asset_key,status) VALUES('snow','snow','Snowdrop','Persian','bloom-v1.png','published');
INSERT INTO item_catalog(id,key,name,kind,status,price_coins) VALUES('silk','silk','Rose ribbon','accessory','published',100);
CREATE TABLE worlds(
 couple_id TEXT PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL CHECK(revision>0),
 state TEXT NOT NULL CHECK(json_valid(state)),
 commit_id TEXT NOT NULL
);
CREATE TABLE world_actions(
 couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
 request_id TEXT NOT NULL, revision INTEGER NOT NULL, digest TEXT NOT NULL,
 kind TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(couple_id,request_id), UNIQUE(couple_id,revision)
);
CREATE TABLE garden_events(
 name TEXT PRIMARY KEY, starts TEXT, ends TEXT,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','retired')),
 version INTEGER NOT NULL DEFAULT 0,
 CHECK(status!='published' OR (starts IS NOT NULL AND ends IS NOT NULL AND starts<=ends))
);
INSERT INTO garden_events(name) VALUES('Ramadan Nights'),('Eid Celebration'),('Spring Garden'),('Cozy Winter'),('Anniversary Week'),('Arabian Courtyard Festival'),('Summer Garden');
INSERT INTO pet_catalog(id,key,name,species,asset_key,status) VALUES
 ('maple','maple','Maple','Ginger','maple-v1.png','published'),
 ('mist','mist','Mist','British Shorthair','mist-v1.png','published'),
 ('honey','honey','Honey','Holland Lop','honey-v1.png','published');
