# NOOR Companion

Little steps. Lifelong faith.

A companion-centred Muslim app built from the NOOR Quran app (`apps/quran/mobile`). Early build: not ready for release.

[Lulu reference build, asset workflow, voice setup and release checklist](LULU.md)

## Run

From the repository root:

```bash
pnpm install
```

```bash
pnpm --filter @noor/companion ios
```

Android: `pnpm --filter @noor/companion android`.

Quran content that needs a server (translations, tafsir, recitation) needs this app's own API. See
`configuration/wrangler.jsonc` and copy `.env.example` to `.env`.

## Check

```bash
pnpm --filter @noor/companion typecheck && pnpm --filter @noor/companion test && pnpm exec eslint apps/companion
```

## Documents

[Product](PRODUCT_SPEC.md) · [Plan](IMPLEMENTATION_PLAN.md) · [Progress](PROGRESS.md) ·
[Architecture](ARCHITECTURE.md) · [Database](DATABASE_SCHEMA.md) · [API](API_DOCUMENTATION.md) ·
[Design](DESIGN_SYSTEM.md) · [Character](CHARACTER_SYSTEM.md) · [AI](AI_ARCHITECTURE.md) ·
[Religious content](RELIGIOUS_CONTENT_POLICY.md) · [Security](SECURITY.md)
