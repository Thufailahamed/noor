# Phase 1 implementation status

Last updated: December 2026. This document is the authoritative distinction between what works, what is a demonstration, what is UI-only and what is pending. It reflects executed checks only.

## Fully implemented foundations

| Area | Status | Notes |
| --- | --- | --- |
| Monorepo | ✅ | pnpm 11.21.0 workspaces + Turborepo 2, strict TS 6, ESLint 10, Prettier, 10 packages + 4 apps |
| Database | ✅ | 47 Drizzle tables, migration `0000_wakeful_shatterstar.sql`; fresh local D1 migrate + seed executed successfully |
| Seed data | ✅ | Fictional dynamic seed builder; demo dashboard matches 1340 kcal / 860 remaining / P87 C158 F42 / 1250 ml / 320 activity / 78.4 kg |
| API | ✅ | Hono 5 on Wrangler; all listed route prefixes mounted; core endpoints working; 25/25 integration tests passing in workerd + D1 |
| API security | ✅ | Opaque hashed sessions, PBKDF2, ownership scoping, production demo-auth block, CORS allowlist, rate limits, safe logs, validation envelope |
| Auth API | ✅ / demo | Demo session, email register/login/logout/session work; OAuth/email delivery return typed 501 |
| Mobile design system | ✅ | Semantic light/dark/Ramadan tokens, Manrope/Inter, original brand/illustrations, 60+ reusable components, dev-only showcase |
| Mobile navigation | ✅ | Custom 5-destination tab bar with raised Scan action; hidden on full-screen/auth/onboarding; deep routes exist for all planned areas |
| Mobile build | ✅ | `expo export --platform ios --platform android` bundled 4,771 modules successfully |
| Admin dashboard | ✅ | Next.js 16 build + typecheck pass; 19 routes; server-side session/RBAC; demonstration data |
| Marketing website | ✅ | Next.js 16 build + typecheck pass; 11 routes; SEO metadata, sitemap, robots, OG image; contact form prepares mailto only |
| Documentation | ✅ | README, AGENTS, 14 docs, checklist |

## Functional local features (mobile)

- Demo account sign-in offline; local email sign-in against running API; sign out; local account deletion; data export via Share sheet.
- 25-step onboarding with per-step persistence, skip optional, conditional branching, preparation, summary, demo targets; restart onboarding from dev tools.
- Home dashboard: all cards, quick actions, animated Skia ring, hydration +250/custom, date strip swipe/jump, dashboard hide/reorder/reset, coach shortcut, notifications badge.
- Nutrition: food search/category filter, serving/quantity, add/delete meal, timeline, water, recent, favourites, 30-day history, 7-day report, custom food creation, meal planner/shopping previews.
- Scanner: camera permission handling, capture, gallery, flash, modes, text description, sample analysis, portion scaling, remove/add foods, confirm to diary.
- Fitness: programs/details, exercise library/details, muscle groups, filters, active workout player with persisted session/timestamps, pause/resume, rest timer, skip/replace, finish + summary, history, saved, custom builder, PRs.
- Ramadan: mode toggle/theme adaptation, overview, countdown, Suhoor/Iftar logging, meal planner preview, workouts, calendar, history, preferences, progress, Eid summary; general fasting hub/check-in/history/preferences.
- Coach: four personalities, persisted conversation, suggested questions, typing, structured cards, confirmation dialog, Suhoor demo logging.
- Progress: periods, weight logging + charts, nutrition/protein history, consistency, workouts, hydration, steps, sleep, records, weekly report, monthly preview, achievements.
- Challenges: streak, daily mark-complete persistence, weekly/monthly/Ramadan progress, badges, activity history.
- Profile edit, settings (theme/units/language coming-soon, fitness, nutrition, Islamic, appearance, notifications permission on demand, privacy toggles, export, delete, subscription, support/FAQ, legal).
- Subscription paywall: plan selection/animation, savings calc, benefits, comparison, renewal/trial/demo price notices, no fake purchase; dev simulated membership only.
- Developer tools (dev builds only): reset demo data, theme, Ramadan, simulated membership, empty states, network errors, offline banner, restart onboarding, design system showcase.

## Clearly labelled local demonstrations

- All seeded nutrition values (foods, meals, suggestions) are estimates/demonstration data; no verified records exist yet.
- Scanner recognition is sample data (Chicken biryani + Cucumber raita), never real AI recognition; no photo upload.
- AI Coach mobile replies are deterministic local demonstrations; API uses mock provider; no external AI calls.
- Prayer times, Hijri dates, fasting times/calendar are sample information (`isSample: true`).
- Nutrition targets are demonstration values (2200 kcal, 150P/250C/67F, 2.5L water), not personalised prescriptions.
- Weight/activity/sleep/workout history are fictional seeded data relative to today.
- Monthly report, comparison, measurements/photos, recipe builder, saved meals, meal planner/shopping list are previews.

## UI-only / preview destinations

- `/nutrition/create-recipe`, `/nutrition/saved-meals` — polished Phase 2 previews.
- `/progress/measurements`, `/progress/photos` — privacy-first Phase 2 previews (no photo capture/upload).
- `/progress/compare` — sample comparison, no user photos.
- `/progress/monthly-report` — gated Premium preview with demo data.
- `/nutrition/meal-planner` and `/nutrition/shopping-list` — static demonstration frameworks, local-only checkboxes.
- Settings subscription manage/restore — typed unavailable explanations.

## Pending integrations (explicitly not connected)

| Integration | Phase 1 behaviour |
| --- | --- |
| Gemini / alternative AI providers | Mock provider only; no paid keys; server-side interfaces ready |
| Real food recognition / barcode / label OCR | Sample analysis only |
| RevenueCat / App Store / Google Play | Plans shown; select/restore return 501; local dev simulation only |
| Apple HealthKit / Android Health Connect | Not requested; no packages/permissions |
| PostHog / Sentry | Not connected; flags false; privacy preferences stored |
| Nutrition / barcode databases | Seeded fictional catalog only |
| Accurate prayer calculation / location / moon sighting | Sample schedule + sample Hijri/fasting; no location permission |
| Email delivery (verify/reset/support) | Reset/verify return 501; support address is placeholder |
| Push notifications | Permission can be requested on user toggle; no delivery/scheduling |
| Google / Apple OAuth | 501 OAUTH_NOT_CONFIGURED |
| Cloudflare R2 media uploads / photos | Binding prepared; no uploads |
| Background sync flush | Queue design + pure tests; not auto-flushing in UI |

## Checks executed and results

| Check | Result |
| --- | --- |
| `pnpm install` | ✅ completed (pnpm 11.21.0) |
| `pnpm db:migrate:local` | ✅ 1 migration, 115 commands executed on fresh local D1 |
| `pnpm db:seed:local` | ✅ generated + applied seed SQL |
| API startup (`wrangler dev --port 8787`) | ✅ health `ok`, demo token 64 chars, dashboard 1340/860/1250/workout/weekly 7 |
| `pnpm typecheck` | ✅ 14/14 workspace projects |
| `pnpm lint` | ✅ 0 errors, 0 warnings |
| `pnpm test` | ✅ 11/11 tasks, **132 tests** (API 25, mobile 27, packages 80) |
| `pnpm --filter @sunnahfit/mobile build` | ✅ iOS + Android Hermes bundles exported (dist; 4,772 iOS / 4,770 Android modules) |
| `pnpm --filter @sunnahfit/admin build` | ✅ 19 routes compiled |
| `pnpm --filter @sunnahfit/website build` | ✅ 11 routes compiled |
| `pnpm --filter @sunnahfit/api build` | ✅ `wrangler deploy --dry-run --outdir dist` succeeded |
| `pnpm build` (full Turborepo run) | ✅ 4/4 build tasks successful (mobile export, API dry-run, admin, website) |
| Native iOS simulator build | ✅ Expo prebuild + `pod install` + `expo run:ios --device "iPhone 17 Pro" --configuration Release --no-bundler` succeeded (0 errors, 4 warnings) and launched on iOS 26.5 simulator |
| Maestro E2E smoke | ✅ `maestro test apps/mobile/.maestro/smoke.yaml` passed on iPhone 17 Pro (iOS 26.5): welcome → intro → demo sign-in → 25-step onboarding → dashboard → add 250 ml water → cold restart with onboarding completion and 1.5 L hydration persisted |
| Simulator walkthroughs | ✅ Ad hoc Maestro flows (not committed) verified nutrition add-food totals (1,340 → 1,940 kcal), coach Suhoor card + confirmation, scanner sample analysis, active workout complete set + rest timer + finish/save, profile → settings → subscription preview dialog, Ramadan mode toggle + themed home + hub + Suhoor screen; screenshots reviewed in light and Ramadan themes |
| Web HTTP smoke | ✅ all 11 website routes + sitemap/robots returned 200; admin `/`, `/login`, `/users` returned 200 and unauthenticated admin pages showed the server-side “Administrative access required” gate |

## Known limitations

- Visual QA was performed on an iPhone 17 Pro (iOS 26.5) simulator in light and Ramadan themes for key screens, and the committed Maestro smoke flow passed including cold-restart persistence. Physical devices, Android emulator, small/large screen matrix, dynamic-type extremes, real camera capture, Skia performance and notification delivery were not tested.
- Maestro coverage in the repository is the single smoke flow. Exploratory key-flow walkthroughs (nutrition, coach, scanner, active workout, settings/subscription, Ramadan) were ad hoc and are not committed or wired into CI.
- No mobile component tests (React Native Testing Library) were configured; pure logic/services and API integration are covered by Vitest.
- `expo export` bundles all font weights from the Google Fonts package root (59 assets) — can be trimmed in Phase 2 by importing specific font subpaths.
- Native iOS/Android projects are not committed (`ios/` and `android/` are gitignored). The generated iOS project built and ran in Release mode on the simulator; an Android native build was not run (Android Hermes export succeeded). Camera capture requires a physical device; simulator uses the sample image/gallery path.
- API `workout-sessions` list returns sessions with sets but without exercise metadata; mobile uses its local repository for active workouts/history.
- `RemoteRepository` is implemented for future sync but not exercised by UI; local `saveFastingLog` deduplicates by date/type in JS.
- Sync queue is not auto-flushed; no conflict reconciliation against remote yet.
- Coach conversation persistence on API exists, but mobile uses local conversation provider offline.
- Admin/website were verified by typechecks, production builds and HTTP smoke only; no browser visual, keyboard or accessibility audit has been performed yet.
- Support email is a placeholder (`support@synapx.example`); website contact form uses `mailto` with no backend.
- Local D1 default dashboard date uses server UTC; mobile always passes local dates. API consumers should pass `localDate` for non-UTC users.
- No production credentials, deployments, paid services, real user data or store submissions were created.

## Upcoming phases

See [ROADMAP.md](ROADMAP.md). Phase 2 priorities: real server-side AI provider(s), accurate prayer engine, store billing with server validation, health platform integrations, verified nutrition data, meal/recipe/grocery workflows, adaptive training, private progress photos, automatic offline sync, auth hardening and localized content.
