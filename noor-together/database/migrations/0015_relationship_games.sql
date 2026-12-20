INSERT OR IGNORE INTO game_definitions (key) VALUES ('more-likely'), ('guess-answer'), ('our-story'), ('word-association'), ('secret-message');
UPDATE game_definitions SET status='live' WHERE key IN ('more-likely','guess-answer','our-story','word-association','secret-message');
