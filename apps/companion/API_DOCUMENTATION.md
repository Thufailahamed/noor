# API

This app runs the shared Worker (`workers/api`) as its own deployment, `configuration/wrangler.jsonc`.
Routes are those in `docs/API_DOCUMENTATION.md` at the repository root. No companion routes exist yet.

Local run, from `workers/api`:

```bash
npx wrangler d1 migrations apply DB --local --config ../../apps/companion/configuration/wrangler.jsonc
```

```bash
npx wrangler dev --config ../../apps/companion/configuration/wrangler.jsonc
```

Secrets are the same names as `workers/api/.dev.vars.example`. Nothing is deployed.

Known gap: the Google sign-in route returns to `noor://account`, so Google sign-in is switched off here.
