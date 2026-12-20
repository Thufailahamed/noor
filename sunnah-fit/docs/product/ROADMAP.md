# Product roadmap

## Phase 1 — Foundation (complete)

- Monorepo (pnpm + Turborepo), shared configs, strict TypeScript, ESLint, Prettier, Vitest.
- Shared domain packages: design tokens, shared types/catalog/localization/utils, Zod validation, typed API client, pure nutrition/fitness/islamic helpers, config/RBAC, server-side AI package, Drizzle schema + migrations + seed generator.
- Cloudflare Workers + Hono API with D1, auth architecture, ownership checks, rate limiting, logging redaction, CORS, validation, pagination, structured errors, 25 integration tests.
- Expo mobile app: architecture, design system, component library, navigation, auth demo flow, 25-step onboarding, dashboard, nutrition, scanner demo, fitness + active workout player, Ramadan/fasting, AI coach demo, progress/analytics, challenges, profile, settings, subscription preview, dev tools + design system showcase.
- Admin dashboard (server RBAC) and marketing website with honest status labelling.
- Documentation and Phase 1 status.

## Phase 2 — Connected intelligence & personalisation

1. **AI providers (server-side):** real multimodal food recognition, coaching, meal planning, workout planning behind `packages/ai` interfaces; streaming coach; structured outputs; tool calling with confirmation; usage metering, rate limits, cost budgets; safety review with qualified reviewers.
2. **Accurate prayer & fasting engine:** calculation methods, timezones, location permission flow, local moon-sighting/Hijri adjustments; replace all sample labels.
3. **Billing:** RevenueCat / App Store / Google Play integration; server-side receipt validation; entitlements from validated events; restore purchases; localised store prices; trials where eligible.
4. **Health platforms:** Apple HealthKit and Android Health Connect with explicit consent, minimal collection and sync cursors.
5. **Meal planning & recipes:** recipe builder, saved meals, personalised target-aware weekly plans, shopping lists, grocery workflows, verified food database with provenance.
6. **Adaptive fitness:** progression from completed sets, schedule-aware planning, licensed exercise media with proper rights, richer custom builder.
7. **Progress:** body measurements, private encrypted progress photos, transformation comparison, monthly reports, exportable PDFs.
8. **Sync:** automatic offline queue flush, conflict reconciliation, idempotent server endpoints, background sync.
9. **Notifications:** local/remote push with explicit permission timing, prayer/Suhoor/Iftar reminders, weekly recap.
10. **Auth hardening:** Better Auth or reviewed equivalent, email verification/reset delivery, Google/Apple OAuth, refresh token rotation, rate-limited auth.

## Phase 3 — Scale & community (planned)

- Multi-language activation (Arabic RTL, Indonesian, Malay, Urdu, Tamil, Bengali, Turkish, French) with reviewed translations and localized dates/currencies.
- Web companion experience, coach dashboards, richer admin content workflows and audit exports.
- Optional private community challenges without public religious rankings; no worship points.
- Advanced analytics, personalisation and retention experiments with privacy-preserving analytics (PostHog) and crash reporting (Sentry).
- Performance optimisation, international expansion, accessibility audit and store launch readiness.

## Guiding constraints for every phase

- Label estimates and demonstrations honestly.
- Never fake purchases, reviews, ratings, download counts or medical/religious endorsements.
- Keep sensitive health data private by default and minimise collection.
- Avoid extreme dieting/exercise incentives and public rankings of religious activity.
- Server-side keys only; mobile never holds provider/billing/database secrets.
