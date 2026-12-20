INSERT OR IGNORE INTO game_definitions (key) VALUES ('connect-four'), ('mini-golf'), ('cooking-together');
UPDATE game_definitions SET status='live' WHERE key IN ('connect-four','mini-golf','cooking-together');
