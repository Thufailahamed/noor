-- Editorial drafts only. A qualified reviewer must approve the passage selection and context.
INSERT OR IGNORE INTO immersive_topics (id, title, language, state) VALUES
  ('peace', 'Peace and tranquility', 'en', 'draft'),
  ('patience', 'Patience during hardship', 'en', 'draft'),
  ('hope', 'Hope and mercy', 'en', 'draft'),
  ('gratitude', 'Gratitude', 'en', 'draft'),
  ('forgiveness', 'Forgiveness', 'en', 'draft'),
  ('faith', 'Strengthening faith', 'en', 'draft'),
  ('trust', 'Trust in Allah', 'en', 'draft'),
  ('creation', 'Understanding creation', 'en', 'draft'),
  ('prophets', 'Stories of the Prophets', 'en', 'draft'),
  ('ramadan', 'Preparing for Ramadan', 'en', 'draft'),
  ('morning', 'Morning reflection', 'en', 'draft'),
  ('evening', 'Evening reflection', 'en', 'draft'),
  ('sleep', 'Before sleeping', 'en', 'draft');

INSERT OR IGNORE INTO immersive_topic_passages (topic_id, ordinal, surah, from_ayah, to_ayah) VALUES
  ('peace', 0, 13, 27, 29),
  ('patience', 0, 2, 153, 157),
  ('hope', 0, 39, 53, 55),
  ('gratitude', 0, 14, 5, 8),
  ('forgiveness', 0, 3, 133, 136),
  ('faith', 0, 8, 2, 4),
  ('trust', 0, 3, 159, 160),
  ('creation', 0, 3, 189, 194),
  ('prophets', 0, 20, 9, 36),
  ('ramadan', 0, 2, 183, 187),
  ('morning', 0, 30, 16, 19),
  ('evening', 0, 40, 55, 57),
  ('sleep', 0, 112, 1, 4),
  ('sleep', 1, 113, 1, 5),
  ('sleep', 2, 114, 1, 6);
