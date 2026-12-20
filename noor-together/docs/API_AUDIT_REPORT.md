# API Audit Report (Phase 8.2)

Scope: `services/api` (Hono on Cloudflare Workers), ~836 couple + 213 user + 132 admin +
29 paired + 13 public registered routes (platform census). Auth: opaque hashed sessions,
15-min access / 30-day refresh with rotation + reuse family-revoke; `requireUser` re-checks
expiry/revocation/`users.status` DB-side per request.

## Verified sound

- Membership derived from session only (never client-supplied couple id); requires
  `couples.status='active'` + active member row — unlink effective immediately for REST.
- Ownership scoping pervasive: `:id` handlers fetch with `couple_id`/`user_id` filters or
  `*RowForUser` helpers. No unguarded user/couple handler found in 8.2 audit.
- Validation: zod schemas shared via `@noor-together/validation`; pagination on list
  endpoints (cursor + limits); rate limiting on auth/pairing; idempotency keys on creates.
- Login anti-enumeration decoy hash; one-time codes atomic attempt counting (max 5);
  external sign-in never silently merges accounts (409); Apple signature/iss/aud/exp/nonce
  verified.
- Admin: server-side `permit()` on every route; emails masked; listings audited; overview
  aggregates only.

## Fixed in 8.2

- Calendar participant authorization ignored revocation status (P0-01) — `lib/life-calendar.ts`.
- Media finalize recorded `metadata_removed` from client claim for any kind → server now
  only accepts it for images and only then writes the completed metadata job.
- Variant quota charged full bytes on replacement → net delta (`routes/memories-media.ts`).
- Learning-admin publish bypassed scholarly classification → qualified-review gate.
- Quick Capture currency bypass → validated (`routes/life-planner.ts`).
- Currency-change-on-PATCH allowed silent relabelling → rejected (`life-finances.ts`).
- Push tokens survived logout-all/password-reset/suspend → deleted with session revocation;
  realtime upgrade now requires active user status.
- Offline sync delete ignored versions → conflict when stale (`life-sync.ts`).
- Automation tick scope/threshold defects (P1-02/03) — `lib/intelligent-life.ts`.

## Open items

- Pagination present server-side but several mobile lists still fetch first page only
  (gallery fixed in 8.2; other pickers/lists remain — P2).
- `POST /life/exchange-rates/convert` not couple-scoped (snapshot guessing) — P3.
- Maintenance `ownerId` / celebration `assigneeId` accepted from body without membership
  validation (everywhere else validates) — P2, integrity-only within gated couple.
- Compile-time `AyahDto` gained required `basmalah` (additive at runtime; clients ignoring
  unknown fields unaffected). API contract otherwise unchanged except additive fields
  (`otherCurrencies`, `excludedTransactionCount`, summary exclusions).
- Public `GET /openapi.json` enumerates all routes incl. admin; feature flags public;
  `/health` discloses environment — P3 hardening candidates.
- 9 planned routes return 501 after auth+validation (honest, no mock data).
- Wrangler dry-run build not re-run in 8.2 (binary unavailable in env; typecheck + full
  Workers test suite pass — see BUILD_VERIFICATION_REPORT.md).

## Method note

Behaviour was verified through the Workers-runtime test harness (`call()` in
`services/api/test/helpers.ts`, 205 tests), not mocks of our own handlers. Device/network
behaviour (real R2/D1) was not exercised in 8.2.
