# Intelligent Life Mobile Guide

33 new Phase 8.1 screens are live in the Journey `future` module:
`planner`, `find-time`, `morning-briefing`, `evening-review`, `quick-capture`, `automation`, `autopilot`, `grocery-assistant`, `meal-recommendations`, `leftovers`, `financial-dashboard`, `forecast`, `future-simulator`, `calculators`, `savings-visual`, `projects`, `project`, `moving-home`, `renovation`, `celebrations`, `celebration`, `gifts`, `emergency`, `family-organizer`, `templates`, `inbox`, `search`, `recommendations`, `weekly-review`, `annual-planning`, `plan-together`, `command-center`, `room-v2`.

Each screen is in `manifest.future` with `live: true` and `couple: 'space'`, has English title/intro copy, maps to a feature ID in `packages/types/src/features.ts`, and uses typed API client methods. Shared UI primitives (`Screen`, `LifeHero`, `LifeCard`, `LifeSection`, `Pill`, `ProgressBar`, `TextField`, `Select`, `Toggle`, `Chip`, `Button`) keep visual consistency with Phase 8. Screens show explicit privacy notices, disclaimers and honest limitations.

No native device/simulator QA or fresh screenshots were captured; Expo export (iOS+Android) succeeded and mobile tests/typechecks pass. Existing Phase 8 screen constraints (20 planning-room objects, Phase 8 palette/copy checks) remain intact.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
