# Meal Planner

- Expands the Ramadan Kitchen concept year-round using the rebuilt `meal_plan_entries` table (ceded from the old suhoor/iftar CHECK while preserving existing rows and columns).
- Slots: breakfast, lunch, dinner, snack, suhoor, iftar, custom (`custom_meal` label).
- Daily, weekly (7-day strip) and bounded monthly (≤62 day) queries; entries include linked recipe, servings, assigned spouse, guests, notes, leftover plan, prep task checklist, status (`planned/prepared/skipped`) and original leftover link.
- Generating a shopping list scales linked recipe ingredients by planned servings, aggregates identical name+unit quantities deterministically and adds categorized items to a chosen/default shared shopping list, skipping unchecked duplicates.
- Cooking a recipe can mark a linked meal entry prepared. Ramadan Kitchen remains at `/deen/kitchen`; `meal_plan_entries` is shared infrastructure.
- Limits: legacy `/date-ideas` catalog count remains exactly 165 (Phase 8 curated ideas are stored in the same `date_ideas` table with `in_review` status so only Our Life collections expose them). The legacy Ramadan Kitchen recipe route still uses its legacy recipe catalog while the new recipe library uses `recipes`; consolidation is a Phase 8.1 cleanup item.
