# Phase 10.1 Readiness Report

**Decision: NOT READY to expand published curriculum volume. READY for platform work.**

## Why not ready for more content

Phase 10's gates work (DB triggers, API publish checks, Studio workflow), but the human reviews
behind them do not exist yet:

1. **Scholarly verification outstanding** for every Qur'an paraphrase in the five published
   courses (30:21, 4:19, 2:228, 42:38, 49:10) and the hadith theme. Publishing Paths 8/12/20 or
   more courses on unverified references would repeat the exact failure the governance prevents.
2. **Professional review outstanding** for intimacy, parenting, difficult-times and safety
   curricula (drafts today). These topics must not publish on editorial approval alone.
3. **No licensed media**: audio/video blocks are transcript-only until narrators/educators are
   contracted and rights recorded.
4. **No device QA**: screenshots, VoiceOver/TalkBack, RTL and two-device sync are all Blocked,
   as they were for Phases 8.2/9.

## Ready to build in 10.1 (engineering, no review dependency)

- Visual lesson/scenario/assessment builders in Academy Studio over the existing typed schema.
- Durable offline outbox for Academy progress + media download manager (pause/resume/Wi-Fi-only).
- Native `daily-lesson` WidgetKit/Glance rendering (snapshot provider already exists).
- Localization pipeline: translate UI copy into the prepared locales; religious translations only
  through verified editions + review.
- Region-verified safety directories (with `last_verified` dates) behind the existing discreet page.
- Correction-journey device test and screenshot programme (shared with 8.2/9 blockers).

## Entry criteria for publishing new paths

For each new path: (1) authored lessons in the typed schema, (2) sources registered,
(3) scholarly review where religious claims appear, (4) professional review where topics require
it, (5) editorial approval, (6) publish through the gate. Drafts listed in
`ACADEMY_CURRICULUM.md` are the queue, in this suggested order: Emotional Intelligence and
Appreciation (general education) before Rights, Intimacy and Safety (review-gated).

## Inherited blockers affecting Academy too

Admin cookie auth (8.2 P1-06), Quran audio credentials (8.2 P1-07), device QA programme.
None are Academy-introduced; all remain open and documented.
