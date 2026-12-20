# Environment configuration

No real secrets are required for local Phase 3 development. `.env.example` in the repo root and `apps/api/.dev.vars.example` document all variables. Never commit `.env`, `.dev.vars` or real credentials. Server secrets must never use an `EXPO_PUBLIC_` prefix.

## Phase 3 authentication variables

| Variable | Where | Required | Notes |
| --- | --- | --- | --- |
| `AUTH_SECRET` | API secret | Yes in production | 32+ byte random value; peppers verification-code HMACs and hashed device IDs. Local/test falls back to a dev-only constant. |
| `AUTH_BASE_URL` | API var | Recommended | Base URL used in email links (local default `http://localhost:8081`). |
| `EMAIL_PROVIDER` | API var | No | `dev` (non-production only) or `resend`. Local `wrangler.jsonc` uses `dev`; staging/production set `resend`. |
| `EMAIL_PROVIDER_API_KEY` / `RESEND_API_KEY` | API secret | For live email | Resend API key. Never in mobile bundle. |
| `EMAIL_FROM_ADDRESS` | API var/secret | For live email | Verified sender, e.g. `Sunnah Fit <no-reply@yourdomain.com>`. |
| `GOOGLE_CLIENT_ID` | API var | Google sign-in | Server/web client ID (also code-exchange client). |
| `GOOGLE_CLIENT_SECRET` | API secret | Code exchange | Server-only secret. |
| `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID`, `GOOGLE_WEB_CLIENT_ID` | API var | Google sign-in | Accepted JWT audiences (all configured IDs are allowed). |
| `EXPO_PUBLIC_GOOGLE_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | Mobile public | Google sign-in | Public OAuth client IDs only; no secrets. |
| `APPLE_CLIENT_ID` / `APPLE_BUNDLE_ID` | API var | Apple sign-in | iOS bundle/App ID audience (e.g. `com.synapx.sunnahfit`). |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | API secret | Future use | Reserved for future server-to-server Apple flows; not used by current JWKS identity-token verifier. Documented in `docs/development/APPLE_AUTH_SETUP.md`. |

Unconfigured Google/Apple endpoints return `501 OAUTH_NOT_CONFIGURED`; mobile shows a configuration message. See `docs/development/GOOGLE_AUTH_SETUP.md`, `APPLE_AUTH_SETUP.md`, `EMAIL_SETUP.md` and `AUTH_TESTING.md`.

## Mobile (`apps/mobile/.env`)

| Variable | Default | Notes |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | `http://localhost:8787` | Local API base URL for email auth / future sync. Demo account works offline. |
| `EXPO_PUBLIC_DEMO_MODE` | `true` | Demo mode indicator |
| `EXPO_PUBLIC_DEV_TOOLS` | `true` | Set `false` to disable dev tools even in dev builds. Production builds always disable via `__DEV__`. |
| `APP_BUNDLE_IDENTIFIER` | `com.synapx.sunnahfit` | Read by `app.config.ts` at prebuild/config time (not an `EXPO_PUBLIC_` var). |

Only `EXPO_PUBLIC_*` variables are embedded in the mobile bundle. Never put secrets in them.

## API (`apps/api/wrangler.jsonc` + `.dev.vars`)

Local defaults (in `wrangler.jsonc` `vars`):

| Variable | Local value | Purpose |
| --- | --- | --- |
| `ENVIRONMENT` | `local` | `local|test|staging|production`; production always blocks demo auth |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:3001` | CORS allowlist (comma-separated) |
| `ALLOW_DEMO_AUTH` | `true` | Enables `/api/v1/auth/demo` outside production |
| `SESSION_TTL_DAYS` | `30` | Session lifetime (1–365) |
| `RATE_LIMIT_MAX` | `300` | In-memory fallback limit per window |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Fallback window |
| `AI_DEFAULT_PROVIDER` | `mock` | Provider selection (mock only in Phase 1) |
| `AI_DEFAULT_MODEL` | `mock-coach-v1` | Model label for mock usage rows |

Optional server-only secrets (leave blank in Phase 1; copy `.dev.vars.example` → `.dev.vars`):

- `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` — future AI providers
- `REVENUECAT_WEBHOOK_AUTH`, `REVENUECAT_API_KEY` — future billing
- `POSTHOG_API_KEY`, `SENTRY_DSN`, `RESEND_API_KEY`, `FCM_SERVER_KEY` — future observability/email/push

Bindings (local emulated): `DB` D1 (`sunnah-fit-local`), `CACHE` KV (`local-cache`), `MEDIA` R2 (`sunnah-fit-media-local`), `API_LIMITER` rate limit (300/60s). Staging/production sections repeat bindings with placeholder IDs (`REPLACE_WITH_*`) that must be replaced before deployment. Production vars set `ALLOW_DEMO_AUTH=false`.

Environment is validated per request with Zod (`parseApiEnv`); invalid values return `500 CONFIGURATION_ERROR`.

## Admin (`apps/admin`)

| Variable | Required in prod | Notes |
| --- | --- | --- |
| `ADMIN_SESSION_SECRET` | Yes (32+ chars) | HMAC secret for signed HTTP-only session cookie. Local dev falls back to a dev-only secret. |
| `ADMIN_DEMO_PASSWORD` | Yes | Admin login password. Local dev default is `sunnahfit-admin` only when demo mode is enabled. |
| `ADMIN_DEMO_MODE` | No (`false`/unset) | In non-production, `true`/unset grants an automatic demo `super_admin` server session. Production ignores it. |

Admin access is always resolved on the server (`lib/auth.ts`). Client-side flags cannot elevate roles. In production without configured secret/password, admin access and login are blocked.

## Website (`apps/website`)

| Variable | Default | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3001` | Used for metadataBase, sitemap, robots, OG URLs. Set to the real HTTPS domain in production. |

The contact form prepares a `mailto:` to `support@synapx.example` (placeholder) and sends nothing from the site. Replace the support address and connect a verified backend/inbox before launch.

## Shared (root `.env`)

The root `.env.example` lists all variables for convenience. Most tooling reads app-specific env or `wrangler.jsonc`. Environment isolation:

- Demo auth and local dev tools are disabled in production (server env + `__DEV__`).
- Admin demo session is non-production only.
- Mobile bundles never receive Cloudflare credentials, DB URLs, AI keys or billing secrets.
- Seed/fixture data is fictional and never uses real user health information.
