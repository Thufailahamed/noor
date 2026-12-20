INSERT OR IGNORE INTO game_definitions (key) VALUES ('drawing');
UPDATE game_definitions SET status='live' WHERE key='drawing';
