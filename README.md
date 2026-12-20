# NOOR

Your Intelligent Quran Companion. This repository holds the Quran app (`apps/quran`), the companion app (`apps/companion`) and the shared API, packages and database.

**Status:** early foundation. It is not ready for users. See [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md).

## Layout

| Path | Contents |
| --- | --- |
| `apps/quran/mobile` | Expo (React Native) app |
| `apps/quran/admin` | Next.js admin app (status page only) |
| `apps/quran/site` | Marketing site |
| `apps/companion` | NOOR Companion Expo app |
| `workers/api` | Hono API on Cloudflare Workers |
| `packages/quran-content` | Content provider interface and Quran Foundation adapter |
| `packages/validation` | Request schemas shared by clients and API |
| `packages/design-system` | Colour, spacing and type tokens |
| `database` | Drizzle schema, D1 migrations, reference seed |

## Run locally

Needs Node 22+ and pnpm 11.

```bash
pnpm install
```

```bash
pnpm db:migrate:local
```

```bash
pnpm db:seed:local
```

```bash
pnpm dev
```

The API listens on `http://localhost:8787` and the admin app on `http://localhost:3000`.

Quran content needs Quran Foundation credentials: copy `workers/api/.dev.vars.example` to
`workers/api/.dev.vars` and fill it in. Without them, content endpoints answer `503 content_not_configured` and recitation is unavailable.

Translations need their files in local R2, once:

```bash
pnpm translations:build
```

```bash
pnpm translations:publish --local
```

Mobile app (Arabic reading works with no server; to download translations, copy
`apps/quran/mobile/.env.example` to `apps/quran/mobile/.env`):

```bash
pnpm dev:mobile
```

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Documents

[Plan](docs/IMPLEMENTATION_PLAN.md) · [Architecture](docs/ARCHITECTURE.md) ·
[Database](docs/DATABASE_SCHEMA.md) · [API](docs/API_DOCUMENTATION.md) · [Security](docs/SECURITY.md) ·
[Deployment](docs/DEPLOYMENT.md) · [Content governance](docs/CONTENT_GOVERNANCE.md) ·
[NOOR Wave](docs/wave/README.md)
