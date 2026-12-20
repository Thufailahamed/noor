# Sunnah Fit — Phase 3

**Sunnah Fit by SynapX** is an AI-powered fitness, nutrition, wellness and lifestyle platform designed for Muslims worldwide. Phase 1 established the technical foundation; Phase 2 established the premium emerald/lime photographic design system; **Phase 3 adds production authentication, secure sessions, guest mode and conversion, adaptive personalized onboarding, profile management, privacy controls and the deterministic personalization engine**.

> Phase 3 remains pre-launch: AI is mock-only, store billing returns `501`, prayer calculations/Hijri dates in the UI are labelled samples, and Google/Apple/Resend live delivery require credentials documented in `docs/development/*_SETUP.md`. See [Phase 3 status](docs/product/PHASE_3_STATUS.md).

## Monorepo layout

```text
sunnah-fit/
├── apps/
│   ├── mobile/          Expo + React Native application (primary product)
│   ├── api/             Hono API on Cloudflare Workers (D1, R2, KV, rate limits)
│   ├── admin/           Next.js admin dashboard (server-side RBAC)
│   └── website/         Next.js marketing website
├── packages/
│   ├── database/        Drizzle ORM schema, D1 migrations, seed generator
│   ├── shared/          Domain types, catalog, demo data, localization, utilities
│   ├── validation/      Zod contracts shared by API and clients
│   ├── api-client/      Typed fetch client (no Cloudflare imports)
│   ├── design-tokens/   Semantic light/dark/Ramadan tokens
│   ├── ai/              Server-side AI interfaces, safety, usage, mock provider
│   ├── personalization/ Deterministic personalization rules, onboarding engine, preference schemas
│   ├── nutrition/       Serving, aggregation, hydration and weight helpers
│   ├── fitness/         Workout session state, timers, volume and records
│   ├── islamic/         Sample prayer schedule, fasting clock, Ramadan helpers
│   └── config/          App metadata, feature flags, env validation, RBAC
├── assets/              Original branding, illustrations, exercise/food placeholders
├── docs/                Architecture, database, API, design, product, development
├── scripts/             Brand asset generation
├── tests/               Cross-cutting test notes
├── AGENTS.md            Conventions for future coding agents
└── DEVELOPMENT_CHECKLIST.md
```

## Technology stack

- **Mobile:** React Native 0.88, Expo SDK 58, TypeScript strict, Expo Router, Reanimated 4, Gesture Handler, NativeWind 4 (Tailwind 3), React Native Skia, React Native SVG, Zustand, TanStack Query, React Hook Form, Zod, Expo SQLite, SecureStore, Image, Linear Gradient, Haptics, Notifications, Camera, Localization, Lucide icons.
- **Backend:** Cloudflare Workers, Hono 5, TypeScript, Cloudflare D1, Drizzle ORM, R2 and KV bindings, rate-limit binding, Zod, Wrangler.
- **Web:** Next.js 16 App Router, React 19, Tailwind CSS 4, Lucide icons, TanStack Query in admin.
- **Tooling:** pnpm 11 workspaces, Turborepo 2, ESLint 10, Prettier, Vitest 4, Cloudflare Vitest plugin for real D1 integration tests.

## Prerequisites

- Node.js **22+** (tested on Node 24)
- pnpm **11.21.0** (`corepack enable` or `npm i -g pnpm@11.21.0`)
- For native device builds: Xcode (iOS) and/or Android Studio. The Expo dev server works without them for bundling checks.
- No paid API keys are required for Phase 1.

## Quick start

Run all commands from the `sunnah-fit/` directory.

```bash
pnpm install
pnpm db:migrate:local
pnpm db:seed:local
```

Start each application in its own terminal:

```bash
pnpm dev:api       # Hono API on http://localhost:8787
pnpm dev:mobile    # Expo dev server (press i / a, or scan QR with Expo Go/dev build)
pnpm dev:admin     # Admin dashboard on http://localhost:3000
pnpm dev:website   # Marketing site on http://localhost:3001
```

Or start API + admin + website together:

```bash
pnpm dev
```

The mobile app is local-first and works without the API running: use **Continue with demo account** on the sign-in screen. Email sign-in and API-backed demo sessions require the local API.

### Database commands

```bash
pnpm db:generate        # Generate Drizzle SQL migration from packages/database/src/schema
pnpm db:migrate:local   # Apply migrations to local D1 (.wrangler/state)
pnpm db:seed:local      # Generate dynamic demo SQL and seed local D1
pnpm db:reset:local     # Remove local D1 state, migrate and reseed
```

The initial migration creates **47 tables** across core, nutrition, fitness, health, Islamic, AI/subscription and system domains. See [database schema](docs/database/SCHEMA.md).

### Environment configuration

Copy `.env.example` to `.env` only if you need to override defaults. Phase 1 local defaults are embedded in `apps/api/wrangler.jsonc`, `apps/mobile/.env.example` and the web apps. **Never commit secrets.** See [environment](docs/development/ENVIRONMENT.md).

Optional API secrets for `wrangler dev` go in `apps/api/.dev.vars` (template: `apps/api/.dev.vars.example`).

## What works in Phase 3

- **Authentication:** email sign-up/sign-in with RHF+Zod, password strength, Terms/Privacy acknowledgement, 6-digit email verification (expiry/attempt limit/resend cooldown), forgot/reset password with session revocation; Google OAuth and Apple Sign-In integrations (verified server-side with `jose`; require credentials); development-only demo account; centralized auth state machine and startup routing.
- **Guest mode:** Continue as guest from welcome/sign-in; isolated local account scope; full onboarding, meal/hydration/weight/fasting tracking and workouts locally; conversion preview, merge confirmation, idempotent server migration, preserved timestamps, offline retry and local transfer after confirmation.
- **Secure sessions:** Expo SecureStore token only; refresh rotation with single-flight; active sessions screen with device metadata/revoke; sign out all devices; reauthentication for password/email/deletion; private R2 profile photos with magic-byte validation and EXIF-stripped re-encoding; one-time 15-minute export.
- **Adaptive onboarding:** 14–15 relevant screens via configurable engine (conditional Ramadan step, skip optional, resume after restart, branch recalculation, per-step persistence to `onboarding_answers`); premium photography/rulers/cards/chips/time pickers; notification permission requested only on user action; personalized summary with edit links and optional premium preview (no fake purchase).
- **Personalization:** deterministic engine in `@sunnahfit/personalization`; dashboard/profile use actual preferred name, goal, schedule, equipment, cuisines, prayer visibility, Ramadan mode, weight/automated-target hiding, minor/professional guardrails; empty first-day state and no fake history for new accounts; profile completion and preference editing.
- **Privacy & data:** consent records/versioning, default-off analytics with strict scrubbed allow-list, privacy controls, account-scoped local SQLite/scoped sync queue, personal data export, account deletion with media/DB/cache cleanup and app-store subscription note.
- **Backend:** all Phase 3 endpoints under `/api/v1/auth`, `/profile`, `/onboarding`, `/preferences/*`, `/account`, `/sync`; 14 new normalized tables via migration `0001`; email abstraction with local dev provider + Resend HTTP provider and 6 branded templates.
- **Preserved Phase 2 experience:** Phase 2 premium emerald/lime/warm-white/Ramadan design, photography hero cards, custom tab bar, dashboard/nutrition/fitness/scanner/Ramadan/progress/coach/subscription screens remain intact and now consume real profile/personalization data.
- **Verification:** `pnpm typecheck` (15 projects), `pnpm lint` (0 issues), `pnpm test` (API 40 tests incl. 15 Phase 3 workerd+D1 tests; mobile 35; personalization 14; existing package suites), `pnpm build:mobile` (iOS+Android export), `pnpm build:api` dry-run, `pnpm build:admin`, and migration `0001` applied non-destructively to the existing Phase 1 local D1 (25 seeded meals preserved).

## Checks and tests

```bash
pnpm lint          # ESLint
pnpm typecheck     # All workspace projects
pnpm test          # Unit + API integration tests (workerd + D1)
pnpm build         # Workspace builds
```

Native simulator/Maestro verification was last executed for the Phase 1 25-step onboarding flow. The Phase 3 adaptive onboarding changes labels/routes, so update and re-run `apps/mobile/.maestro/smoke.yaml` on a simulator before release; no Phase 3 simulator visual/E2E claim is made.

## Documentation

- [Architecture overview](docs/architecture/OVERVIEW.md)
- [Authentication](docs/architecture/AUTHENTICATION.md)
- [Session management](docs/architecture/SESSION_MANAGEMENT.md)
- [Personalization](docs/architecture/PERSONALIZATION.md)
- [Guest migration](docs/architecture/GUEST_MIGRATION.md)
- [Profile sync](docs/architecture/PROFILE_SYNC.md)
- [Mobile architecture](docs/architecture/MOBILE.md)
- [Backend architecture](docs/architecture/BACKEND.md)
- [Offline & sync](docs/architecture/OFFLINE_SYNC.md)
- [AI services](docs/architecture/AI_SERVICES.md)
- [Database schema](docs/database/SCHEMA.md)
- [API endpoints](docs/api/ENDPOINTS.md)
- [Design system](docs/design/DESIGN_SYSTEM.md)
- [Onboarding flow](docs/product/ONBOARDING_FLOW.md)
- [Privacy controls](docs/product/PRIVACY_CONTROLS.md)
- [Phase 3 status](docs/product/PHASE_3_STATUS.md)
- [Phase 1 status](docs/product/PHASE_1_STATUS.md)
- [Product features](docs/product/FEATURES.md)
- [Roadmap](docs/product/ROADMAP.md)
- [Development setup](docs/development/SETUP.md)
- [Environment](docs/development/ENVIRONMENT.md)
- [Google auth setup](docs/development/GOOGLE_AUTH_SETUP.md)
- [Apple auth setup](docs/development/APPLE_AUTH_SETUP.md)
- [Email setup](docs/development/EMAIL_SETUP.md)
- [Auth testing](docs/development/AUTH_TESTING.md)
- [Agent conventions](AGENTS.md)

## Production configuration overview

Before a public launch:

1. Create production D1, KV, R2 and Queue resources and replace placeholder IDs in `apps/api/wrangler.jsonc`; keep `ALLOW_DEMO_AUTH=false` and `ENVIRONMENT=production`.
2. Configure Phase 3 server secrets: `AUTH_SECRET` (mandatory), `EMAIL_PROVIDER=resend` + `EMAIL_PROVIDER_API_KEY` + `EMAIL_FROM_ADDRESS`, Google and Apple credentials from `docs/development/*_SETUP.md`; add mobile public Google client IDs only as `EXPO_PUBLIC_*`; verify real provider flows on native builds; connect verified email delivery.
3. Connect a real AI provider behind `packages/ai` server-side interfaces; store keys only as Worker secrets; review prompts and safety with qualified reviewers.
4. Connect RevenueCat / App Store / Google Play billing, validate receipts server-side and derive entitlements only from validated events.
5. Connect accurate prayer calculation and local moon-sighting adjustments; replace all sample labels.
6. Replace demonstration nutrition records with reviewed, cited data and editorial workflows.
7. Configure `ADMIN_SESSION_SECRET`, `ADMIN_DEMO_PASSWORD`, disable `ADMIN_DEMO_MODE`, and put the admin host behind an identity-aware proxy.
8. Add monitoring, backups, privacy/legal review, store listings and real user support channels. Never fabricate reviews, ratings or download counts.

## License / ownership

Sunnah Fit is a SynapX product. Third-party names (Apple, Google, Cloudflare, etc.) are trademarks of their respective owners.
