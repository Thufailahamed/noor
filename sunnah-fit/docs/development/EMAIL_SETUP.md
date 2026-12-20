# Transactional email setup

Email verification and password reset work locally with the built-in **dev provider** and work in deployed environments with **Resend**.

## Provider abstraction

`apps/api/src/services/email.ts` exposes `sendTransactionalEmail(env, template, to, payload)` and `buildEmailMessage`.

Provider selection:
- `EMAIL_PROVIDER=dev`: allowed only when `ENVIRONMENT !== 'production'`. Emails are kept in an in-memory dev outbox (last 50) and API responses may include a `devCode`/`devResetCode` **only in non-production**. Verification codes are never written to console logs.
- `EMAIL_PROVIDER=resend` (or `RESEND_API_KEY`/`EMAIL_PROVIDER_API_KEY` configured): sends via `POST https://api.resend.com/emails` using `EMAIL_FROM_ADDRESS`. API keys are read from Worker vars/secrets only.
- Missing/unconfigured provider in production: `sendTransactionalEmail` returns `{ sent: false, provider: 'unavailable' }`; accounts can still be created and users can request a resend after configuration. No codes are exposed.

## Templates (responsive HTML + plain text, Phase 2 brand tokens)

1. `verify_email` — 6-digit verification code, 10-minute expiry
2. `welcome` — after verification/OAuth signup
3. `password_reset` — 6-digit reset code, 10-minute expiry
4. `password_changed` — session protection notification
5. `security_notification` — generic security notice
6. `account_deletion` — deletion confirmation + separate app-store subscription note

Templates never include passwords or tokens and never use fabricated reviews/claims.

## Resend configuration

1. Create a [Resend](https://resend.com/) account and API key.
2. Verify a sending domain (SPF/DKIM) and choose `EMAIL_FROM_ADDRESS`, e.g. `Sunnah Fit <no-reply@yourdomain.com>`.
3. Set server-side variables in `apps/api/.dev.vars` or Wrangler secrets:
```bash
EMAIL_PROVIDER=resend
EMAIL_PROVIDER_API_KEY=re_...
RESEND_API_KEY=re_...        # optional fallback supported by the code
EMAIL_FROM_ADDRESS=Sunnah Fit <no-reply@yourdomain.com>
```
`.env.example` and `wrangler.jsonc` already set `EMAIL_PROVIDER=resend` for staging/production configs; the actual key must be added as a secret (`wrangler secret put EMAIL_PROVIDER_API_KEY --env production`).

## Local development

`.env.example` / `wrangler.jsonc` local defaults use `EMAIL_PROVIDER=dev`.
- Local API responses for `/api/v1/auth/sign-up`, `/api/v1/auth/resend-verification`, `/api/v1/auth/forgot-password`, and `/api/v1/account/email` include a `devCode`/`devResetCode` only in dev/test environments.
- The mobile verify-email and forgot/reset screens show a tappable "Local development code" helper when `mobileConfig.devToolsEnabled` is true and the API provided a code.
- Tests use `devCode` from the API responses; no real emails are sent.

## Flows

- Verification code expiry 10 minutes; max 5 attempts; single use; requesting a resend invalidates prior codes and has a 60s cooldown.
- Password reset always returns a generic accepted response; resets revoke all active sessions and send a `password_changed` notice.
- Never send real emails or create external provider accounts without explicit authorization. External Resend delivery is **not verified** in this environment.
