# Phase 8.2 Defect Registry

Severity per §5. Status verified by tests/typecheck in this phase unless marked OPEN.
Baseline before fixes: 372 tests pass (API 205, mobile 56, life 49, creative 29, deen 20,
memories 13). After fixes: same suites still pass (see BUILD_VERIFICATION_REPORT.md).

## P0 — Critical

| ID | Defect | Status |
| --- | --- | --- |
| 8.2-P0-01 | Revoking calendar sharing did not revoke a spouse's access: `visibleEventsForUser` granted `details` to any participant row regardless of status (`removed`/`declined`), and calendar revocation left participant rows intact while setting events private — the participant branch bypassed both. Removed participants also retained ICS export/search access. | **FIXED** — `removed` participant never grants details (falls to calendar-level rules only); participant grant requires a non-private event. `services/api/src/lib/life-calendar.ts`. Edge: owner/creator unaffected; `declined` loses only the participant grant (shared visibility is the owner's separate choice). |

## P1 — High

| ID | Defect | Status |
| --- | --- | --- |
| 8.2-P1-01 | Multi-currency amounts summed as one number labelled with the display currency (finances overview, budgets, finance dashboard, insights, annual totals). | **FIXED** — budgets aggregate only their own currency; overview/dashboard/insights filter to display currency and report `otherCurrencies`/`excludedTransactionCount`. Files: `routes/life-finances.ts`, `routes/life-finance-plus.ts`, DTO in `packages/types/src/life.ts`. |
| 8.2-P1-02 | Time-based automation triggers used one-shot deterministic event IDs consumed at first emission, before rule thresholds (e.g. `daysBefore: 3`) were met — narrow-threshold rules frequently never fired. | **FIXED** — tick now emits one deterministic event per (record, threshold) `…:t{T}` the first time the record is within threshold; celebration matching gained the missing `daysBefore` check. `lib/intelligent-life.ts`, `packages/life/src/automation.ts`. |
| 8.2-P1-03 | Shared-scope scheduled rules could never fire: tick always emitted `scope:'personal'` for schedule triggers; dispatcher rejects personal events for shared rules. | **FIXED** — scheduled events now carry the rule row's scope/visibility. Recurring schedules also honour configured minutes (first tick at/after local time; hourly-cron granularity documented). |
| 8.2-P1-04 | Video/audio uploads claimed `metadataRemoved: true` while uploading raw files (GPS/device metadata could reach spouse/shared exports); server recorded a fake completed metadata job. | **FIXED** — mobile sends `false` for video/audio; server only records metadata-removed for re-encoded images and only then inserts the completed job. `features/memories/shared.tsx`, `lib/memories.ts`. |
| 8.2-P1-05 | Session revocation (logout-all, password reset, admin suspend) did not delete push tokens; revoked users kept receiving pushes. Realtime upgrade did not check account status. | **FIXED (server)** — push tokens deleted alongside `revokeAll` in all three paths; realtime upgrade requires `users.status='active'`. Residuals (P2): pre-existing realtime sockets linger until disconnect (events are content-free hints); single-device logout deletes all of the user's tokens (needs per-device token API). |
| 8.2-P1-06 | Admin console stores privileged tokens in `sessionStorage`; no middleware gate. | **OPEN / BLOCKED** — needs httpOnly-cookie admin auth migration on API + admin. Do not expose admin beyond trusted operators until fixed. Server-side `permit()` remains the real gate today. |
| 8.2-P1-07 | Quran audio non-functional in default deployment: no seeded reciters; provider null without Quran Foundation credentials. | **OPEN / BLOCKED (configuration)** — UI degrades honestly (`available:false` notice). Requires prod `QF_CLIENT_ID/SECRET` + reciter seeding decision. |
| 8.2-P1-08 | Transmitted duas/adhkar publish live with scholarly review pending (by their own notes); Ramadan Journey/Discovery publish on editorial approval while `review.ts` policy says ramadan/eid content requires scholarly review (policy/code inconsistency). | **OPEN (governance gate)** — content is labelled review-pending/editorial, never mislabelled scholarly. Needs qualified human review + policy alignment decision. See RELIGIOUS_CONTENT_REVIEW_REPORT.md. |
| 8.2-P1-09 | Memory-film MP4 export does not exist end-to-end: no native module (`NoorStudio`), `renderFilm` never called; legacy Phase-7 film job sticks at processing forever. | **OPEN** — UI honestly disables MP4 when module absent; JSON/storyboard works. Needs native device-rendering module; duplicate legacy film system should be retired. |

## P2 — Medium (fixed in 8.2)

- `allocateByWeights` float multiplication → BigInt exact allocation (`packages/life/src/money.ts`).
- `formattedRate` wrong by 10⁴ → correct 6dp rate string (converted amounts were already correct).
- Currency relabelling on PATCH (transactions/savings/budgets) silently corrupted meaning → rejected with 400; create a new record instead.
- Quick Capture expense/savings branches skipped currency validation → `isSupportedCurrency` enforced.
- Mobile `moneyInputMinor` ignored currency (hardcoded ×100, ≤2dp) → uses `currencySpec` decimals.
- `safeRoute` rejected all `?id=…` notification deep links → validated query strings allowed.
- Daily-dua endpoints mislabelled Quranic supplications (Latin reference rendered as Arabic) → mirror catalog mapper (kind `quranic`, `arabic: null`, `quran` populated).
- Basmalah prefix rendered inline in ayah 1 → API splits via `splitBasmalah`; additive `basmalah` field on `AyahDto`; mobile renders heading line.
- Mobile “today” forced UTC (prayer/fasting records near midnight) → `todayIso(timeZone)` helper (prefs zone, else device zone).
- Dua Garden / Spiritual Journey unreachable by sharing revocation → new `dua_garden` / `spiritual_journey` scopes + revocation updates + `OPT_IN_TABLES` entries.
- Dua journal export no-opped (JSON) / dead-routed (text) → writes real `.json`/`.txt` file and opens share sheet; both format buttons present.
- Learning admin publish ignored `classification='scholarly'` → requires explicit `qualifiedReview`, records `scholarly_approved`.
- Media variant quota double-counted on replacement → charges net delta only.
- Creative Studio PNG export always 400 (JPEG bytes in PNG job) → real PNG capture (`capturePng`), matching mime/name.
- Selection outline leaked into Creative exports → hidden while capturing (both image and PDF paths).
- Creative “Decrease” adjustment increased the value (`+ step`) → `- step`.
- Future Simulator progress bar hardcoded `0.5` → computed from recorded assumptions/result.
- Offline shopping quick-add silently discarded → queues a real idempotent `create` mutation.
- Sync conflicts retained forever (re-toast every visit); failed mutations silently dropped → conflicts resolve to server version and leave queue; failures stay queued with a visible count.
- Offline shopping delete ignored `baseVersion` → server returns conflict when stale.
- Gallery/media lists capped at first 60 server records on mobile → cursor “Load more” in gallery.
- Legacy scrapbook “Export PDF” was text-only while implying a printable book → relabelled “Export text PDF” (Creative Studio PDF remains the real page-rendered export).
- Personal theme inferred from spouse role (`auto`→rose for wife) → `auto` is neutral Azure Blue for everyone (§8); spec token hexes aligned (secondary/border/elevated/dark-primary-as-pressed/subtle text) with AA contrast still test-enforced.
- Automation Studio mobile builder stub parts and vault file attach remain P2-open below.

## P2 — Medium (open, documented)

- Automation confirmation path bypasses loop/daily/cooldown checks; automation actions don't emit domain events (chained automations silently don't fire; depth always 0 on real path).
- Outbox `processing` rows and `running` executions have no lease expiry/reaper — crash strands work forever. Declared `retryLimit`/`idempotencyWindowHours` unenforced (hardcoded 3 attempts).
- Non-owner spouse can edit (not delete) shared financial records; shared obligations payment guard is dead code. Policy decision needed (collaborative editing vs owner-only) — not changed blindly.
- Grocery confirm overwrites pantry with preview-time quantities (no version check) and totals ignore quantities.
- Document Vault mobile is metadata-only (no attach/view/download); no reauth/encryption (disclosed; high-risk uploads disabled server-side).
- Our Deen dead promises: offline packs manifest-only; no device location/live compass; juz/page API has no mobile UI; shared lesson reflections + shared Zakat drafts are write-only on mobile.
- Creative Studio photo adjustments mostly invisible in RN renderer (no Skia; computed matrix ignored — tint overlays only); undo/redo doesn't schedule server autosave; uploads are whole-file (no chunk/resume/progress).
- Notifications: `show_previews` preference ignored (privacy-safe direction, broken feature); no dead-token pruning; no foreground handler.
- Platform: client never enforces a `paired` gate (server `requireCouple(true)` still protects data); queued pushes for just-unlinked couples may still deliver generic previews; maintenance `ownerId` / celebration `assigneeId` accepted unvalidated (membership-gated impact only).
- Memory film preview is a static slideshow (transitions are labels; video scenes fed to image component).

## P3 — Refinement (open, sampled)

Token drift (702 hex literals in non-art mobile screens, 113 `fontSize:` literals — platform audit), ÷100 display assumptions in finance screens (correct only for the 13 two-decimal currencies), search visibility mislabels (data correctly filtered), legacy null-owner calendar events, dead duplicate `deen` registry, no-op chips in memories/creative, un-gated “Plus” template labels, public OpenAPI/flags enumeration, admin light-only theme not using brand colours, stale theme doc table in `VISUAL_REFINEMENT.md`.

## Verification

After fixes: API 205/205, mobile 56/56, life 49/49, deen 20/20, memories 13/13, creative 29/29;
typecheck clean (mobile/API/life/types/design-tokens/localization/deen); Expo export + admin
`next build` pass. See BUILD_VERIFICATION_REPORT.md.
