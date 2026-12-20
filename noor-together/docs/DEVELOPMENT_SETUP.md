# Development setup

## Requirements

Node 24, pnpm 11. iOS: Xcode and CocoaPods. Android: Android SDK and JDK 17.
If the `pnpm` command is broken on your machine, use `npx -y pnpm@11.21.0` in its place.

## Install

From the repository root:

```bash
pnpm install
```

## API (port 8791)

From `noor-together/services/api`:

```bash
pnpm db:migrate:local
```

```bash
pnpm db:seed:local
```

```bash
pnpm dev --port 8791
```

`.dev.vars` is optional (copy `.dev.vars.example`). Locally, email codes are printed in the API log and stored in `dev_outbox`.

## Mobile (Metro port 8082)

From `noor-together/apps/mobile`:

```bash
cp .env.example .env
```

```bash
pnpm ios
```

Android emulators reach the host at `http://10.0.2.2:8791`. Physical devices need your machine's LAN address. Expo Go is not supported; use a development build.

## Admin (port 3001)

From `noor-together/apps/admin`:

```bash
cp .env.example .env.local
```

```bash
pnpm dev
```

Register an account, set its email in `grant-admin.sql`, then from `services/api`:

```bash
pnpm exec wrangler d1 execute DB --local --file ../../apps/admin/grant-admin.sql
```

## Environment variables

| Where | Name | Purpose | Needed |
|---|---|---|---|
| mobile | `EXPO_PUBLIC_API_URL` | API address | yes |
| admin | `NEXT_PUBLIC_API_URL` | API address | yes |
| api var | `ENVIRONMENT`, `ALLOWED_ORIGINS`, `INVITE_BASE_URL`, `REQUIRE_VERIFIED_EMAIL`, `EXPO_PUSH_ENABLED` | set in `wrangler.jsonc` | yes |
| api secret | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google sign-in | optional |
| api secret | `APPLE_BUNDLE_ID` | Apple sign-in | optional |
| api secret | `RESEND_API_KEY`, `EMAIL_FROM` | email outside local | staging and production |
| api secret | `REVENUECAT_WEBHOOK_AUTH`, `REVENUECAT_PRODUCTS` | billing | optional |

## Keeping docs in sync

With the local API running, from `noor-together`:

```bash
node --experimental-strip-types scripts/gen-docs.mjs
```
