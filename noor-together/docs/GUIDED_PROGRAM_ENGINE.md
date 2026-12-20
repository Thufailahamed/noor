# Guided Program Engine

Definitions: `PROGRAMS` in `packages/academy/src/programs.ts` (18 programs: 7/14/21/30/60/90 days; 13 published),
seeded into `academy_programs`. Seven are published; five are drafts pending review (see
`ACADEMY_CURRICULUM.md`).

## Daily item rotation (`programItemForDay`)

Deterministic cycle over the program's course lessons: lesson → activity → reflection →
shared discussion, repeating. Reflection/discussion days reference the next lesson in sequence.
No randomness, no server cron required: "today" is simply the enrollment's `current_day`.

## Enrollment state machine

`active ⇄ paused → completed | abandoned` in `academy_program_enrollments`
(`completed_days`, `skipped_days` JSON arrays). Actions (`complete_day`, `skip_day`, `pause`,
`resume`, `abandon`) are owner-scoped; completing/skipping advances the day, pause/resume only
flips status. **There are no streaks, penalties, shame reminders or loss mechanics** — skipping
is a first-class, recorded choice, and rescheduling is just continuing later.

Completion requires reaching the final day; completing a program is an educational record and
never marketed as a guarantee of relationship improvement.

## Integration

Program progress surfaces on the Academy dashboard ("Current program") from real enrollment rows.
Shared programs still keep reflections/answers private per user; the shared_discussion day opens
guided conversation prompts, with disclosure always optional.

## Verification

API test "Journey 5": enroll → today is a lesson → complete advances + records day 0 → skip
records day 1 → pause/resume preserve the day → other user 404.
