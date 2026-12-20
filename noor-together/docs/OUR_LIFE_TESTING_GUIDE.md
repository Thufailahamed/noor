# Our Life Testing Guide

## Commands
```bash
corepack pnpm --filter @noor-together/life test
corepack pnpm --filter @noor-together/api exec vitest run test/phase8.test.ts
corepack pnpm --filter @noor-together/api test
node --test noor-together/database/test/migrations.test.mjs
corepack pnpm --filter @noor-together/mobile test
corepack pnpm --filter @noor-together/api run build
corepack pnpm --filter @noor-together/admin run build
corepack pnpm --filter @noor-together/mobile run build
```
Seed data generator: `node_modules/.bin/tsx noor-together/scripts/generate-life-seed.mts`.

## Automated coverage
- **Domain (`packages/life/test/life.test.ts`):** currency parsing/formatting USD/AED/KWD/JPY precision; rounding; allocations (zero/negative/refund/custom/percentage); budget summary; recurring estimates/date clamping; savings projection default zero return/hypothetical/scenario/required contribution; historical exchange-rate conversion and missing rates; calendar visibility masking, DST wall-clock preservation, recurring daily/weekly/monthly/yearly bounds, ICS round-trip; product dictionary classification/all 13 categories; grocery dedupe; recipe scaling; offline queue idempotency/conflict; catalog counts (340 artwork entries; 10 recipe collections; 7 packing templates; 20 room objects; 30+ templates).
- **Database (`migrations.test.mjs`):** migrations+seeds twice, foreign keys valid, 340 artwork counts/provenance/licence, product dictionary/shopping categories, recipes/collections, packing/dream/family/date collections, 30+ published templates, seeded home interactions, no personal/couple rows seeded, financial constraints (private default, unique allocation, duplicate recurring payment rejected, shopping mutation uniqueness, document high-risk category check, private document default, obligation remaining ≤ original).
- **API (`test/phase8.test.ts`, 13 tests):** dashboard/customization; private vs shared event visibility, availability masking, invite/respond, revocation, ICS export/import dedupe, external provider 501, third-couple isolation, unpaired invite rejection; mutual task assignment accept/decline, checklists/comments, recurrence, private task; responsibility rotation/history/pause, routines, inventory serial privacy, maintenance service history; shopping categories/manual correction/conflict/idempotent offline sync/templates/pantry confirm/third-party isolation; recipes/cooking scaling/meal plan/grocery generation/prepared version conflict; finance privacy, exact splits, budgets shared-vs-private aggregation, recurring manual confirmation/dedupe, rate snapshot conversion/missing rates, reports shared-only vs includePrivate, CSV, settlements, savings privacy/contributions/projection/hypothetical, obligations, audit log/update conflict/delete; goals/milestones/dreams board conflict/dates/calendar integration; travel invitations/packing template/itinerary calendar/shared-only actual spend/individual packing privacy/private trip; document privacy/share/revoke/high-risk upload disabled/R2 file download/revoke; family contacts/private plan/share/item; decisions private vote until both respond/mutual reveal/weighted scores/comments/finalize; review shared-only summary/private item exclusion/complete/monthly; reminders hourly dispatch/duplicate/quic-hours deferral/snooze/preferences; admin restriction/catalog-only/version/rollback/audit; unlink cancellation and access revocation.
- **Mobile (`apps/mobile/test/life.test.ts` + navigation):** design palette, 10 locales incl. Bengali, 32 future screens live/couple/feature/copy/component, artwork/templates, honest copy checks.

## Manual QA checklist still required
Two authenticated spouse accounts + unrelated third account + restricted admin: create/invite/accept calendar event across two devices; offline shopping mode airplane-mode check/reconnect; meal plan → shopping list; shared budget/expense/split/savings; dream board drag/nudge; weekly review; virtual home object links; Azure Blue and Blossom Pink light/dark; RTL (Arabic/Urdu), Bengali fallback, dynamic type, screen readers, reduced motion, small screens; document download; admin studio permissions.

## Known untested
Native iOS/Android device/simulator runs (no screenshots/recordings from this phase), real push delivery, live OAuth calendar providers, production D1/R2 scale, external rate/maps/barcode providers.
