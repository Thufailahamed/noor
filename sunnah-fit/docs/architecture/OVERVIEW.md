# Architecture overview

## Goals

Phase 1 establishes a scalable, low-cost, privacy-respecting foundation for Sunnah Fit by SynapX. The architecture prioritises:

1. A premium, local-first mobile product.
2. Honest boundaries around demonstration features and future integrations.
3. Strict TypeScript contracts shared across mobile, API and web.
4. Low operating costs (Cloudflare Workers/D1/KV/R2; no paid AI calls in Phase 1).
5. Clear ownership boundaries for sensitive health and religious data.

## Monorepo

```text
sunnah-fit/
├── apps/
│   ├── mobile/      Expo + React Native (primary product)
│   ├── api/         Hono on Cloudflare Workers + D1
│   ├── admin/       Next.js internal operations dashboard
│   └── website/     Next.js marketing site
├── packages/
│   ├── shared/          Domain types, catalog, demo data, localization, utilities
│   ├── validation/      Zod request/form contracts
│   ├── api-client/      Typed fetch client (browser/mobile/Node safe)
│   ├── design-tokens/   Light/dark/Ramadan semantic tokens
│   ├── config/          Metadata, flags, env schema, RBAC permissions
│   ├── database/        Drizzle schema + D1 migrations + seed generator
│   ├── nutrition/       Pure serving/aggregation/hydration/weight helpers
│   ├── fitness/         Pure session/timer/volume/record helpers
│   ├── islamic/         Sample prayer schedule, fasting clock, Ramadan helpers
│   └── ai/              Server-side AI interfaces, schemas, safety, usage, mock provider
├── assets/          Original branding and placeholder source assets
├── docs/            This documentation
├── scripts/         Brand asset generator
└── tests/           Cross-cutting test notes
```

### Dependency rules

```text
shared  ←  nutrition / fitness / islamic / validation / config / design-tokens
shared  ←  api-client / ai / database
packages ← api / mobile / admin / website
```

- `@sunnahfit/shared` has no internal dependencies.
- `@sunnahfit/database` and `@sunnahfit/ai` are server-only. Mobile must not import them; mobile receives typed contracts from `shared`/`validation`/`api-client` only.
- `@sunnahfit/api-client` uses standard `fetch` and has no Cloudflare imports.
- Cloudflare-specific code lives only in `apps/api` (and D1 typing in `packages/database`).

## Runtime topology (local)

| Component | Port | Notes |
| --- | --- | --- |
| Mobile (Expo dev server) | 8081 | Local SQLite + optional API calls; demo account works offline |
| API (Wrangler) | 8787 | `/api/v1/*`; local D1 in `.wrangler/state` |
| Admin (Next.js) | 3000 | Local dev auto demo super-admin; production requires signed session |
| Website (Next.js) | 3001 | Static marketing routes |

## Request lifecycle (API)

1. Request ID assigned (`x-request-id` accepted if safe, else UUID).
2. Structured request log emitted after completion (method, path, status, duration, request id only).
3. Environment validated with Zod; invalid config returns `500 CONFIGURATION_ERROR`.
4. Security headers + CORS allowlist (`ALLOWED_ORIGINS`).
5. Body limit 128 KB; rate limiting via Cloudflare rate-limit binding (or in-memory fallback in dev/tests).
6. Route-level Zod validation (`422 VALIDATION_ERROR`).
7. `requireAuth` resolves opaque bearer token → SHA-256 hash → active session → `userId` on context.
8. Handler scopes every query by `c.get('userId')`; ownership failures return `404` (not leaking existence).
9. Central error handler maps `ApiError` to `{ success: false, error }`; unknown errors return generic 500 and are logged only in non-production without bodies.

## Data flow (mobile)

```text
Screen (app/**)
  → feature service / hook (src/hooks/queries.ts, src/services/*)
    → SunnahRepository interface
      → LocalRepository (Expo SQLite + local fixtures)
      → RemoteRepository (API client; future sync)
      → FixtureRepository (development fixtures)
```

- React Query caches repository reads; mutations invalidate all queries so dashboard, nutrition and progress stay consistent.
- `computeDashboard` derives every dashboard value from meals, hydration, weights, activity, sleep, workout sessions and goals.
- Zustand persists app preferences, onboarding, auth profile shell, goals and dev flags through a SQLite key-value table.
- Auth tokens live only in Expo SecureStore.

## Security boundaries

- Session tokens: 32 random bytes, stored hashed (SHA-256) in D1; expiry enforced server-side.
- Passwords: PBKDF2-SHA256 (100k iterations, random salt) via Web Crypto.
- Demo auth: blocked when `ENVIRONMENT=production` regardless of flag.
- Admin: server-side signed cookie + role permission checks; local demo fallback only outside production.
- AI: provider keys never in mobile; all AI calls will be server-side; deterministic safety guardrails run before providers.
- Logging: no bodies, query strings, tokens, health values or personal photos.
- Seeds/fixtures: fictional users only.

## What is deliberately not connected in Phase 1

Real AI providers, store billing, OAuth, email delivery, push delivery, analytics, crash reporting, HealthKit/Health Connect, device location, accurate prayer calculations, verified nutrition database, licensed exercise media. Each has a typed interface, unavailable response or clearly labelled demonstration path.
