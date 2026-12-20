# AGENTS.md — Sunnah Fit repository guide

This file is for future coding agents working in `sunnah-fit/`.

## Product rules (non-negotiable)

1. **The mobile app is the primary product.** Do not trade mobile UX quality for infrastructure polish.
2. **Label demonstrations honestly.** Never present sample scanner analysis, local coach replies, sample prayer/fasting times, Hijri dates or demonstration nutrition estimates as real, verified or authoritative.
3. **No fake purchases or entitlements.** Local state, query params or client flags must never grant production Premium. Store billing must be validated server-side.
4. **No medical claims, diagnosis, treatment advice, extreme dieting or excessive exercise.** Do not create authoritative religious rulings; route religious questions to qualified scholars.
5. **No worship points, public religious rankings or penalties for non-fasting days.** Rest days are neutral.
6. **Health data, body measurements, religious preferences, location and photographs are sensitive.** Keep them local by default; never log bodies, tokens, health values, photos or AI conversations; never request permissions before a feature needs them.
7. **No fabricated reviews, testimonials, ratings, download counts or medical endorsements** in website, admin or docs.
8. **No paid API keys required for Phase 1.** AI uses the mock provider; billing/OAuth/push/analytics are typed unavailable or disabled.

## Architecture conventions

- Monorepo: pnpm workspaces + Turborepo. Do not create nested Git repositories.
- Workspace package names use `@sunnahfit/*`. Keep package exports pointed at `src/index.ts` (TS source) for Metro/Wrangler/Next transpilation.
- **Dependency direction:** `shared` (no internal deps) ← `nutrition`, `fitness`, `islamic`, `validation`, `config`, `api-client`, `ai`, `database` ← apps. Mobile must never import `@sunnahfit/database`, `@sunnahfit/ai` or Cloudflare-only code.
- `@sunnahfit/design-tokens` is the source of truth for colours, spacing, radii, typography and dashboard card metadata. Do not hardcode theme colours in feature code; use `useTheme()` tokens on mobile or CSS variables on web.
- API contracts: Zod schemas in `packages/validation`; shared response envelope `{ success: true, data }` / `{ success: false, error: { code, message, requestId } }`.
- API data access uses Drizzle over D1. **D1 allows max 100 bound parameters per statement** — batch multi-row inserts (meal items chunk 4, workout sets chunk 7). Seed SQL uses literals and is unaffected.
- Every private API route must use `requireAuth` and scope queries by `userId` from the session. Never accept a user id from the client.
- Demo auth is only allowed when `ENVIRONMENT !== 'production'` AND `ALLOW_DEMO_AUTH=true`. Production always rejects it.
- Admin access is server-side only: signed HTTP-only cookie via `apps/admin/lib/auth.ts`; every page calls `requireAdmin(permission)`. Client flags never grant access.
- Mobile data access goes through `SunnahRepository` (`apps/mobile/src/repositories`). Screens must not call SQLite directly; use hooks in `src/hooks/queries.ts`.
- Dashboard totals must always be derived from underlying records via `computeDashboard` (`features/dashboard/dashboardService.ts`). Do not hardcode totals in multiple screens.
- Local dates use `toISODate()` / `parseISODate()` and `localDate` strings — never `toISOString().slice(0,10)` for diary dates.
- Timers (rest, workout elapsed, fasting countdown) must use absolute timestamps (`Date.now()`), never rely on interval tick counts.
- Onboarding step order/branching lives in `apps/mobile/src/features/onboarding/steps.ts`.
- Development-only screens must guard with `mobileConfig.devToolsEnabled` (`__DEV__ && EXPO_PUBLIC_DEV_TOOLS !== 'false'`) and redirect in production.

## Mobile conventions

- Screens live in `apps/mobile/app/**` and compose components from `src/components` + feature services. Keep business logic in `src/features/*`, `src/services/*`, `packages/*`.
- Use `AppScreen` (safe areas, tab-bar clearance, keyboard avoidance), `AppHeader`, `AppText`, `AppButton`, `AppCard`, `Badge`/`Chip`/`StatusPill`, and `useTheme()`.
- Touch targets ≥ 44pt; interactive components need `accessibilityLabel` and appropriate `accessibilityRole/State`; respect `useReducedMotion()` and the user's `reducedMotion` preference.
- Tab bar is custom (`PremiumTabBar`) for Home, Nutrition, Scan (center raised action opens `/scanner` outside tabs), Fitness, Progress. Hide tabs for scanner, active workout, coach, subscription, auth and onboarding (all outside `(tabs)`).
- Routes are not typed (`typedRoutes: false`); dynamic paths are often cast with `as never` — keep them valid and test navigation changes.
- Styling uses theme tokens and StyleSheet. NativeWind is configured (`global.css`, `tailwind.config.js`, `babel.config.js`) and available for utility layout classes; do not replace the theme provider with NativeWind dark-mode classes.
- Fonts: Manrope headings, Inter body (loaded in `app/_layout.tsx`). Avoid adding new font packages.
- Tokens live in `packages/design-tokens`; if you add a token, update `docs/design/DESIGN_SYSTEM.md`.

## Database / migrations

- Schema: `packages/database/src/schema/*.ts`. After schema changes run `pnpm db:generate` and commit the new SQL + meta snapshot.
- Seed generator: `packages/database/seeds/seed-builder.ts` (dynamic dates relative to today, fictional data only). Generated `local.generated.sql` is ignored.
- Never add real user health data to seeds or fixtures.
- D1 migration file: `packages/database/migrations/0000_wakeful_shatterstar.sql`.

## Commands

```bash
pnpm install
pnpm db:migrate:local
pnpm db:seed:local
pnpm dev            # api + admin + website
pnpm dev:api
pnpm dev:mobile
pnpm dev:admin
pnpm dev:website
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm assets:generate
```

## Testing expectations

- Run `pnpm typecheck`, `pnpm lint`, `pnpm test` and affected builds before claiming completion.
- API tests run in real workerd with D1 migrations + seed via `@cloudflare/vitest-plugin`.
- Pure logic belongs in `packages/*` or pure mobile services so it can be tested without native modules (Vitest node environment).
- Do not claim simulator/device visual inspection or E2E execution unless it was actually run. The committed Maestro smoke flow at `apps/mobile/.maestro/smoke.yaml` was executed successfully on an iPhone 17 Pro (iOS 26.5) simulator during Phase 1 verification; re-run it after changing navigation, labels or onboarding. Broader exploratory flows used during Phase 1 were ad hoc and are not committed.
- Zustand SQLite persistence writes are serialized through `createSerialQueue` (`apps/mobile/src/utils/serialQueue.ts`). Keep state-storage writes ordered so rapid updates (for example finishing onboarding) cannot be overwritten by an earlier async write.

## Known limitations after Phase 3 (do not “fix” by faking)

- Mobile is local-first with scoped SQLite per account/guest. Profile/preferences/onboarding/guest migration sync to the API and offline queue retries; full diary two-way sync on a brand-new device and remote workout-session sync remain future work (`docs/architecture/PROFILE_SYNC.md`).
- External Google/Apple OAuth and Resend live email delivery are implemented but require credentials/native builds; unconfigured endpoints return `501 OAUTH_NOT_CONFIGURED` / dev email provider. See `docs/development/*_SETUP.md`.
- Billing select/restore returns `501`. AI provider is mock only. Prayer times, Hijri dates and fasting calendars remain clearly labelled sample values.
- Phase 3 adaptive onboarding is 14–15 screens (`docs/product/ONBOARDING_FLOW.md`); the committed Maestro smoke flow still targets the older 25-step labels and must be updated/re-run before release.
- Mobile native project (`ios/`, `android/`) is generated via `expo prebuild` / `expo run:*` and not committed. Phase 3 changes require fresh native builds for new modules/plugins (`expo-auth-session`, `expo-apple-authentication`, `expo-crypto`, `expo-image-manipulator`, `expo-file-system`); Expo Go may not include all native auth capabilities.
