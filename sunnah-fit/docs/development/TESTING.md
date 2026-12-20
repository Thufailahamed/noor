# Testing and verification

## Automated test suites

Run from `sunnah-fit/`:

```bash
pnpm test          # all workspaces via Turborepo (11 tasks)
pnpm typecheck     # 14 workspace projects
pnpm lint          # ESLint 10
```

### Test inventory (132 tests)

| Suite | Tests | Covers |
| --- | --- | --- |
| `packages/nutrition` | 12 | per-100g scaling, serving/quantity scaling, aggregation, daily nutrition, remaining/over target, macro energy shares, hydration sum/progress/idempotency, weight upsert/stats, nutrition consistency |
| `packages/fitness` | 16 | session creation, set completion, rep parsing, volume, next exercise, replace exercise, complete session summary, rest timer background accuracy, elapsed time with pauses/backgrounding, one-rep max, PR detection, workout filters, streaks, weekly count |
| `packages/islamic` | 10 | sample prayer schedule, next prayer before/after day, minutes until prayer, async provider, fasting clock (before dawn/during day/after iftar), Ramadan overview, Ramadan mode toggle purity, sample calendar rest days, calendar from logs + summary |
| `packages/shared` | 13 | kg/lb, cm/ft-in, ml/oz, km/mi round trips, formatting, local ISO dates, calendar diffs, week starts, week summary, HH:mm parsing, fasting progress, currency formatting, Hijri date, English fallback + RTL metadata |
| `packages/validation` | 6 | registration/email normalisation, meal schema, nested preferences patch, onboarding, weight/fasting/workout inputs, custom foods |
| `packages/api-client` | 5 | envelope unwrapping, bearer token, query serialization, typed errors, network error, JSON POST |
| `packages/config` | 5 | production demo-auth block, env parsing defaults, Phase 1 flags off, admin roles/permissions scoping |
| `packages/ai` | 13 | safety guardrails (medical/restriction/religious), redaction, mock Suhoor card + all structured card kinds, food recognition sample, meal/workout plan schemas, blocked usage, rate limits, sample analysis, micro-USD cost/summary |
| `apps/api` | 25 | Full D1/workerd integration: health, auth, session/logout, production demo block, 501 flows, profile/onboarding/goals/settings, exact seeded dashboard totals, food search, meal CRUD + nutrition aggregate + validation, hydration, recipes/meal-plans, exercises/workouts/programs, workout session + PR, weight upsert + progress, prayer/fasting/Ramadan sample flags, coach cards + safety + usage, sample AI analysis, subscription 501s, notifications/achievements, user data isolation, unified 404 envelope |
| `apps/mobile` | 27 | persistence defaults/round-trip/corruption/onboarding completion/dashboard layout/serialized async write queue, dev-tools + production isolation, sync queue (ids, backoff, dedupe, conflicts, flush offline/failure/idempotency), subscription preview service (no fake purchase, dev-only simulation, savings), scanner sample scaling/meal input, local coach structured replies, dashboard aggregation exact totals/empty/Ramadan/workout completion/weekly consistency |

`packages/design-tokens` has no unit tests (`vitest run --passWithNoTests`). `packages/database` is exercised through API tests, migrations, seed and typecheck.

### API integration environment

`apps/api/vitest.config.ts` uses `@cloudflare/vitest-plugin` to run tests inside workerd with real local D1 bindings. `test/setup.ts` applies `readD1Migrations` and executes generated seed SQL. Tests use unique client IPs to avoid rate-limit collisions and explicit future dates (`2099-*`) for mutation tests so seeded dashboard totals remain stable.

## Checks executed in this environment (December 2026)

| Command / check | Result |
| --- | --- |
| `pnpm install` | ✅ pnpm 11.21.0 |
| `pnpm db:migrate:local` | ✅ 1 migration, 115 commands applied to fresh local D1 |
| `pnpm db:seed:local` | ✅ seed generated and executed |
| `wrangler dev --port 8787` + curl | ✅ `/api/v1/health` ok; demo token issued (64 chars); `/api/v1/dashboard` returned calories 1340, remaining 860, hydration 1250, workout `workout_full_body_foundation`, weekly 7 |
| `pnpm typecheck` | ✅ 14/14 tasks |
| `pnpm lint` | ✅ 0 errors, 0 warnings |
| `pnpm test` | ✅ 11/11 tasks, **132 tests** passed (API 25, mobile 27, packages 80) |
| `pnpm build` (full Turborepo run) | ✅ 4/4 tasks (mobile iOS+Android export, API dry-run, admin, website) |
| `pnpm --filter @sunnahfit/mobile build` | ✅ `expo export --platform ios --platform android` — 4,772 modules (iOS) / 4,770 (Android), Hermes bundles generated |
| `pnpm --filter @sunnahfit/api build` | ✅ `wrangler deploy --dry-run --outdir dist` |
| `pnpm --filter @sunnahfit/admin build` | ✅ Next.js 16.5.3, 19 routes |
| `pnpm --filter @sunnahfit/website build` | ✅ Next.js 16.5.3, 11 routes |
| Native iOS simulator build | ✅ `npx expo prebuild --platform ios --no-install`, `pod install`, then `npx expo run:ios --device "iPhone 17 Pro" --configuration Release --no-bundler` — Build Succeeded (0 errors, 4 warnings), installed and launched on iPhone 17 Pro (iOS 26.5) simulator |
| Maestro E2E smoke | ✅ `maestro test apps/mobile/.maestro/smoke.yaml` (Maestro CLI 2.14.0) on iPhone 17 Pro iOS 26.5: welcome → intro → demo sign-in → 25-step onboarding (skip optional + select goal/activity/location) → dashboard greeting → add 250 ml water (1.5 L) → cold restart → greeting and 1.5 L hydration persisted |
| Ad hoc simulator walkthroughs | ✅ Manually scripted Maestro flows (not committed) verified: nutrition food search → Chicken biryani added (1,340 → 1,940 kcal; remaining 860 → 260), AI coach Suhoor card + confirmation dialog (cancelled), scanner sample analysis, active workout (complete set, rest timer, finish & save, completion summary), profile → settings → premium preview → “Store purchases aren’t connected yet” dialog, Ramadan mode toggle → Ramadan theme home → Ramadan hub → Suhoor screen. Screenshots reviewed on iPhone 17 Pro simulator in light and Ramadan themes. |
| Web HTTP smoke | ✅ `next start` for both web apps: all 11 website routes + `/sitemap.xml` + `/robots.txt` returned 200; admin `/`, `/login`, `/users` returned 200 and unauthenticated `/` and `/users` contained the server-side “Administrative access required” gate |

### Native iOS build and Maestro notes

- `apps/mobile/ios/` is generated by Expo prebuild and gitignored; it is not committed. The Release simulator build bundles JS into the app, so JS changes require rebuilding (`npx expo run:ios ...`) or using the Expo dev server.
- The simulator has no physical camera; the scanner permission card’s **Use sample image** path was used for the sample analysis walkthrough. Real camera capture needs a physical device.
- The Maestro flow uses accessibility labels/text. Some scroll actions need `centerElement: true` so the fixed tab bar does not intercept taps on content scrolled underneath it.
- In this environment Maestro 2.14.0 initially hung while detecting a slow `flutter --version` for analytics. Masking `flutter` with a fast stub on `PATH` (or removing Flutter from `PATH`) resolved it; this is unrelated to the app.
- The ad hoc walkthroughs above are evidence of manual simulator QA, not a committed automated suite beyond the smoke flow.

## Manual verification still recommended

The following were **not** executed here and should be done before release:

1. **Physical device, Android emulator and screen-size matrix:** small (iPhone SE), large (Pro Max / tablet), Android devices; real camera capture, Skia rendering/performance, notification permission flow, keyboard overlap, dynamic-type extremes and safe areas.
2. **Broader E2E coverage in CI/device farm:** extend the committed Maestro smoke flow with nutrition logging, scanner sample flow, active workout completion, settings persistence, subscription preview dialog and Ramadan mode.
3. **Browser visual and accessibility audit** of admin and website: keyboard navigation, focus states, contrast, responsive tables, mobile menu, reduced motion, screen-reader labels. HTTP smoke already passed.
4. **Production configuration review** (D1/KV/R2 IDs, secrets, admin proxy, email/billing/AI integrations when added).

## Test design notes

- Tests avoid importing React Native native modules; mobile tests target pure services (`persistence`, serial queue, `devTools`, `syncQueue`, `subscriptionService`, `scannerService`, `coachService`, `dashboardService`, fixtures).
- API tests verify both behavior and isolation; production demo-auth blocking is tested by overriding env with a Proxy passed to `app.request`.
- Do not weaken tests to hide real defects; if behavior changes intentionally, update tests and docs together.
