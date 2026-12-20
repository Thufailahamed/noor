# Phase 1 development checklist

Status: **Phase 1 complete; Phase 2 UI delivered; Phase 3 complete for local implementation/verification**. Checked items were implemented and verified; see [Phase 3 status](docs/product/PHASE_3_STATUS.md) for evidence, external setup requirements and limitations.

## Phase 3 — production authentication, onboarding, profiles & personalization

### 3.1 Repository audit
- [x] Read AGENTS.md, Phase 1/2 docs, auth screens, onboarding routes, Drizzle schemas, Workers API, API client, Zustand stores, SQLite persistence, auth provider and demo flows
- [x] Identified placeholders: email verification/reset 501s, OAuth 501s, demo-only auth, 25-step static onboarding, local demo-only data, no personalization engine

### 3.2–3.3 Authentication architecture & database
- [x] Decided reviewed opaque sessions + Web Crypto PBKDF2 + `jose` JWKS OAuth verification (documented compatibility reasoning vs Better Auth)
- [x] `jose` installed in API; Expo auth/apple/crypto/image-manipulator/file-system packages installed with SDK 58 versions
- [x] Migration `0001_phase3_auth_personalization.sql`: 14 new tables (onboarding answers, measurements, training, equipment, dietary preferences/restrictions, cuisines, schedules, notifications, devices, profile assets, security events, sync operations, deletion requests) + session/profile/preference/Islamic extensions
- [x] Migration applied to fresh D1 (tests) and existing Phase 1 local D1 (25 meals preserved)

### 3.4 Email authentication & delivery
- [x] Email abstraction (`services/email.ts`) with local dev provider + Resend HTTP provider + 6 responsive branded templates
- [x] Sign-up with RHF+Zod, strength meter, toggles, terms/privacy consents; sign-in; sign-out; generic forgot; code reset with session revocation
- [x] 6-digit email verification with HMAC hash, 10-min expiry, 5-attempt limit, single-use invalidation, 60s resend cooldown
- [x] Mobile verify-email, forgot-password, reset-password screens with dev-only code helper

### 3.5–3.9 Guest identity, sessions, routing, Google & Apple
- [x] Secure Expo SecureStore token handling; refresh rotation with single-flight; offline cached restore; startup gating (no auth/dashboard flashes)
- [x] Active sessions API/UI, revoke, sign-out-all; reauth-protected email/password/delete
- [x] Central auth state machine with all required states + routing helper
- [x] Google OAuth mobile (`expo-auth-session` ID token) + server JWKS verification/code exchange/linking; Apple Sign-In mobile nonce + server JWKS verification, relay email & first-auth name handling
- [x] Missing OAuth credentials return documented `501 OAUTH_NOT_CONFIGURED` and setup guides written

### 3.10–3.16 Adaptive onboarding & personalization
- [x] New `@sunnahfit/personalization` package (types, schemas, rules, scheduling, constraints, transformations, tests)
- [x] 14/15-step configurable flow with welcome, personal info, goals, measurements, experience, equipment, availability, diet/allergies, cuisine gallery/budget, optional Islamic, conditional Ramadan, constraints, daily routine, notification permission, summary
- [x] Resume/back/skip/branch recalculation, per-step persistence + `onboarding_answers`, completion applies normalized tables
- [x] Notification permission requested only on explicit action; denied/previously denied handled; categories separate from OS permission
- [x] Premium summary with edit links, honest demo targets and optional premium preview; no fake analysis/preparing step

### 3.17–3.18 Profile management & dashboard personalization
- [x] Profile screen real avatar/name/goal/completion/preferences; edit profile with gallery/camera/crop/replace/remove + unsaved warning
- [x] Private R2 avatar upload/serve/delete validation and cleanup; mobile 512px EXIF-stripped JPEG
- [x] Settings fitness/nutrition/islamic/notifications/privacy/account connected to normalized APIs and offline queue
- [x] Home dashboard personalized name, units, goal, schedule, cuisines, prayer visibility, Ramadan mode, weight/target hiding, empty first-day state, guest banner
- [x] Profile completion/missing fields + account isolation caches

### 3.19–3.22 Offline sync, guest migration, privacy, analytics
- [x] Account-scoped SQLite (`scope`) migration for existing Phase 1 local DB; scoped KV and sync queue; React Query keys include scope and cache clears on account change
- [x] Guest conversion preview/confirmation, server idempotent migration, preserved IDs/timestamps, duplicates skipped, conflict names returned, merge confirmation for existing accounts, offline retry and local transfer only after confirmation
- [x] Consent records/versioning, privacy controls UI, one-time 15-min export, deletion with reauth/R2/DB/cache cleanup + audit/retry, local guest deletion
- [x] Analytics privacy allow-list/scrubbing, default-off consent, funnel events wired via local queue

### 3.23–3.24 Testing & documentation
- [x] `pnpm typecheck` 15/15 projects
- [x] `pnpm lint` 0 errors/warnings
- [x] `pnpm test` all workspace tests incl. 15 new API workerd/D1 tests, 14 personalization tests, 8 new mobile tests (35 mobile total)
- [x] `pnpm build:mobile`, `pnpm build:api`, `pnpm build:admin`
- [x] Required Phase 3 docs created/updated (architecture, setup, testing, schema, endpoints, onboarding, privacy, status) + README/checklist/env examples
- [ ] External live verification: Google OAuth (Google Cloud credentials + dev build)
- [ ] External live verification: Apple Sign-In (Apple Developer account + signed iOS build)
- [ ] External live verification: Resend email delivery (API key + verified domain)
- [ ] Physical device camera/notification permission and profile crop validation
- [ ] Update and re-run Maestro smoke flow for the adaptive onboarding
- [ ] Review production legal/privacy retention and app-store subscription cancellation copy

## 1. Repository & tooling
- [x] Inspect existing repository; preserve unrelated NOOR work; isolate Sunnah Fit in `sunnah-fit/`
- [x] pnpm workspaces + Turborepo + strict TypeScript + ESLint + Prettier + Vitest
- [x] Root scripts (`dev`, `dev:mobile`, `dev:api`, `dev:admin`, `dev:website`, `db:*`, `typecheck`, `lint`, `test`, `build`, `assets:generate`)
- [x] `.env.example`, `.gitignore`, README, AGENTS.md

## 2. Shared packages
- [x] `@sunnahfit/design-tokens` (light/dark/Ramadan, nutrition/semantic colours, spacing, radii, type, elevation, motion, dashboard cards)
- [x] `@sunnahfit/shared` (domain types, catalogs, demo admin data, localization, unit/date/currency utilities)
- [x] `@sunnahfit/validation` (Zod contracts)
- [x] `@sunnahfit/api-client` (typed fetch client)
- [x] `@sunnahfit/config` (metadata, flags, env schema, RBAC)
- [x] `@sunnahfit/nutrition`, `@sunnahfit/fitness`, `@sunnahfit/islamic`
- [x] `@sunnahfit/ai` (interfaces, schemas, prompts, tools, safety, usage, services, mock provider)
- [x] `@sunnahfit/database` (47-table Drizzle schema, migration, seed generator)

## 3. Database & API
- [x] Drizzle schema modules with PKs/FKs/indexes/unique constraints/UTC timestamps/local dates/integer money
- [x] Initial migration generated and applied to fresh local D1
- [x] Dynamic fictional seed (demo user, 7-day meals/hydration, 30-day weight, 7-day activity/sleep, workouts/PRs, fasting, notifications, coach, achievements)
- [x] Hono API base `/api/v1`, all required route prefixes mounted
- [x] Health, demo auth, register/login/logout/session, profile, onboarding, goals, settings, dashboard, foods, meals, nutrition, hydration, recipes, meal-plans, exercises, workouts, workout sessions, progress, weight, prayer, fasting, Ramadan, coach, AI, subscriptions, notifications, achievements
- [x] Request id, structured safe logging, env validation, CORS allowlist, body limit, rate limiting, central error handling, pagination, typed unavailable responses
- [x] Ownership checks + production demo-auth block
- [x] 25 API integration tests in workerd + D1

## 4. Mobile foundation
- [x] Expo SDK 58 + Expo Router + strict TS + Reanimated + Gesture Handler + NativeWind + Skia + SVG + Zustand + TanStack Query + RHF + Zod + SQLite + SecureStore + Image + Linear Gradient + Haptics + Notifications + Camera + Localization + Lucide
- [x] Configurable bundle id (`com.synapx.sunnahfit`), native splash config, generated original icon/splash/adaptive assets
- [x] ThemeProvider (light/dark/system/Ramadan), typography, spacing, radii, shadows, reduced motion, dynamic type, RTL prep
- [x] Original brand mark, illustrations, coach avatars, achievement badges
- [x] Repository interfaces (local/remote/fixture) + SQLite persistence + sync queue design + SecureStore token handling
- [x] Toast provider, app store persistence, workout store persistence

## 5. Component library & navigation
- [x] Foundation components (AppScreen, AppHeader, AppText, AppIcon, AppImage, AppButton, IconButton, FAB, AppCard, SectionHeader, Divider, AppAvatar, Badge, Chip, StatusPill)
- [x] Form components (TextInput, PasswordInput, SearchInput, NumberInput, SelectInput, DatePicker, TimePicker, ToggleSwitch, Checkbox, RadioGroup, SegmentedControl, Slider, Stepper, UnitSelector, WeightRuler, HeightSelector)
- [x] Feedback/overlay components (BottomSheet, ConfirmationModal, AlertDialog, Toast, Snackbar, LoadingSpinner, SkeletonLoader, EmptyState, ErrorState, OfflineBanner, PremiumGate, FullScreenLoader, PermissionRequestCard)
- [x] Charts (CircularProgressRing, AnimatedCalorieRing Skia, MacroProgressBar, NutritionBreakdown, HydrationProgress, WeeklyBarChart, LineChart, ActivityHeatmap, ProgressComparison, AnimatedNumber, GoalProgressCard)
- [x] Domain cards (DateStrip, MealCard, FoodItem, WorkoutCard, ExerciseCard, PrayerTimeCard, FastingCountdownCard, RamadanDayCard, AICoachCard, DailySummaryCard, StreakCard, AchievementCard, SubscriptionCard, RecommendationCard)
- [x] Custom 5-destination PremiumTabBar with raised Scan action + CoachQuickButton
- [x] Development-only Design System showcase

## 6. Mobile screens & flows
- [x] Splash, Welcome, 3 optional intro slides
- [x] Sign in, Create account, Forgot/Reset/Verify, OAuth upcoming explanations, demo account flow
- [x] 25-step onboarding with persistence, skip, branching, rulers/cards/chips, preparation, summary
- [x] Home dashboard with all cards, quick actions, hydration, date strip, customization
- [x] Nutrition timeline/search/serving/food detail/water/recent/favourites/history/report/create-food/meal-planner/shopping-list/previews
- [x] Scanner camera flow + sample analysis + edit/portion/add/confirm
- [x] Fitness programs/details/library/exercise/muscle groups/filters/active player/completion/history/saved/builder/records
- [x] Ramadan overview/meal planner/Suhoor/Iftar/workouts/calendar/history/preferences/progress/Eid
- [x] Fasting hub/history/preferences
- [x] AI coach with 4 personalities, structured cards, confirmation, demo labelling
- [x] Progress periods/weight logging/charts/consistency/hydration/steps/sleep/records/reports/measurement-photo previews
- [x] Challenges + achievements
- [x] Profile + edit
- [x] Settings (all sections, persisted preferences, export, delete, dev tools)
- [x] Subscription paywall with no fake purchases + dev-only simulated membership
- [x] Notifications, Prayer, Legal docs

## 7. Admin & website
- [x] Admin Next.js app with 19 routes, server-side signed session + RBAC, collapsible sidebar, light/dark, charts, searchable/filterable tables via TanStack Query, demo data
- [x] Website Next.js app with 11 routes, premium responsive design, product previews, honest statuses, pricing, FAQ, contact form, legal pages, SEO/OG/sitemap/robots

## 8. Testing & QA
- [x] Unit tests: nutrition, fitness, islamic, shared, validation, api-client, config, ai, mobile services/persistence/dashboard (80 package + 26 mobile)
- [x] API integration tests (25)
- [x] Typecheck all 14 projects
- [x] Lint 0 errors
- [x] Mobile iOS + Android export bundle
- [x] Admin build
- [x] Website build
- [x] Local D1 migration + seed + API startup curl verification
- [x] Native iOS Release simulator build + visual review of key flows (iPhone 17 Pro, iOS 26.5; light and Ramadan themes)
- [x] Maestro E2E smoke executed successfully (welcome → demo sign-in → onboarding → dashboard → hydration → cold-restart persistence)
- [x] HTTP smoke for website routes (11 pages + sitemap/robots = 200) and admin unauthenticated server-side gate
- [ ] Physical device, Android emulator, small/large screen matrix and real camera/Skia/notifications validation (recommended before release)
- [ ] Full browser visual/accessibility audit of admin and website (recommended before release)

## 9. Documentation
- [x] README, AGENTS.md, checklist
- [x] docs/architecture/{OVERVIEW,MOBILE,BACKEND,OFFLINE_SYNC,AI_SERVICES}.md
- [x] docs/database/SCHEMA.md
- [x] docs/api/ENDPOINTS.md
- [x] docs/design/DESIGN_SYSTEM.md
- [x] docs/product/{FEATURES,ROADMAP,PHASE_1_STATUS}.md
- [x] docs/development/{SETUP,ENVIRONMENT,TESTING}.md
