# Connection Testing Guide

## Automated suites

Run from `noor-together/` (pnpm wrapper is broken on this machine; use the local bins shown):

```bash
# Database migrations, constraints and seeded content invariants
node --test database/test/migrations.test.mjs

# API Worker tests in Miniflare/D1 (8 files, 63 tests)
cd services/api && ../../../node_modules/.bin/vitest run

# Mobile navigation, themes and Connect dictionary coverage (4 files, 26 tests)
cd apps/mobile && ../../../node_modules/.bin/vitest run

# Typechecks / builds
TSC=../../../node_modules/.bin/tsc
(cd apps/mobile && $TSC -p tsconfig.json --noEmit && ./node_modules/.bin/expo export --platform ios --platform android --output-dir dist)
(cd apps/admin && ../../../node_modules/.bin/tsc -p tsconfig.json --noEmit && ./node_modules/.bin/next build)
(cd services/api && ../../../node_modules/.bin/tsc -p tsconfig.json --noEmit && ./node_modules/.bin/wrangler deploy --dry-run --outdir dist --env="")
```

## What is covered

| Area | Tests |
|---|---|
| Daily questions | couple-level assignment, time zone date, drafts private/restored, skip/replace no-repeat no-penalty, concurrent submission single reveal event/reward, edit/withdraw/after-reveal blocks, reactions, follow-ups, extra questions, history redaction, reports |
| Recommendations | sensitivity gating, interest/stage/saved boosts, skipped/avoid penalties, recent-category diversity, pacing, seen exclusion, timezone/DST conversion helpers |
| Mutual reveal privacy | hidden body across daily/history/export/overview; third couple 404/empty; notifications generic; realtime content-free (existing realtime test) |
| Library | 18 categories, ≥2,300 total, ≥504 published, 12 packs, discovery shelves, search, saved/favorites personal, pack start, extra answer reveal, settings update/reset, sensitive extra blocked then allowed |
| Moods | 16 definitions, private vs shared isolation, partner visibility, reactions owner/third-couple rules, revoke sharing removes visibility/reactions, journal own-only, reflections private/shared, delete, weekly summary |
| Letters | 11 stationery, draft isolation, send notification neutral, open/delivered, save collection, author delete, third-couple 404, future letter scheduling/secrecy/edit/idempotent cron delivery/open/cancel/unlink cancel |
| Interactions & appreciation | 17 definitions/5 hug variants, send/seen/react recipient-only, reaction note to chat, home actions/gifts, 18 prompts, send/save memory, timeline, unrevealed question memory blocked |
| Messaging | idempotent clientId, 403 solo/no couple, reply validation, reactions, cursor pagination, search, delete for everyone/me, read receipts on/off, photo attachment validation, gallery, cross-couple isolation |
| Journeys | 10 catalog, shared progress, start idempotency, ordering lock, pause/resume, skip, reflections shared, completion reward once, restart, third-couple isolation |
| Rituals | 3 templates, personal settings, completion records, shared history, invalid key 404 |
| Preferences | 8 categories/32 definitions/16 questions, discovery responses, private default, opt-in sharing, edit history, suggestions, third-couple edit blocked/delete |
| Settings & reminders | notification toggles, quiet hours, privacy/read-receipt/sensitivity/timezone settings, personal isolation, opt-in reminder once per day, privacy policy metadata |
| Admin | draft→review→publish, editor cannot review, version snapshot on edit, translation workflow, CSV/JSON import validation/duplicates/category errors, catalog upsert, journey review note required, report resolve, forbidden/private endpoints absent |
| DB invariants | 18 published categories, 2,300 generated questions + legacy, 504 published non-sensitive reviewed questions, zero duplicate text, metadata completeness, catalogs, packs 12×18, journeys 10 with one activity per day, home actions, uniqueness constraints (daily per date, answers per user, message sender/clientId) |
| Mobile | manifest copy for every screen, feature registration, component for every screen, every literal route valid, safe route allow-list, Connect literal dictionary coverage, theme contrast (ocean/rose light/dark), local artwork for games |

## Two-account / third-account manual QA

1. Seed local D1: apply migrations (`wrangler d1 migrations apply DB --local`) and run seed files in order: `reference.sql`, `questions.sql`, `connection_content.sql`. Start API with `wrangler dev`.
2. Register two accounts, pair them, and register a third account paired with a fourth (unrelated couple).
3. Verify with Account A/B: daily question same id; A answers → B sees only "partner answered" with no body in UI/network; B answers → both reveal in real time.
4. Verify third couple cannot read/write any A/B ids (questions, letters, moods, messages, journeys, preferences, reports).
5. Verify offline: toggle airplane mode while composing an answer draft/message/letter draft; drafts persist on screen/outbox; reconnect retries message without duplicate (same clientId).
6. Verify themes: ocean light/dark for husband, rose light/dark for wife; check Connect hero, letters, moods, hugs, chat, timeline, settings.
7. Accessibility: VoiceOver/TalkBack labels on hero, mood grid, chips, buttons; dynamic type max sizes; reduced motion disables reveal/pulse animations; touch targets ≥44; non-color-only states (answered check labels, pills with text).
8. Keyboard: question answer screen, note composer, future letter composer, chat composer avoid keyboard overlap; chat scrolls.
9. Check unlink: both lose access, realtime sockets close, scheduled letters cancel, future letters inaccessible, surviving spouse data remains until 30-day purge.
10. Check future-letter delivery by setting `deliver_at` in past in local DB and invoking cron (`wrangler dev --test-scheduled` / `curl "http://localhost:8791/__scheduled?cron=0+*+*+*+*"`).

## Automation still recommended

- Native Detox/Maestro flows for the 42 consolidated screens on iOS + Android (existing Maestro files cover sign-up/tabs only).
- Component tests and visual regression for dark mode/tablets/large font sizes.
- Load tests for WebSocket + messaging at scale.
- Real push/Expo credentials integration test.
