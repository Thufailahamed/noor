INSERT OR IGNORE INTO game_definitions (key) VALUES ('bingo'), ('puzzle'), ('tic-tac-toe');
UPDATE game_definitions SET status='live' WHERE key IN ('bingo','puzzle','tic-tac-toe');
