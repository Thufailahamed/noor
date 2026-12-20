# Security Audit Report (Phase 8.2)

Method: code audit (platform + module sub-audits) + existing isolation test suites
(`isolation.test.ts`, `pairing.test.ts`, `realtime.test.ts`, phase suites). Personas from
§61 (spouse A/B, unrelated user, unauthenticated, restricted admin, post-unlink spouse)
are covered by automated tests for REST authorization; device-level tests were not run.

## P0 found & fixed

- **Calendar revocation bypass (8.2-P0-01):** a spouse removed/revoked via
  `PUT /life/calendars/:id/share` (level none) or `POST …/revoke-sharing` retained full
  event details (title/location/description/attachments) because readers treated any
  participant row — including `status='removed'` — as granting details, overriding the
  private visibility the revocation set. Fixed in `lib/life-calendar.ts` (removed rows
  never grant; participant grant requires non-private event). ICS export and unified
  search go through the same authorized reader, so they are fixed with it.

## P1 tested / fixed

- Session revocation now deletes push tokens (logout-all, password reset, admin suspend)
  and realtime upgrade requires an active account (8.2-P1-05). Residual: already-open
  realtime sockets linger (content-free hints only; DO disconnects on unlink).
- Media: no public/signed URL leak found; Bearer streaming + live-reference visibility
  recomputation holds under tests. Video metadata honesty fixed (P1-04).
- Finance reads consistently `(visibility='shared' OR owner_id=?)`; reports exclude
  spouse-private unless own-record inclusion requested.
- Deen private records (prayer/fasting/duas/reflections) forced/checkable private
  server-side; realtime payloads stripped of forbidden keys; admin sees no worship data.

## Open P1

- **Admin token in `sessionStorage`** (8.2-P1-06): any script on the admin origin obtains
  a full admin token. Server `permit()` still gates every route, but token theft = admin
  impersonation. Fix = httpOnly Secure cookie session for admin (API + admin changes).
  Until then: treat admin console as trusted-operator-only, short sessions, no third-party
  scripts. No Next middleware gate exists (defence would be cosmetic without cookie auth).

## Open P2 (security-adjacent)

- Single-device logout deletes **all** the user's push tokens (availability, not leak).
- Queued pushes for a just-unlinked couple may still deliver generic previews (no
  couple-active check in `deliver()`); scheduled generators may create work for dissolved
  couples (downstream cancels — waste, not delivery).
- Pairing-accept dissolves joiner's solo space via raw batch instead of `dissolve()` —
  orphan realtime tickets/sockets on old space (membership checks still deny REST).
- `/privacy/export` returns received letters from dissolved spaces (confirm vs “access
  ends immediately” unlink promise — product decision).
- Maintenance `ownerId` / celebration `assigneeId` unvalidated body fields (integrity).
- Notifications: `show_previews` ignored (privacy-safe); dead Expo tokens never pruned.
- Realtime DO trusts `x-user-id` header without in-DO verification — safe only while the
  DO is reachable solely via the API worker (true today; standalone deploy would be P0).

## Verified strong (no change)

Sessions (hash-only, rotation, reuse→family revoke), membership derivation, pairing
(48h hashed single-use codes, atomic claim, rate limits), per-request DB status checks,
ownership-scoped queries, admin masking/audit, content-free realtime hints, single-use
30s tickets re-checked against live membership at upgrade.

## Not done

No external pentest, no device fuzzing, no production-environment probing (no credentials
in 8.2 environment). Do not describe this as a completed security certification.
