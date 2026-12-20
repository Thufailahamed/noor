# Backend architecture

`apps/api` is a modular Hono 5 application deployed to Cloudflare Workers, with D1 as the relational database, Drizzle ORM for typed queries, and bindings prepared for KV, R2 and rate limiting.

## Layout

```text
apps/api/
├── src/
│   ├── index.ts          App assembly, middleware, route mounting, error handling
│   ├── env.ts            Worker bindings + Hono AppEnv types
│   ├── http.ts           Envelope helpers, ApiError, Zod body/query parsing, pagination
│   ├── auth.ts           Token hashing, PBKDF2 passwords, session creation, requireAuth
│   ├── defaults.ts       Demo user, default preferences/goals/prayer/fasting constants
│   ├── mappers.ts        DB rows → shared domain types
│   ├── services/
│   │   └── dashboard.ts  Dashboard aggregation + coach context + loaders
│   └── routes/
│       ├── health.ts     GET /health
│       ├── auth.ts       demo/register/login/logout/session + typed unavailable flows
│       ├── profile.ts    profile, users, onboarding, goals, settings
│       ├── dashboard.ts  dashboard summary
│       ├── nutrition.ts  foods, meals, nutrition, hydration, recipes, meal-plans
│       ├── fitness.ts    exercises, workouts, workout-sessions
│       ├── progress.ts   progress overview + weight logs
│       ├── islamic.ts    prayer, fasting, Ramadan
│       ├── ai.ts         coach, AI sample analysis + usage
│       └── account.ts    subscriptions, notifications, achievements
├── test/
│   ├── setup.ts          Applies D1 migrations + seed in workerd
│   └── api.test.ts       25 integration tests
├── wrangler.jsonc        Bindings + local/staging/production vars (placeholder remote IDs)
├── vitest.config.ts      @cloudflare/vitest-plugin config
└── tsconfig.json
```

## Middleware order

1. **Request id + structured access log** — accepts safe `x-request-id` or generates UUID; logs `{requestId, method, path, status, durationMs}` only.
2. **Environment validation** — `parseApiEnv(c.env)` via Zod; sets `c.set('config', ...)`; invalid config → 500 `CONFIGURATION_ERROR`.
3. **Security headers** — `hono/secure-headers`.
4. **CORS allowlist** — origins from `ALLOWED_ORIGINS`; methods GET/POST/PUT/PATCH/DELETE/OPTIONS; headers authorization/content-type/x-request-id; exposes x-request-id.
5. **Body limit** — 128 KB for `/api/v1/*` → 413 `PAYLOAD_TOO_LARGE`.
6. **Rate limiting** — `/api/v1/*` except health; Cloudflare `API_LIMITER` binding when available, fixed-window in-memory fallback using `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_SECONDS`; 429 `RATE_LIMITED` with `Retry-After`.
7. **Route auth** — `requireAuth` on every private router; public routes are health and auth endpoints.

## Error handling

`ApiError(status, code, message, details?)` thrown from handlers is converted by `app.onError` into:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the highlighted fields.",
    "details": [{ "path": "localDate", "message": "Invalid calendar date" }],
    "requestId": "..."
  }
}
```

Unknown errors return generic `500 INTERNAL_ERROR`. In non-production only, the error name/message is logged (never request bodies or secrets). `notFound` returns `404 NOT_FOUND` in the same envelope.

## Success envelope and pagination

```json
{
  "success": true,
  "data": {},
  "meta": { "requestId": "...", "page": 1, "limit": 20, "total": 20, "nextOffset": null }
}
```

- `limit` 1–100 (default 20), `offset` ≥ 0. `foods`, `exercises`, `workouts` use pagination meta.
- Creation returns HTTP 201 with the same envelope.
- Unimplemented integrations return HTTP 501 with explicit codes (`OAUTH_NOT_CONFIGURED`, `EMAIL_DELIVERY_NOT_CONFIGURED`, `BILLING_NOT_CONFIGURED`).

## Authentication architecture

- **Opaque session tokens**: 32 random bytes (hex, 64 chars) returned once. Only SHA-256 hash stored in `sessions.token_hash`. `Authorization: Bearer <token>` required. Expiry enforced; logout sets `revoked_at`.
- **Passwords**: PBKDF2-SHA256, 100,000 iterations, 16-byte random salt, stored as `pbkdf2$100000$saltHex$hashHex`. Verification uses constant-time comparison.
- **Demo auth**: `POST /api/v1/auth/demo` creates/returns a session for the seeded demo user. Allowed only when `ENVIRONMENT !== 'production'` AND `ALLOW_DEMO_AUTH` is true. Production always returns `403 DEMO_AUTH_DISABLED`.
- **Email registration/login**: local Phase 1 functional. `email_verified` is false on register; email verification delivery is not connected (`501`).
- **OAuth (Google/Apple)**: returns `501 OAUTH_NOT_CONFIGURED`.
- **Forgot password**: always returns `202`-style `{accepted:true, message}` (HTTP 200) to avoid account enumeration; reset endpoint returns `501 EMAIL_DELIVERY_NOT_CONFIGURED`.
- **Production migration path**: Better Auth or a reviewed auth service can replace token issuance while keeping the `requireAuth` middleware and `userId` context contract.

## Data access and ownership

- Drizzle ORM over D1 (`createDatabase(env.DB)`).
- All private queries filter by `userId` from the session; updates/deletes use `and(eq(table.id, id), eq(table.userId, userId))`; missing ownership → 404.
- Dashboard aggregation uses shared pure functions (`computeDailyNutrition`, `summarizeWeek`, `getRamadanOverview`, etc.) so totals match the underlying rows.
- **D1 parameter limit:** max 100 bound parameters per statement. Multi-row inserts are chunked:
  - `meal_items` (21 columns) → 4 rows per insert (84 params).
  - `workout_sets` (13 columns) → 7 rows per insert (91 params).
- `workout-sessions/:id/complete` recomputes volume from completed sets, estimates calories, and upserts max-weight personal records (`onConflictDoUpdate` on user+exercise+recordType).

## Cloudflare bindings

| Binding | Type | Phase 1 usage |
| --- | --- | --- |
| `DB` | D1 | All relational data; migrations from `packages/database/migrations` |
| `CACHE` | KV | Prepared (not used for health data yet) |
| `MEDIA` | R2 | Prepared for future licensed media / private photos; no uploads in Phase 1 |
| `API_LIMITER` | Rate limit | Applied to `/api/v1/*` (300 req / 60s local) |

Wrangler environments `staging` and `production` repeat bindings with placeholder IDs to replace before deployment. `ALLOW_DEMO_AUTH=false` and `ENVIRONMENT=production` in production.

## Sensitive data rules

- Never log bodies, query strings, tokens, health values, photos or AI conversations.
- Error details include only validation paths/messages.
- AI safety helpers redact emails, phone numbers and health payload keys before telemetry.
- Demo/seed data is fictional. Real user health data must never enter seed files.

## Testing

API tests run inside workerd via `@cloudflare/vitest-plugin` with real D1 migrations and the generated seed SQL. 25 tests cover:

- health envelope + request id
- demo session, register/login/logout, wrong credentials, production demo-auth block
- OAuth/email delivery typed 501 responses
- profile validation/update, onboarding persistence, goals, nested settings patch
- dashboard exact seeded totals (1340 kcal / 860 remaining / P87 C158 F42 / 1250 ml / 320 activity / 78.4 kg / 7 weekly days)
- food search/pagination, meal create/list/nutrition aggregate/delete, malformed input
- hydration create/list, recipes, meal plans
- exercises/workouts/programs, workout session create/complete/PR detection
- weight upsert by local date, prayer/fasting/Ramadan sample flags, coach cards + safety block + usage, sample AI analysis, subscription 501s, notifications read, achievements
- user isolation across meals, hydration, weights, workouts, deletion, and 404 on cross-user access

## Local commands

```bash
pnpm --filter @sunnahfit/api db:migrate:local
pnpm --filter @sunnahfit/api db:seed:local
pnpm dev:api
pnpm --filter @sunnahfit/api test
pnpm --filter @sunnahfit/api build   # wrangler deploy --dry-run
```
