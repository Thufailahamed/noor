# Database Integrity Report (Phase 8.2)

Scope: `noor-together/database/migrations/0001–0026` (26 migrations, additive),
`database/schema` references in root workspace, D1 via Drizzle/Wrangler config in
`services/api`. Migration test suite (`database/test/migrations.test.mjs`) exists;
per-phase reports record FK-clean applies + idempotent seeds (twice-applied) through
Phase 8.1. **8.2 added no migrations** (all fixes are code-level) — schema unchanged.

## Verified (from prior phase evidence + 8.2 code review)

- Additive-only migrations with `IF NOT EXISTS`; seeds deterministic and idempotent;
  foreign-key check clean after seeds (Phase 8.1: 502 SQLite table objects).
- Ownership via `couple_id` + `owner_id` columns with FK references; unique constraints
  load-bearing for idempotency: `client_mutation_id` indexes (tasks/shopping/transactions),
  automation executions `UNIQUE(couple_id, rule_id, event_id, rule_version)`,
  autopilot per-day uniqueness, shopping-item mutation receipts.
- Financial columns `INTEGER` with CHECKs in 0025; Quran tables constrained
  (surah 1–114, page 1–604, juz 1–30); publication-gate triggers on `islamic_content`
  (0021) and — note — `BEFORE INSERT`-only triggers on 0022 Journey/Discovery tables
  (updates rely on app-level checks; P3).
- Deletion: soft-delete (`deleted_at`) on user content; couple purge 30 days after unlink
  via cascade when the couple row is deleted (background-jobs).

## Issues noted in 8.2 (no schema change made)

- No DB-level currency CHECK (0025 currency columns free text) — junk currencies could
  persist via bypass paths; mitigated in code (Quick Capture now validates). Adding a
  CHECK constraint migration is the durable fix (future migration, not 8.2).
- `calendar_event_participants` status lifecycle was unenforced at read time (P0-01,
  fixed in code; DB CHECK already enumerates statuses correctly).
- Vault document `file_name/mime/size_bytes` taken from client payload rather than the
  validated media row (display spoofing only; download uses media row) — P3 code fix
  candidate, not schema.
- Legacy null-owner calendar events treated as “own” by both spouses in readers (P3,
  latent; new writes always set owner).
- Query efficiency not re-profiled in 8.2 (no production telemetry; indexes recorded in
  prior phase reports). `visibleEventsForUser` loads up to 1000 events + participants —
  bounded but worth watching with large calendars.

## Migration safety

No 8.2 migration was needed or applied. Production databases were not touched (no
credentials/pnpm in this environment). Any future currency-CHECK or participant-status
index must be additive and tested against synthetic data (existing migrations test harness).
