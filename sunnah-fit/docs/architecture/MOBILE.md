# Mobile architecture

`apps/mobile` is an Expo SDK 58 / React Native 0.88 application using Expo Router, strict TypeScript and a local-first data layer.

## Directory structure

```text
apps/mobile/
├── app/                     Expo Router routes (file-based)
│   ├── _layout.tsx          Root providers, fonts, splash, repository init
│   ├── index.tsx            Animated in-app splash + state-based redirect
│   ├── (auth)/              welcome, intro, sign-in, sign-up, forgot/reset/verify
│   ├── (onboarding)/        step/[step].tsx (25-step flow)
│   ├── (tabs)/              _layout (custom tab bar), home, nutrition, fitness, progress
│   ├── dashboard/           customize
│   ├── nutrition/           food-search, food/[id], recent, favorites, meal-history, report,
│   │                        create-food, create-recipe, saved-meals, meal-planner, shopping-list
│   ├── scanner/             index (camera), result (sample analysis)
│   ├── fitness/             workout/[id], program/[id], programs, exercises, exercise/[id],
│   │                        muscle-groups, active/[workoutId], complete, history, saved, builder, records
│   ├── coach/               index
│   ├── ramadan/             index, meal-planner, suhoor, iftar, workouts, calendar, history,
│   │                        preferences, progress, eid
│   ├── fasting/             index, history, preferences
│   ├── progress/            weight, measurements, photos, compare, weekly-report, monthly-report, achievements
│   ├── challenges/          index
│   ├── profile/             index, edit
│   ├── settings/            index, appearance, islamic, notifications, fitness, nutrition, account,
│   │                        privacy, subscription, support, development, design-system
│   ├── subscription/        index (paywall)
│   ├── notifications/       index
│   ├── prayer/              index
│   └── legal/               [doc]
├── src/
│   ├── components/          ui, forms, feedback, charts, cards, navigation, illustrations, brand, animations
│   ├── features/            onboarding steps, dashboard service, hydration controls, coach cards,
│   │                        Ramadan meal logging/preferences/history, settings sections, auth components
│   ├── hooks/               queries, theme, translation, haptics, useNow, useReducedMotion
│   ├── services/            auth, api client, token storage, persistence, devTools, coachService,
│   │                        scannerService, subscriptionService, syncQueue
│   ├── stores/              useAppStore (persisted), useWorkoutStore (persisted active session)
│   ├── repositories/        types, localRepository, remoteRepository, index (singleton)
│   ├── database/            Expo SQLite schema + kv helpers
│   ├── mocks/               deterministic demo dataset relative to today
│   ├── theme/               ThemeProvider + useTheme
│   ├── providers/           ToastProvider
│   ├── localization/        re-export of useTranslation
│   ├── constants/           icons, storage keys
│   ├── config/              runtime config (API URL, dev tools)
│   ├── types/               navigation params
│   └── utils/               serialQueue.ts (ordered async writes for SQLite persistence)
├── assets/images/           generated icon, adaptive icon, splash mark
├── test/                    Vitest unit tests for pure logic/services
├── .maestro/smoke.yaml      E2E smoke flow (executed on iPhone 17 Pro / iOS 26.5 simulator)
├── app.config.ts            Expo config (bundle id overridable via APP_BUNDLE_IDENTIFIER)
├── babel.config.js          babel-preset-expo + NativeWind
├── metro.config.js          Monorepo watch folders + NativeWind
├── tailwind.config.js       NativeWind preset + brand colours
└── global.css               Tailwind directives
```

## Providers and boot sequence

`app/_layout.tsx` wraps the app in:

```text
GestureHandlerRootView → SafeAreaProvider → ThemeProvider → ToastProvider → QueryClientProvider → Stack
```

1. `SplashScreen.preventAutoHideAsync()` at module scope.
2. Load Manrope + Inter fonts with `useFonts`.
3. Wait for Zustand SQLite persistence rehydration (`hydrated`).
4. Run `repository.init()` (opens SQLite, migrates local tables, seeds demo dataset on first run).
5. Hide native splash; `app/index.tsx` plays a short animated splash then routes:
   - not seen welcome → `/(auth)/welcome`
   - not signed in → `/(auth)/sign-in`
   - signed in but onboarding incomplete → `/(onboarding)/step/{currentStep}`
   - otherwise → `/home`

## Navigation

- Root `<Stack headerShown={false}>`; screens render their own `AppHeader` for full design control.
- `(tabs)` contains four tab routes (`home`, `nutrition`, `fitness`, `progress`) and a custom `PremiumTabBar`.
- The center **Scan** button opens `/scanner` outside the tab navigator, hiding the tab bar for the full-screen camera.
- Coach, subscription, active workout, auth and onboarding routes also live outside `(tabs)` so the tab bar is hidden.
- Nested destinations (`/nutrition/food-search`, `/fitness/active/...`, `/settings/...`) push onto the root stack; back buttons use `router.back()` or explicit replace where appropriate.
- AI coach is always one tap away via `CoachQuickButton` in main tab headers and the dashboard `AICoachCard`, never as an overlapping floating button.

## State management

| Concern | Mechanism |
| --- | --- |
| Theme, units, language, onboarding, goals, profile shell, simulated membership, dev flags | Zustand `useAppStore` persisted via custom storage → SQLite `kv_store` (`sunnahfit.app-store.v1`) |
| Active workout session, timers, current exercise | Zustand `useWorkoutStore` persisted to SQLite (`sunnahfit.app-store.v1.workout`) |
| Auth token | Expo SecureStore only (`sunnahfit_session_token`) |
| Server-like domain reads/writes | TanStack Query hooks over `repository` singleton |
| Domain records (meals, hydration, weights, activity, sleep, workouts, fasting, notifications, favorites, custom foods, saved workouts, sync queue) | Expo SQLite tables with JSON payloads + indexed local dates |
| Coach conversation, achievements, challenge progress | SQLite `kv_store` |

SQLite key-value writes used by Zustand persistence are serialized through `createSerialQueue` (`src/utils/serialQueue.ts`), so rapid state updates (such as advancing onboarding steps and completing onboarding) cannot be overwritten out of order by earlier async writes. `sqliteStateStorage` in `src/database/localDb.ts` enqueues every `setItem`/`removeItem` call.

## Repository boundary

`SunnahRepository` (`src/repositories/types.ts`) defines every data operation used by the UI:

- `LocalRepository`: SQLite persistence + demo seeding + sync queue enqueue. `source = 'local'`.
- `FixtureRepository`: same implementation marked `source = 'fixture'`.
- `RemoteRepository`: API-backed implementation for future authenticated sync (`source = 'remote'`), using `@sunnahfit/api-client`. Unsupported local-only operations throw `RepositoryUnavailableError`.
- Screens depend only on the interface; switching to remote/sync does not require UI rewrites.

## Design system

- `ThemeProvider` resolves `system | light | dark` plus Ramadan override (`ramadanTheme`) into semantic `ThemeColors`.
- Components consume `useTheme()`; typography `AppText` maps variants to Manrope/Inter with dynamic type and RTL-aware text direction.
- `@sunnahfit/design-tokens` holds colours, spacing, radii, type scale, elevation, motion, dashboard card metadata and brand constants.
- Original SVG brand mark, hero and Ramadan illustrations, coach avatars and achievement badge art live under `src/components/brand` and `src/components/illustrations`.
- Charts use Reanimated for bars/rings/numbers, React Native SVG for line charts/tooltips and Skia for `AnimatedCalorieRing`.

## Localization and RTL readiness

- `@sunnahfit/shared/localization` holds the English catalogue and partial translations for Arabic, Indonesian, Malay, Turkish, French; other locales are scaffolded with English fallback.
- `useTranslation()` reads the persisted language, exposes `t`, `localeTag`, `direction`, `isRTL`; `AppText` applies `writingDirection` and RTL default alignment.
- Supported languages list includes `ar`, `id`, `ms`, `ur`, `ta`, `bn`, `tr`, `fr` with RTL metadata. Language switching UI marks non-English as coming soon (Phase 1 English active).
- Dates, currency and numbers use `Intl` with locale tags; currency formatting accepts plan currency (not hardcoded USD in formatting logic).
- `I18nManager` forced RTL reload flow is documented for future activation; no English-only layout assumptions are required in primitives.

## Accessibility and motion

- Touch targets ≥ 44pt (`IconButton` 44, buttons 44–56, chips 40 with hit slop where needed).
- `accessibilityLabel`, `accessibilityRole`, `accessibilityState` and `accessibilityValue` on interactive/chart components.
- Charts provide textual summaries via `accessibilityLabel`; charts/tooltips use touch/pointer interactions.
- `useReducedMotion()` combines in-app preference with OS `AccessibilityInfo`; Reanimated entrances/rings/skeleton pulses become static or shortened.
- Dynamic text scaling enabled (`allowFontScaling`, `maxFontSizeMultiplier` ~1.35–1.45).
- Safe areas handled by `AppScreen`; tab screens reserve bottom clearance for `PremiumTabBar`; scanner/active workout/coach are full-screen with their own insets.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | `http://localhost:8787` | Local API base URL for email auth / future sync |
| `EXPO_PUBLIC_DEMO_MODE` | `true` | Demo mode flag |
| `EXPO_PUBLIC_DEV_TOOLS` | `true` | Set `false` to disable dev tools even in dev builds |
| `APP_BUNDLE_IDENTIFIER` | `com.synapx.sunnahfit` | Overrides iOS bundle identifier / Android package at prebuild time |

## Native permissions

- Camera: requested only when opening `/scanner` (`expo-camera` plugin strings in `app.config.ts`).
- Photo library: requested when choosing a gallery image (`expo-image-picker`).
- Notifications: requested only when toggling notifications on in Settings.
- Location / Health: not requested in Phase 1 (no location or health packages configured).

## Known limitations

- Native `ios/`/`android/` projects are not committed; run `npx expo prebuild` or `expo run:ios|android` for device builds. The generated iOS project built and ran in Release mode on an iPhone 17 Pro (iOS 26.5) simulator; Android native build and physical-device testing were not performed.
- Expo Go may not support every native module (Skia, SQLite, notifications) depending on SDK compatibility; a development build is recommended for full native testing.
- The committed Maestro smoke flow (`apps/mobile/.maestro/smoke.yaml`) passed on the iOS simulator, including cold-restart persistence of onboarding completion and hydration. Broader exploratory flows (nutrition add-food, coach card, scanner sample, active workout, settings/subscription, Ramadan mode) were ad hoc and are not committed; no React Native component tests (RNTL) were configured.
- Visual QA covered key screens on an iPhone 17 Pro simulator in light and Ramadan themes. Small/large screens, Android, physical camera capture, dynamic-type extremes and notification delivery still need device-level QA.
- Coach responses are local deterministic demonstrations; scanner analysis is sample data.
- Sync queue is designed/tested in pure logic but not automatically flushed to the remote API from the UI.
