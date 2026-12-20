# Deployment

Production is deployed; staging has not been created. These steps need your Cloudflare account (Workers Paid plan).
Run them from `workers/api`, once for `staging` and once for `production`.

1. Sign in: `pnpm exec wrangler login`
2. Create resources:

   ```bash
   pnpm exec wrangler d1 create noor-staging
   ```

   ```bash
   pnpm exec wrangler kv namespace create CACHE --env staging
   ```

   ```bash
   pnpm exec wrangler r2 bucket create noor-media-staging
   ```

3. Put the D1 and KV IDs into `wrangler.jsonc` in place of `REPLACE_WITH_...`.
4. Set `ALLOWED_ORIGINS` to the admin app origin.
5. Set secrets: `pnpm exec wrangler secret put QF_CLIENT_ID --env staging`, then `QF_CLIENT_SECRET`
   and `QF_SCOPE`: `content.quran.read content.audio.read content.sync.read content.tafsirs.read content.hadith.read content.answers.read`, or `content` for older
   credentials.
6. Apply migrations: `pnpm db:migrate:remote`
7. Seed reference data:
   `pnpm exec wrangler d1 execute DB --remote --env staging --file ../../database/seeds/reference.sql`
8. Deploy from the repository root: `pnpm deploy:staging`

For production use `--env production` and `pnpm deploy:production`.

Production exists at <https://noor-api-production.thufailahamed627.workers.dev> (`GET /health` reports
`contentConfigured`). Build the store app with `EXPO_PUBLIC_API_URL` set to that address.

## Google sign-in

Create a **Web application** client in [Google Auth Platform](https://console.cloud.google.com/auth/clients).
Add the exact Worker callback to the client's authorized redirect URIs. For production use
`https://noor-api-production.thufailahamed627.workers.dev/api/v1/auth/google/callback`.
For a local simulator, run `pnpm dev:api --port 8788` and use
`http://localhost:8788/api/v1/auth/google/callback`.

Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `workers/api/.dev.vars` locally
or as Worker bindings for the target environment. Keep the client secret on the Worker. Apply the D1 migrations
before deploying the API. Rebuild the iOS and Android development or release app with `expo-web-browser`.

An existing email-account owner signs in with their password first and connects the matching Google account from
the Account screen. A new Google user can create a Noor account directly through **Continue with Google**.

## AI Study

AI Study answers `503` until the Worker has a key. Do not enable it in production before a scholar has reviewed
answers, a spend limit is set, and the privacy policy names Anthropic. The API must also be redeployed with this
code. Then, from `workers/api`:

```bash
pnpm exec wrangler secret put ANTHROPIC_API_KEY --env production
```

For local development, put the key in `workers/api/.dev.vars`.

## Translations

Build the files, then upload them to the environment's R2 bucket before deploying the API:

```bash
pnpm translations:build
pnpm translations:publish --env staging
```

`build` downloads from QuranEnc.com and rewrites the catalog. If the catalog changes, review and commit it
before publishing. For local development use `pnpm translations:publish --local`.

## GitHub Actions

`ci.yml` checks every pull request. `deploy.yml` is started by hand. Add `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` as environment secrets and require reviewers on the `production` environment.

## Admin app

Set `API_URL`. No hosting target is configured yet; choose Vercel or Workers (OpenNext) in Phase 7.

## Mobile

Run `pnpm --filter @noor/mobile ios` or `android`. Store builds need Apple and
Google accounts and EAS or local signing. Bundle ID and package are `app.alnoor.mobile`: confirm you control
the name before publishing.

Set `EXPO_PUBLIC_API_URL` (see `apps/quran/mobile/.env.example`) to the deployed API before building the app.
Without it the app cannot download translations or play recitation.

## Subscriptions

Follow the [RevenueCat setup and release checklist](SUBSCRIPTIONS.md) before enabling the mobile paywall.

## Rollback

`pnpm exec wrangler rollback --env <env>` restores the previous Worker version. It does not undo
migrations; keep migrations backward compatible with the previous Worker.
