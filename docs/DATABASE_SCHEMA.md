# Database

Cloudflare D1 (SQLite). Definitions: [`database/schema/index.ts`](../database/schema/index.ts).
IDs are UUID text. Timestamps are integer epoch milliseconds, UTC. Foreign keys are enforced by D1.

## `0000_foundation` (applied)

| Area | Tables |
| --- | --- |
| Identity | users, profiles, user_preferences, sessions, devices |
| Content metadata | content_providers, content_sources |
| Reader | bookmarks, bookmark_collections, collection_items, reading_positions, reading_sessions, user_notes |
| Billing | subscription_plans, entitlements, plan_entitlements, subscriptions, purchases, subscription_events, usage_periods |
| Audit | audit_logs |

Deleting a user cascades to personal data. `purchases` and `subscription_events` are kept with `user_id`
set to null, for financial records. Account deletion is immediate (hard delete); there is no soft delete.

## `0001_analytics` (applied in production 2026-12-09)

`analytics_events`: anonymous usage events, not linked to users, deleted after 400 days ([ANALYTICS.md](ANALYTICS.md)).

## `0002_circles` (applied in production 2026-12-09)

Khatam circles and Ramadan group challenges.

| Table | Holds |
| --- | --- |
| `circles` | Name, kind (`khatam`, `ramadan`), unique 8-character invite code, the Ramadan's Hijri year and first and last day, current round and rounds completed |
| `circle_members` | Opaque member ID, circle, user, the name shown in that circle, role (`owner`, `member`). Unique per circle and user |
| `circle_juz` | 30 rows per circle and round: who took the juz (`member_id`, set null when they leave) and when it was read |
| `circle_checkins` | Circle, member, day. Only the fact of a check-in; what was done stays on the device |

Deleting a user removes their memberships. Before that, the API hands each circle they own to the member who
joined next, or deletes a circle left empty. A juz already read stays read when its reader leaves.

## `0003_progress_sync` (applied in production 2026-12-09)

`progress_records`: one row per synced progress record (Hifz ayah, khatam plan, day, surah read, fast, milestone,
goals), with a per-user version for change feeds and stale-write checks. Replaces the planned `daily_progress`,
`reading_goals` and `memorisation_*` tables below.

## Planned migrations

| Migration | Tables |
| --- | --- |
| `0002_content_catalogue` | translations, tafsir_sources, reciters, content_reviews |
| `0003_ai` | ai_conversations, ai_messages, ai_sources_used, ai_usage, ai_reports (with a retention job) |
| `0005_learning` | vocabulary_items, user_vocabulary, learning_lessons, user_lessons |
| `0006_admin` | admin_users |

## Changing the schema

1. Edit `database/schema/index.ts`.
2. `pnpm db:generate`, then review the SQL.
3. `pnpm db:migrate:local && pnpm test`.

SQLite cannot alter most constraints in place; Drizzle rebuilds the table. Review such migrations for data
loss and for cascades firing during the rebuild before running them remotely.

`database/seeds/reference.sql` holds plans and entitlements. It inserts only missing rows, so changing an
existing allowance or price needs a migration or an admin action.

## `0004_revenuecat`

`revenuecat_customers` stores the most recent verified subscription snapshot for each NOOR account.
The entitlement service reads it alongside existing subscription records. Account deletion removes the snapshot.
