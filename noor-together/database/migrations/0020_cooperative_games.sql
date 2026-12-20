INSERT OR IGNORE INTO game_definitions (key) VALUES ('garden-together'), ('treasure-hunt'), ('escape-room'), ('cozy-cafe'), ('build-together');
UPDATE game_definitions SET status='live' WHERE key IN ('garden-together','treasure-hunt','escape-room','cozy-cafe','build-together');
