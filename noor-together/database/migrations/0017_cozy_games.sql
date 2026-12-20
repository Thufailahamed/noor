INSERT OR IGNORE INTO game_definitions (key) VALUES ('date-roulette'), ('dream-home'), ('daily-mini');
UPDATE game_definitions SET status='live' WHERE key IN ('date-roulette','dream-home','daily-mini');
