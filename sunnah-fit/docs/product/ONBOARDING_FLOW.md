# Adaptive onboarding flow (Phase 3)

Onboarding is configurable and persisted in `packages/personalization/src/onboarding/index.ts` and rendered by `apps/mobile/app/(onboarding)/step/[step].tsx`.

## Flow properties

Each step definition declares: unique ID, title, description, input type, required/optional status, visibility rule/function, validation rules, persistence target, next-step rule text, analytics ID and estimated seconds.

The relevant flow is **recomputed after every answer change**. Typical journey: **14 screens**; **15 screens** when Ramadan/fasting personalization is selected. Estimated duration is calculated from visible steps (`~4–7 minutes` depending on branch). Retention is improved by optional skips, device-locale suggestions and resume support.

## Steps

| # | Step ID | Required | Input pattern | Key fields / behaviour |
| --- | --- | --- | --- | --- |
| 1 | `welcome` | no skip | Photography hero + intro | Headline “Let's build your personal fitness journey.”, supporting text, estimated duration/step count, Continue |
| 2 | `personal_info` | required | Profile form | Preferred first name, age (13–110), country code (suggested from device locale, editable), preferred language, metric/imperial units, optional calculation sex info with explanation; minor-aware copy |
| 3 | `goal` | required | Illustrated selectable cards | 9 goals incl. Lose weight, Build muscle, Maintain weight, Improve strength, Improve endurance, Become more active, Build healthier habits, Maintain fitness in Ramadan, General wellness; optional secondary goals |
| 4 | `measurements` | optional | Interactive rulers | Height selector + weight ruler (metric/imperial), optional target weight only for weight/muscle goals when not minor and not avoiding weight focus; canonical metric storage |
| 5 | `fitness_experience` | optional | Card groups + chips | Experience, current activity (5 levels), preferred training (multi), usual location |
| 6 | `equipment` | optional | Equipment grid | 13 options incl. none/mat/dumbbells/barbells/bands/kettlebell/pull-up bar/bench/treadmill/bike/cable machine/full gym/other; `none` clears incompatible selections |
| 7 | `workout_availability` | optional | Weekly calendar + steppers/chips | Preferred days, workouts/week (1–7), duration 10/15/20/30/45/60/custom (5–240), time of day incl. After Isha/Flexible, flexible schedule toggle |
| 8 | `dietary_preferences` | optional | Chips | Halal/high-protein/vegetarian/vegan/pescatarian/dairy-free/gluten-free/nut-free/low-carb, allergies (`Peanuts, Tree nuts, Dairy, Eggs, Fish, Shellfish, Soy, Wheat, Sesame, Other` + free text), disliked ingredients; allergy sensitivity notice (AI recipes never guaranteed allergen-free) |
| 9 | `cuisine_preferences` | optional | Photo cuisine gallery + chips | 16 cuisines (Arabic, Emirati, Saudi, Lebanese, Egyptian, Turkish, Indian, Pakistani, Sri Lankan, Bangladeshi, Malaysian, Indonesian, Mediterranean, Western, African, International) with local food photography; cooking routine; budget (budget-friendly/moderate/flexible) + optional weekly amount/currency |
| 10 | `islamic_lifestyle` | optional skip | Toggles + optional detail | Prayer-aware scheduling, prayer time display, prayer reminders, Ramadan mode, voluntary fasting, Hijri calendar, Suhoor/Iftar reminders; manual city + calculation method/Asr only shown when prayer features enabled; fasting schedule incl. “I do not currently fast” and “Prefer not to specify” (neutral) |
| 11 | `ramadan_personalization` | conditional optional | Focus cards + chips + day grid | Visible only when Ramadan mode, Ramadan goal or Ramadan fasting selected. Focus (maintain fitness/stay active/strength/meal planning/hydration/habits/daily schedule), preferred movement periods, Suhoor/Iftar reminders, optional non-fasting days 1–30 (no explanation). Regular preferences preserved when disabled |
| 12 | `personal_constraints` | optional skip | Check cards | Limited mobility, exercise restrictions, professional dietary guidance, avoid automated targets, prefer low-impact, avoid weight focus. Minimal data only; no diagnosis/treatment plans |
| 13 | `daily_routine` | optional skip | Time pickers/toggles | Wake/bed time, optional work/study hours, optional meal times, daily step preference, hydration/workout reminders; night-shift/midnight-safe |
| 14 | `notifications` | optional skip | Reminder toggles + permission flow | Meal/workout/hydration/prayer/Ramadan/weekly categories; OS permission only requested after explicit button; shows granted/denied/previously denied/unavailable + open settings; never blocks Continue |
| 15 | `summary` | required | Personalized summary | “<Name>, your journey starts here.” Sections for goal, training schedule, equipment, food/allergies, cuisines, faith/Ramadan, daily routine and reminders with per-section Edit actions; clearly labelled demo targets; optional Premium preview link; CTA “Start my journey” |

## Persistence, branching and resume

- Store: `useAppStore.onboarding` persists `currentStep` (index), `currentStepId`, `data` (including `completedStepIds`/`skippedStepIds`), `flowVersion: 3`, `updatedAt`.
- Each Continue/Skip saves locally immediately, updates analytics and calls `syncOnboardingToApi` (`PATCH /api/v1/onboarding`) for accounts. Offline updates queue in the account-scoped sync queue.
- Changing an earlier answer recalculates the visible flow. If a saved step becomes hidden (e.g. Ramadan step after disabling Ramadan), `resolveOnboardingStepId` resumes at the nearest visible step.
- Summary Edit links navigate to a step with `returnTo=summary`; Save/Back returns to summary without forcing the user through later screens.
- Completion (`Start my journey`): validates required answers, marks completed, applies profile/goals/preferences locally, calls `POST /api/v1/onboarding/complete`, which persists per-step answers and writes all normalized personalization tables. The button has a loading guard and no fake analysis/progress delay.

## Privacy and analytics

- Optional answers can be skipped and any answer exchanged for neutral options; non-fasting is never penalised.
- Sensitive answers never go to analytics; events carry only generic `step_id`, `step_number`, `total_steps`, `skipped`, `entry_point` and are suppressed unless analytics consent is enabled (`privacyPrefs.analytics`, off by default).
- Events: `welcome_viewed`, `onboarding_started`, `onboarding_step_viewed/completed/skipped`, `onboarding_resumed`, `onboarding_completed`, `guest_session_started`, `registration_started/completed`, `authentication_succeeded/failed`, `guest_conversion_started/completed`, `dashboard_first_view`, `subscription_offer_viewed`.
- Step answers remain on device (guest scope) or in the authenticated account's D1 rows; they are never sent to AI providers in Phase 3.

## Phase 2 preservation

The flow reuses the Phase 2 theme tokens, Manrope/Inter typography, emerald/lime palette, photography registry, cards, chips, rulers, time pickers, switches, haptics, reduced-motion progress bar and accessibility roles/labels. The previous 25-step sequence and generic `preparing` step were replaced by the adaptive 14–15 step engine; the old `steps.ts` file remains only for backward reference and is not used by the active screen.
