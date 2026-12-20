-- Reference configuration. Idempotent, safe in every environment. Contains no user or demo data.
-- Allowances are starting values; tune them against real AI cost before launch.

INSERT INTO content_providers (id, name, provider_type, base_url, enabled) VALUES
  ('quran-foundation', 'Quran Foundation', 'quran_content', 'https://apis.quran.foundation', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO subscription_plans (id, tier, name, billing_period, reference_price_usd_cents, active) VALUES
  ('free', 'free', 'Free', 'none', 0, 1),
  ('plus_month', 'plus', 'NOOR Plus', 'month', 399, 1),
  ('plus_year', 'plus', 'NOOR Plus', 'year', 2999, 1),
  ('premium_month', 'premium', 'NOOR Premium', 'month', 299, 1),
  ('premium_year', 'premium', 'NOOR Premium', 'year', 2999, 1),
  ('family_month', 'family', 'NOOR Family', 'month', 1299, 1),
  ('family_year', 'family', 'NOOR Family', 'year', 9999, 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO entitlements (id, code, description) VALUES
  ('ai_questions_monthly', 'ai_questions_monthly', 'AI study questions per month'),
  ('advanced_ai', 'advanced_ai', 'Advanced AI study'),
  ('vocabulary_access', 'vocabulary_access', 'Advanced vocabulary'),
  ('hifz_planner', 'hifz_planner', 'Hifz planning'),
  ('recitation_minutes', 'recitation_minutes', 'Recitation analysis minutes per month'),
  ('family_profiles', 'family_profiles', 'Family profiles'),
  ('advanced_analytics', 'advanced_analytics', 'Progress analytics')
ON CONFLICT (id) DO NOTHING;

WITH t (tier, entitlement_id, allowance) AS (VALUES
  ('free', 'ai_questions_monthly', 10),
  ('plus', 'ai_questions_monthly', 200),
  ('plus', 'vocabulary_access', 1),
  ('plus', 'advanced_analytics', 1),
  ('premium', 'ai_questions_monthly', 600),
  ('premium', 'advanced_ai', 1),
  ('premium', 'vocabulary_access', 1),
  ('premium', 'advanced_analytics', 1),
  ('premium', 'hifz_planner', 1),
  ('family', 'ai_questions_monthly', 600),
  ('family', 'advanced_ai', 1),
  ('family', 'vocabulary_access', 1),
  ('family', 'advanced_analytics', 1),
  ('family', 'hifz_planner', 1),
  ('family', 'family_profiles', 5)
)
INSERT INTO plan_entitlements (plan_id, entitlement_id, allowance)
SELECT p.id, t.entitlement_id, t.allowance
FROM t JOIN subscription_plans p ON p.tier = t.tier
WHERE true
ON CONFLICT (plan_id, entitlement_id) DO NOTHING;
