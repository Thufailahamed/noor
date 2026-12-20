# Couples Workshop Test Report — Our Shared Vision (Phase 10.2)

## Implemented end-to-end

- Domain: `WORKSHOPS` (published `our-shared-vision` 8 steps; draft `money-conversation-reset`),
  `validateWorkshopDefinition` enforces objectives, assets, sources, unique steps, private
  reflection must be private, intro/summary cannot be shared, published requires approved
  review/cover, published needs private prep + explicit share step.
- Database migration `0030_academy_mastery.sql`: `academy_workshops` (publish-gate triggers),
  `academy_workshop_runs` (couple-scoped, revision, current step, status), participants
  (host/guest join and completion timestamps), responses (owner-scoped, unique per run/user/
  step, visibility private/shared check), `academy_immersive_reviews`.
- Seed regenerated from domain (`immersive_content.sql`, 145 KB) with workshop rows, covers
  and 12 character sheet assets. Database suite 14 tests pass including workshop gate/private
  response defaults/uniqueness.
- API (`/academy/workshops*` + admin validation): list/detail published only, start (requires
  paired space, one open run per workshop), get run, save response, action state machine;
  couple-scoped manual 404 for outsider/re-paired ex; unlink cancels open runs.
- Mobile: `/learn/workshops` list (published only, status/continue/invite), `/learn/workshop?key=`
  detail (objectives, step privacy, invite), `/learn/workshop?id=` run (step navigation, private
  response, Save private vs Save & share only on explicit steps, partner shared box, honest
  empty-share copy, waiting for acceptance, pause/resume/leave, per-spouse completion, completed
  summary with explicit link to Our Life dream board, no automatic creation).

## Test coverage (API `academy-mastery.test.ts`, 4 tests / ~50 assertions)

- Published-only listing/404 draft; unpaired start 403; duplicate open run 409.
- Host cannot accept (403); missing revision 400; guest accept 200; private response cannot be
  shared (422); private text never appears in spouse response; explicit shared response visible;
  unshare revokes immediately; spouse private prep never visible to host.
- Revision-gated advance (step 0→1, stale 409); pause/resume; per-participant completion (run
  active until both complete, then `completed`); outsider couple 404; guest leave cancels and
  clears joined; unlink cancels run and ex access fails.
- Studio: list workshop definitions and validate valid published definition via admin endpoint.

## Known gaps / not claimed

- No counselling/therapy claim; workshop is reflective education.
- No physical two-device visual test; synchronization is server-authoritative with optimistic
  UI refresh via query invalidation (no background polling).
- New workshop authoring/review/publish through Studio UI is not built; catalog definitions are
  seeded/versioned data and validated/read in Studio. Draft workshop has only 2 steps.
- No local draft autosave for workshop response text before pressing Save (explicit save only).
