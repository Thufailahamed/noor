-- NOOR usage report. Run with `pnpm analytics:report` (production) or `pnpm analytics:report:local`.
-- Days are the reader's own local days. "Active" means any event that day.

-- 1. Retention by first-day cohort, last 60 days: share of installs active exactly 1, 7 and 30 days later.
WITH first AS (
  SELECT install_id, MIN(day) AS first_day FROM analytics_events GROUP BY install_id
),
active AS (
  SELECT DISTINCT install_id, day FROM analytics_events
)
SELECT
  f.first_day AS cohort,
  COUNT(DISTINCT f.install_id) AS installs,
  ROUND(100.0 * COUNT(DISTINCT CASE WHEN julianday(a.day) - julianday(f.first_day) = 1 THEN a.install_id END)
    / COUNT(DISTINCT f.install_id), 1) AS d1_pct,
  ROUND(100.0 * COUNT(DISTINCT CASE WHEN julianday(a.day) - julianday(f.first_day) = 7 THEN a.install_id END)
    / COUNT(DISTINCT f.install_id), 1) AS d7_pct,
  ROUND(100.0 * COUNT(DISTINCT CASE WHEN julianday(a.day) - julianday(f.first_day) = 30 THEN a.install_id END)
    / COUNT(DISTINCT f.install_id), 1) AS d30_pct
FROM first f
LEFT JOIN active a ON a.install_id = f.install_id
WHERE f.first_day >= date('now', '-60 days')
GROUP BY f.first_day
ORDER BY cohort DESC;

-- 2. Daily actives, sessions per active reader, and share who met their reading goal, last 30 days.
SELECT
  day,
  COUNT(DISTINCT install_id) AS dau,
  ROUND(1.0 * SUM(name = 'app_opened') / COUNT(DISTINCT install_id), 2) AS sessions_per_dau,
  ROUND(100.0 * COUNT(DISTINCT CASE WHEN name = 'daily_goal_met' THEN install_id END)
    / COUNT(DISTINCT install_id), 1) AS goal_met_pct
FROM analytics_events
WHERE day >= date('now', '-30 days')
GROUP BY day
ORDER BY day DESC;

-- 3. Stickiness: average daily actives over 30-day actives (DAU / MAU).
SELECT
  ROUND(100.0 * AVG(dau) / (SELECT COUNT(DISTINCT install_id) FROM analytics_events WHERE day >= date('now', '-30 days')), 1)
    AS dau_over_mau_pct
FROM (
  SELECT COUNT(DISTINCT install_id) AS dau FROM analytics_events WHERE day >= date('now', '-30 days') GROUP BY day
);

-- 4. Feature use, last 7 days: how many readers used each feature, and how often.
SELECT
  name,
  COUNT(DISTINCT install_id) AS readers,
  COUNT(*) AS events,
  ROUND(100.0 * COUNT(DISTINCT install_id)
    / (SELECT COUNT(DISTINCT install_id) FROM analytics_events WHERE day >= date('now', '-7 days')), 1) AS reach_pct
FROM analytics_events
WHERE day >= date('now', '-7 days')
GROUP BY name
ORDER BY readers DESC;

-- 5. Day 7 retention by what the reader did on their first day: which first experience brings people back.
WITH first AS (
  SELECT install_id, MIN(day) AS first_day FROM analytics_events GROUP BY install_id
),
did AS (
  SELECT DISTINCT e.install_id, e.name
  FROM analytics_events e JOIN first f ON f.install_id = e.install_id AND e.day = f.first_day
),
back AS (
  SELECT DISTINCT e.install_id
  FROM analytics_events e JOIN first f ON f.install_id = e.install_id
  WHERE julianday(e.day) - julianday(f.first_day) BETWEEN 7 AND 13
)
SELECT
  d.name AS first_day_action,
  COUNT(*) AS installs,
  ROUND(100.0 * SUM(b.install_id IS NOT NULL) / COUNT(*), 1) AS back_in_week_2_pct
FROM did d
JOIN first f ON f.install_id = d.install_id
LEFT JOIN back b ON b.install_id = d.install_id
WHERE f.first_day BETWEEN date('now', '-60 days') AND date('now', '-14 days')
GROUP BY d.name
ORDER BY back_in_week_2_pct DESC;
