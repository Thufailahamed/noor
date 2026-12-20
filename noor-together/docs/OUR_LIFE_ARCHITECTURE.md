# Our Life Architecture (Phase 8)

## Purpose and boundaries
Our Life is the shared everyday layer of NOOR Together: calendars, tasks, household work, shopping, meals, finances, future planning, travel, documents, family, decisions and reviews. It is built inside the existing monorepo and reuses authentication, pairing, couple membership isolation, private media, realtime Durable Objects, notifications, queues, entitlements and the existing Next.js admin console. No new microservices, paid AI providers or bank integrations were introduced.

## Layers
- **`@noor-together/life`** (`packages/life`): pure, deterministic domain logic with no network or database access. It owns fixed-precision money/currency arithmetic, deterministic expense allocation, budget summaries, recurring estimates/dates, savings projection, historical rate conversion, calendar visibility/DST-safe recurrence expansion/ICS, product classification, grocery aggregation, recipe scaling, offline queue reconciliation and all original catalogs (340 artwork metadata entries, recipes, packing/date/dream/family/maintenance templates, 20 planning-room objects).
- **D1 (`0025_our_life.sql`)**: additive migration extending existing Phase 3–7 tables (`calendar_events`, `shared_tasks`, `shared_goals`, `goal_milestones`, `savings_goals`, `dream_boards`, `couple_date_ideas`, `meal_plan_entries`) and adding the required domain tables. `grocery_items` are migrated into the canonical `shopping_lists` / `shopping_list_items` tables. No binary documents live in D1.
- **API (`services/api/src/routes/life-*.ts`)**: Hono routes validated with Zod schemas in `@noor-together/validation`. Every route derives couple identity from the session (`requireCouple`) and enforces per-resource visibility in SQL and handlers. Realtime broadcasts carry IDs and neutral statuses only, never private financial/calendar/document data.
- **Shared client**: `@noor-together/types` DTOs and `@noor-together/api-client` `api.life.*` namespace.
- **Mobile**: `apps/mobile/src/features/life/*` live screens mapped into the existing `future` route module and opened from the Journey tab card plus seeded virtual-home object actions; no new primary tab was added. Shared original procedural SVG art is in `packages/ui/src/life-art.tsx`.
- **Admin**: `/admin/life/*` API routes and `life-overview` / `life-studio` Next.js sections. Only catalogs, aggregate counts, templates, provenance/licensing and audit logs are exposed.

## Ownership and visibility model
Most couple-owned tables use `couple_id`. Personal records additionally carry `owner_id` and `visibility` (`private`/`personal` or `shared`). A row is visible to a spouse only when visibility is shared (or explicitly invited/accepted in participant flows). Private rows of the other spouse are filtered in the database query itself before serialization, including dashboard, lists, reports, exports and realtime. See `OUR_LIFE_PRIVACY_ARCHITECTURE.md`.

## Modules
| Domain | Primary tables | API prefix | Mobile screen |
| --- | --- | --- | --- |
| Dashboard | `life_dashboard_preferences` | `/life/dashboard` | `future/overview` |
| Calendar | `calendars`, `calendar_shares`, `calendar_events`, `calendar_event_participants`, `calendar_recurrence_rules`, `calendar_event_attachments`, `calendar_external_connections` | `/life/calendars`, `/life/events`, `/life/ics/*` | `future/calendar`, `future/calendar-integrations` |
| Tasks | `shared_tasks`, `task_lists`, `task_categories`, `task_assignments`, `task_checklist_items`, `task_comments`, `task_completion_history` | `/life/tasks`, `/life/task-lists`, `/life/task-assignments` | `future/tasks` |
| Household | `household_responsibilities`, `household_responsibility_completions`, `household_routines`, `household_routine_items`, `household_routine_completions`, `household_inventory`, `household_maintenance`, `household_service_records` | `/life/responsibilities`, `/life/routines`, `/life/inventory`, `/life/maintenance` | `future/household`, `future/routines`, `future/inventory`, `future/maintenance` |
| Shopping & pantry | `shopping_lists`, `shopping_list_items`, `shopping_categories`, `product_dictionary`, `shopping_templates`, `shopping_item_mutations`, `pantry_items` | `/life/shopping/*`, `/life/pantry`, `/life/sync/push` | `future/shopping`, `future/shopping-mode`, `future/pantry` |
| Meals & recipes | `recipes`, `recipe_ingredients`, `recipe_steps`, `recipe_collections`, `recipe_collection_items`, `meal_plan_entries`, `life_recipe_favorites` | `/life/recipes`, `/life/meals/plan`, `/life/recipe-collections` | `future/meals`, `future/recipes`, `future/cooking` |
| Finances | `life_financial_preferences`, `financial_accounts`, `financial_transactions`, `expense_allocations`, `expense_settlements`, `budgets`, `budget_categories`, `recurring_expenses`, `recurring_expense_payments`, `savings_goals`, `savings_contributions`, `financial_obligations`, `obligation_payments`, `exchange_rate_snapshots`, `financial_audit_log` | `/life/finances/*`, `/life/budgets`, `/life/recurring`, `/life/savings-goals`, `/life/obligations`, `/life/exchange-rates` | `future/finances`, `future/budgets`, `future/recurring`, `future/savings`, `future/financial-reports`, `future/obligations` |
| Future planning | `shared_goals` (goal records), `goal_milestones`, `life_goal_checklist_items`, `life_goal_updates`, `life_goal_links`, `dream_boards`, `dream_board_elements`, `dream_board_templates`, `life_roadmap_entries` | `/life/goals`, `/life/dreams`, `/life/roadmap` | `future/goals`, `future/dreams`, `future/roadmap` |
| Date planner | `life_date_collections`, `life_date_collection_items`, `date_ideas` (shared store), `couple_date_ideas`, `date_plan_tasks` | `/life/dates/*` | `future/dates` |
| Travel | `trips`, `trip_members`, `trip_itinerary_items`, `trip_reservation_references`, `trip_saved_places`, `trip_packing_lists`, `trip_packing_items`, `trip_budget_items`, `trip_expense_links`, `packing_templates`, `packing_template_items` | `/life/travel/*` | `future/travel`, `future/trip` |
| Documents & family | `vault_documents`, `vault_document_sharing_events`, `family_contacts`, `family_occasions`, `family_visits`, `family_gift_ideas`, `family_plans`, `family_plan_items`, `family_planning_templates` | `/life/documents`, `/life/family` | `future/documents`, `future/family` |
| Collaboration | `shared_decisions`, `decision_options`, `decision_criteria`, `decision_responses`, `decision_comments`, `life_review_sessions`, `life_review_items`, `weekly_review_templates` | `/life/decisions`, `/life/reviews` | `future/decisions`, `future/review` |
| Reminders & inbox | `life_reminders`, `life_reminder_deliveries`, `life_reminder_preferences`, `life_activity_items`, `life_sync_receipts` | `/life/reminders`, `/life/reminder-preferences`, `/life/activity` | `future/reminders` |
| Room & catalogs | `home_object_actions` (Phase 8 actions), `life_artwork_assets`, `life_templates`, `life_admin_versions`, `life_admin_settings` | `/life/catalogs`, `/admin/life/*` | `future/planning-room` |

## How to add a planning module safely
1. Add tables (additive, couple_id FK, visibility/owner columns where personal data exists) to a new migration file; never place binaries in D1.
2. Add pure calculations/catalog builders to `packages/life` with unit tests.
3. Add Zod schemas in `packages/validation/src/life.ts` and DTOs in `packages/types/src/life.ts`.
4. Implement routes in `services/api/src/routes/life-*.ts` using `register`, `requireUser`, `requireCouple`, `readBody`, explicit visibility filters in SQL, `publish` (IDs only) when shared and `addActivity` only for meaningful invitations.
5. Add methods to `api.life` in `packages/api-client/src/index.ts`.
6. Add a live screen in `apps/mobile/src/features/life/`, map it explicitly in `journey.tsx` and `manifest.ts` (`future` group), and add `screens.future.<screen>.title` and `.intro` to `en.ts`.
7. Add an API integration test covering spouse access, third-couple isolation and privacy.
8. Document limits honestly. Never mark an unverified external integration as working.

## How to add templates, artwork metadata or calculators
- Templates: add to the catalog builders in `packages/life/src/catalog.ts`, regenerate `database/seeds/our_life.sql` with `tsx noor-together/scripts/generate-life-seed.mts`, or create/update through `/admin/life/templates` (drafts, version snapshots, rollback, audit). Every published asset needs provenance and license.
- Artwork: add metadata (category, slug, name, artKey, provenance, license) and an original procedural renderer case in `packages/ui/src/life-art.tsx`; never use third-party or generated religious imagery.
- Financial calculators: use integer minor units and helpers in `packages/life/src/money.ts`; never introduce floating-point ledger math. Label assumptions explicitly and default savings return assumptions to zero.

## Integration reuse
- **Together Time**: review sessions accept an optional `togetherSessionId`; mobile links to `/connect/together`.
- **Our Memories**: date plans accept a linked `memoryId`; travel links to `/memories/travel`; monthly reviews include selected shared memories only.
- **Ramadan Kitchen**: year-round meal planner shares the rebuilt `meal_plan_entries` table; Ramadan Kitchen remains available at `/deen/kitchen`. Legacy `/date-ideas` stays at its original 165 published ideas; Our Life curated ideas share `date_ideas` storage with `in_review` status.
- **Media**: documents and household receipts reuse `media_assets`, private R2 storage and the memory media upload pipeline.
- **Notifications / realtime / jobs**: new neutral categories and ID-only realtime events; hourly reminder dispatch runs inside the existing cron trigger, not per-user processes.
