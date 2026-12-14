# Implementation plan

## What is needed from the owner

| Item | Needed for | Notes |
| --- | --- | --- |
| Quran Foundation client ID and secret | Translations, tafsir, audio | Pre-production data covers surahs 1 and 2 only. Production needs production credentials. |
| Public Privacy Policy and Terms of Use | Quran Foundation terms, both app stores | Must be publicly reachable. |
| Rights for each translation, tafsir and reciter | Showing or downloading them | Rights vary by work. |
| Cloudflare account (Workers Paid) | Deployment | Password hashing and Queues need the paid plan. |
| Apple Developer and Google Play accounts | Builds, purchases | |
| LLM provider key | Phase 4 | |
| Transactional email provider | Verification, password reset | |
| Scholar reviewer(s) | Source approval, AI release | No AI release without them. |

## Offline reading

Quran Foundation developer terms (read 2026-12-08, last updated 2026-11-20) forbid storing their content
for more than one week, except through their Content Sync API, and forbid shipping it as a bundled database.

1. **Arabic text: done.** The Tanzil Project Uthmani 1.1 text and metadata ship inside the app, unmodified,
   checked by SHA-256 in tests and at app start, credited with a link to tanzil.net. Chosen by the owner on
   2026-12-08.
2. **Translations and tafsir offline:** Content Sync only, refreshed at least every 7 days when online.
3. **Audio offline:** user requested downloads in app private storage, with credit, per the terms.

The Content Sync endpoints have not been located or verified yet.

## Architectural risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Provider terms or availability change | Content disappears | Provider interface; bundled canonical text |
| Terms forbid using their content to train or evaluate AI models | May limit the AI evaluation suite | Get written clarification; evaluate against separately licensed sources |
| Derived embeddings count as their content | Vectorize index limits | Index only sources whose licence allows it |
| AI states something false about the religion | Severe trust harm | Retrieval only from approved sources, citation validation, refusal, scholar review |
| Arabic font or shaping errors | Misrendered Quran text | Licensed font, page-by-page visual review before release |
| D1 limits (single writer per database, 10 GB, 100 bound parameters) | Write contention at scale | Short writes, pagination, split analytics out; revisit sharding before large scale |
| scrypt costs CPU and 32 MB per hash | Login cost, abuse | Rate limits per IP and per email; add Turnstile |
| Store billing complexity | Revenue loss or fraud | Evaluate RevenueCat against direct verification before Phase 6 |

## Phases

| Phase | Scope | Exit check |
| --- | --- | --- |
| 1 Foundation | Monorepo, apps, Worker, D1, migrations, shared packages, CI | lint, typecheck, tests, builds pass |
| 2 Quran | Content, reader (study and mushaf), audio, translations, bookmarks, offline | Text verified against source; reading works in aeroplane mode |
| 3 Users | Auth UI, profiles, preferences, sync queue, history, progress | Two devices converge without duplicates |
| 4 AI | Source registry, retrieval, Vectorize, chat, citations, safety, usage | Religious evaluation suite passes |
| 5 Hifz and Arabic | Plans, deterministic spaced repetition, vocabulary, lessons | Scheduling tests; verified sources only |
| 6 Monetisation | Store verification, server notifications, screens | Sandbox purchase, renewal, refund, restore |
| 7 Admin | Admin auth, RBAC, content and AI review, analytics | Role tests; audit log |
| 8 Launch | Performance, accessibility, security review, beta | Definition of done in the product brief |

## Phase 1 tasks

- [x] pnpm workspace, shared TypeScript and ESLint configuration
- [x] Quran content interface, reference validation, Quran Foundation adapter
- [x] Shared validation schemas and design tokens
- [x] D1 schema, first migration, reference seed
- [x] Hono Worker with D1, KV, R2 and rate limit bindings
- [x] Mobile and admin app shells
- [x] CI and gated deploy workflow
- [ ] Cloudflare resources created (needs the owner's account)

## Phase 2 tasks

- [x] Bundle and checksum the canonical Arabic text
- [x] Offline study reader, surah and juz navigation
- [x] Quran font (Amiri Quran) with a glyph coverage test
- [ ] Visual review of the rendered pages by a qualified reviewer
- [ ] Verify the remaining provider endpoints: translation, tafsir, recitation, search, Content Sync
- [ ] Translations, audio playback and repeat, mushaf mode, search, ayah action sheet

The text is read from the bundled file, not copied into a local database. Add SQLite content tables with
search and translations.
