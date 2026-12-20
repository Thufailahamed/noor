# Roadmap — Revised after Phase 10.2 (2026-12-19)

**Scope decision:** generative AI is removed from the current roadmap. The previously planned
Phase 11 (AI Relationship Companion) and Phase 11.1 (Advanced AI Experiences) are cancelled. No
generative AI, LLM inference, AI counselling, runtime lesson generation, AI spouse impersonation
or private-content analysis is implemented or planned. The Academy uses authored content,
deterministic engines and local rendering only. Next work is commercial monetization, not AI.

## Current plan (authoritative)

| Phase | Scope | Status |
| --- | --- | --- |
| 10.2 | **Academy Mastery**: audit/fix privacy/security/integrity defects, narrative validation/coverage/replay, content/source corrections, workshop vertical slice, onboarding, theme-aware covers/UI/accessibility, functional Academy Studio workflows, machine-readable content validation, docs. | **Implemented locally in this phase**; engineering verified; content/device/commercial gates blocked (see `PHASE_10_2_IMPLEMENTATION_REPORT.md`, `PHASE_11_READINESS_REPORT.md`) |
| 10.3 | **Complete Curriculum & Editorial UI Refresh** (implemented locally in follow-up): authored the remaining 15 courses so all 20 paths have complete content — 20 courses / 170 authored lessons (15 published / 5 review-gated drafts, 130 published / 40 draft lessons); 26 scenarios, 40 daily lessons, 18 programs, 23 worksheets; path-theme design system (20 palettes, 19-motif original covers) and home-quality editorial UI (heroes, cards, carousels, course/lesson redesign). Verified by 39 domain, 14 DB, 252 API, 64 mobile tests + builds/validation. Remaining gates unchanged: external scholarly/professional review, 16 story drafts + 1 workshop draft, media licences/art plates, device QA/screenshots, offline cache, localization, admin auth. |
| 11 | **Commercial Monetization and Subscription Infrastructure** (not started) | Entitlement mapping foundation exists; pricing/store/subscription infrastructure to be built/tested behind gates; do not paywall safety/export; no AI |
| 11.1 | **Premium Store, Virtual Economy and Retention** (not started) | Premium catalog/store/economy/retention experiences using existing entitlement + virtual home/rewards foundations |
| 12 | **Comprehensive Production Testing, Security and Performance** | Must include external scholarly/professional review, device/simulator QA, two-device/offline/soak/load/perf, external security/privacy audit, localization/accessibility verification |
| 12.1 | **Final Premium UI/UX Refinement** | Device-informed polish across Academy and app after QA findings |
| 13 | **Production Deployment and App Store Readiness** | Store assets/metadata, privacy disclosures, credentials/infrastructure, admin auth hardening, release checklist |
| 14 | **Commercial Launch, Marketing and Growth** | Launch, growth, analytics/monetization iteration after release gates clear |

## Gates before any production/commercial claim

1. Qualified Qur’an/hadith scholarly verification of every published religious reference
   (currently paraphrases labelled `verification_pending`; see `ACADEMY_EXTERNAL_REVIEW_QUEUE.md`).
2. Qualified professional review of the safety-awareness lesson and unpublished sensitive paths
   (safety/intimacy/parenting/difficult times).
3. Finish/review 16 draft stories + draft workshop; no placeholder content published.
4. Licensed narration/audio/video and hand-drawn illustration plates (currently procedural SVG;
   transcript-first media blocks only).
5. Device/simulator QA: screenshots, VoiceOver/TalkBack/RTL/large text, two physical devices,
   airplane-mode offline testing, performance/FPS/memory/battery profiling.
6. Durable offline content cache + outbox (currently metadata ledger + retry only).
7. Human-reviewed localization for the 10 prepared locales; no machine-translated religious or
   sensitive content.
8. External privacy/security audit; replace admin `sessionStorage` tokens with httpOnly cookies;
   do not claim E2EE; verify regional safety directories before listing.
9. Complete Studio visual builders/live preview and workshop authoring/correction workflow.
10. Phase 11+ implementation and its own verification before any live payment claim.

## Prior phase history (implemented locally, not production ready)

| Phase | Scope |
| --- | --- |
| 1–3.1 | Foundation, shared home, living world (earlier local work; device/data gates documented in earlier reports) |
| 4–4.1 | Connect, daily questions, moods, letters/studio, Together Time, long-distance, recap, inbox, rituals, journeys, shared preferences |
| 5–5.1 | Couples gaming platform and advanced games |
| 6–6.1 | Our Deen and Our Deen V2 (Quran reader, salah, duas, dhikr, Ramadan, Hajj/Umrah, content studio, privacy; human review/device/audio gates) |
| 7–7.1 | Our Memories, Creative Studio, Memory Films/Keepsakes (native MP4 renderer/device gates) |
| 8–8.1 | Our Life and Intelligent Life (device/security/translation/provider gates) |
| 8.2 | Quality audit with P0/P1 fixes; Phase 9 gate remained NOT READY |
| 9–9.1 | Native widgets (7 kinds implemented, other kinds planned); AI companion deferred/cancelled in current roadmap; device QA gates |
| 10 | NOOR Academy foundations: Learning Engine, 5 courses/50 lessons, 20 scenarios, daily lessons, programs, worksheets, journal, Learn Together, certificates, Studio gates, privacy/safety |
| 10.1 | Immersive Academy: narrative engine, 4 published + 16 draft stories, 12 simulations, Skills Lab, Life/Finance/Family labs, 6 couples/12 characters, 20 environments, procedural animation |
| 10.2 | **Academy Mastery (this phase)** — see top row/report |

## Known blockers summary

Every phase remains "implemented locally, not production ready". Inherited blockers (qualified
reviews, licensed media, device QA/screenshots, admin cookie auth, localization, offline
downloads, external security review, cost/load telemetry) are unchanged and documented per phase.
No skill or AI dependency is to be added to the Academy serving path.
