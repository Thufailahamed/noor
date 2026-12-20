# Deployment guide

Nothing has been deployed. Every step below needs explicit authorization.

## One-time setup per environment (staging shown)

1. Workers Paid plan (scrypt CPU time).
2. From `services/api`, create resources and put the D1 id into `wrangler.jsonc`:

```bash
pnpm exec wrangler d1 create noor-together-staging
```

```bash
pnpm exec wrangler r2 bucket create noor-together-media-staging
```

```bash
pnpm exec wrangler queues create noor-together-push-staging
```

3. Set secrets with `pnpm exec wrangler secret put <NAME> --env staging` (email is required, since verification is on).
4. Set `ALLOWED_ORIGINS` to the admin URL.

## Release

```bash
pnpm exec wrangler d1 migrations apply DB --env staging --remote
```

```bash
pnpm exec wrangler d1 execute DB --env staging --remote --file ../../database/seeds/reference.sql
```

```bash
pnpm deploy:staging
```

Migrations are forward-only. Back up D1 before changing a populated database.

## Admin

Build with `NEXT_PUBLIC_API_URL` set; host behind access control. Read the gaps in [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) first.

## Mobile

Needs an EAS project (push tokens need its `projectId`), Apple and Google developer accounts, app records for `app.noor.together`, Sign in with Apple capability, APNs and FCM credentials, store privacy declarations and a privacy policy URL.

## Push

Set `EXPO_PUSH_ENABLED=true` and enable the `push.delivery` flag, after testing on devices.
