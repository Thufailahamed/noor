INSERT OR IGNORE INTO game_definitions (key) VALUES ('cozy-bowling'), ('word-builder'), ('match-together');
UPDATE game_definitions SET status='live' WHERE key IN ('cozy-bowling','word-builder','match-together');
