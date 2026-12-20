ALTER TABLE home_rooms ADD COLUMN scene TEXT CHECK(json_valid(scene));
ALTER TABLE item_catalog ADD COLUMN starter_count INTEGER NOT NULL DEFAULT 1 CHECK(starter_count BETWEEN 0 AND 5);
CREATE TABLE home_activity (
 couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL, request_id TEXT NOT NULL, digest TEXT NOT NULL,
 actor TEXT REFERENCES users(id) ON DELETE SET NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
 PRIMARY KEY(couple_id,revision), UNIQUE(couple_id,request_id)
);
INSERT INTO item_collections(id,key,name,status) VALUES('hearth','hearth','Cozy Starter Home','published');
INSERT INTO home_themes(id,key,name,status) VALUES('hearth','hearth','Cozy Starter Home','published');
INSERT INTO item_catalog(id,key,name,kind,collection_id,asset_key,status,price_coins)
SELECT value,value,value,'furniture','hearth','hearth-v1.png','published',0
FROM json_each('["sofa","table","chair","shelf","olive","lamp","rug","frame","vase"]');
UPDATE item_catalog SET starter_count=2 WHERE id IN ('chair','lamp','olive');
CREATE TRIGGER salon_placements AFTER UPDATE OF scene ON home_rooms WHEN NEW.scene IS NOT NULL BEGIN
 DELETE FROM placed_items WHERE room_id=NEW.id;
 INSERT INTO placed_items(id,couple_id,room_id,owned_item_id,x,y,rotation)
 SELECT value->>'id',NEW.couple_id,NEW.id,value->>'id',value->>'x',value->>'y',value->>'rotation' FROM json_each(NEW.scene,'$.items');
END;
