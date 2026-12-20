# Database schema

Cloudflare D1 (SQLite) with Drizzle ORM. Schema modules live in `packages/database/src/schema/`:

| Module | Tables |
| --- | --- |
| `core.ts` | users, sessions, accounts, verifications, user_profiles, user_preferences, onboarding_progress, user_goals, user_consents |
| `nutrition.ts` | foods, servings, nutrients, custom foods, recipes, recipe ingredients, meal logs/items, meal plans, favorites, hydration |
| `fitness.ts` | muscle groups, exercises, workout programs, workouts, workout exercises, workout sessions/sets, personal records |
| `health.ts` | weight logs, body measurements, activity logs, sleep logs |
| `islamic.ts` | prayer preferences, fasting preferences, fasting logs, Ramadan preferences |
| `personalization.ts` | onboarding answers, user measurements, training preferences, user equipment, dietary preferences, dietary restrictions, cuisine preferences, daily schedules, notification preferences, user devices, profile assets, security events, sync operations, account deletion requests |
| `ai.ts` | AI conversations/messages/usage, subscriptions, entitlements, subscription events |
| `system.ts` | notifications, device tokens, achievements, user achievements, audit logs |

Migrations:
- `packages/database/migrations/0000_wakeful_shatterstar.sql` (Phase 1 baseline, 47 tables)
- `packages/database/migrations/0001_phase3_auth_personalization.sql` — 14 new tables + additive `ALTER TABLE` columns (non-destructive; existing rows preserved).

Generate with `pnpm db:generate`. Journal/snapshots live in `migrations/meta/`.

## Conventions

- IDs: text UUIDs (deterministic seed IDs for demo rows).
- Timestamps: integer epoch **milliseconds UTC**; local diary dates are `YYYY-MM-DD` text plus `timezone`.
- Money: integer minor units. Booleans: SQLite integer boolean mode. JSON: text with `{ mode: 'json' }`.
- Ownership: user-owned tables FK → `users.id` with `ON DELETE CASCADE` (or `SET NULL` for optional authorship/media deletion history etc.). Every private API query scopes by session `userId`.
- Version columns on mutable profile/preference/personalization tables increment on updates.
- Sensitive categories (health metrics, allergies, religious preferences, locations, profile photos) are stored with the same ownership isolation; never placed in logs/analytics.

## Phase 3 additions and changes

### Altered tables

| Table | Added/changed columns |
| --- | --- |
| `users` | *(unchanged columns; verification uses existing `email_verified`)* |
| `sessions` | `device_id`, `device_name`, `device_type`, `platform`, `last_active_at` |
| `verifications` | purpose enum widened to include `data_export`/`reauth`; `attempts` default 0, `last_attempt_at`; lookup index |
| `user_profiles` | `preferred_name`, `country_code`, `version` |
| `user_preferences` | `version` |
| `onboarding_progress` | `current_step_id`, `flow_version`, `version` |
| `user_goals` | `secondary_goals` JSON, `version` |
| `user_consents` | `source` default `'app'`; lookup index |
| `prayer_preferences` | `enabled`, `scheduling_aware`, `show_on_dashboard`, `reminders_enabled`, `time_display_enabled`, `manual_adjustment_minutes`, `city_mode`, `hijri_calendar_enabled`, `version` |
| `fasting_preferences` | `enabled`, `schedule` JSON, `version` |
| `ramadan_preferences` | `enabled`, `focus` JSON, `workout_periods` JSON, `non_fasting_days` JSON, `suhoor_reminders`, `iftar_reminders`, `version` |

### New tables (14)

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `onboarding_answers` | Per-step persisted answers | id PK, user FK cascade, unique `(user_id, step_id)`, step_number, JSON answer, completed/skipped, version, answered_at |
| `user_measurements` | Canonical onboarding measurements (cm/kg) | user_id PK FK cascade, height/current/target weight, waist/chest/hips/arms/thighs, body fat %, source units, version |
| `training_preferences` | Experience/activity/training/schedule/constraints | user_id PK FK cascade, preferred training/days JSON, frequency, duration, time of day, flexibility, constraints JSON, version |
| `user_equipment` | Equipment list | user_id PK FK cascade, JSON equipment, no_equipment, version |
| `dietary_preferences` | Diet, disliked ingredients, cooking, budget | user_id PK FK cascade, JSON arrays, budget + currency/period, meals/day, version |
| `dietary_restrictions` | Structured allergy/preference rows | id PK, user FK cascade, type enum, value, optional structured note; unique `(user_id, restriction_type, value)` |
| `cuisine_preferences` | Selected cuisines | user_id PK FK cascade, JSON cuisines, version |
| `daily_schedules` | Wake/bed/work/study/meal times, step goal, reminders | user_id PK FK cascade, times, JSON meal times, timezone, spans_midnight, version |
| `notification_preferences` | Reminder categories + OS permission status | user_id PK FK cascade, JSON categories, permission_status, permission_asked_at, enabled, version |
| `user_devices` | Hashed client installation identifiers | id PK, user FK cascade, device_identifier_hash (HMAC), device name/type/platform, last_active_at; unique user+hash |
| `profile_assets` | R2 private media metadata | id PK, user FK cascade, kind, unique object_key, content_type, size_bytes, width/height, checksum, deleted_at |
| `security_events` | Safe auth/security audit events | id PK, nullable user FK set null, event_type, safe JSON metadata, request_id, created_at; indexes user/created, type/created |
| `sync_operations` | Idempotent server sync/migration log | id PK, user FK cascade, client_operation_id, entity, operation, payload_hash, status, result JSON, retry_count, timestamps; unique `(user_id, client_operation_id)` |
| `account_deletion_requests` | Deletion lifecycle / retry audit | id PK, nullable user FK set null, status enum, confirmation_method, failure_code, requested_at, processed_at, timestamps |

Total: **61 tables**.

## Notes

- `ramadan_preferences` retains required schedule columns (`year`, `ramadan_day`, `total_days`, `start_date`, `suhoor_end_time`, `iftar_time`, `timezone`) and now stores independent personalization fields. Saving personalization preferences without a schedule supplies defaults.
- Timestamps remain UTC epoch ms; local calendar dates and timezone remain explicit on diary rows.
- The migration was applied both to a fresh D1 database (test suite) and the existing Phase 1 local database without data loss.
