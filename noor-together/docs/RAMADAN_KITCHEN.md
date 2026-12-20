# Ramadan Kitchen

Shared meal planning transformed into a calmer weekly kitchen experience. Phase 6 meal/grocery tables are extended additively; no medical or nutritional claims are made.

## Data model changes

- `meal_plan_entries` gained `leftover_plan TEXT` and `prep_tasks TEXT DEFAULT '[]'` (array of `{id,label,done}`).
- New `deen_user_recipes`: `id`, `couple_id`, `created_by`, `title`, `meal` (`suhoor|iftar|both`), `collection`, `summary`, `ingredients` JSON, `steps` JSON, `allergens` JSON, `food_safety`, timestamps.
- New `deen_recipe_favorites`: per-user favorited recipe keys.
- Existing `grocery_items` reused for the shared list.

## Recipes

`RECIPES` in `services/api/src/routes/deen-ramadan.ts` now exposes **16 original recipes** with collections: quick-iftar, simple-suhoor, family, traditional, light, desserts, drinks; multiple regional inspirations (Universal, Middle Eastern, South Asian, North African) and explicit allergen + food-safety notes. Collections are presented as inspiration, not an assumption that all Muslim households share one cuisine.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/deen/meals/recipes?collection=&meal=&search=` | Original + shared household recipes with per-user `favorite` flags, collections, notice. |
| GET | `/api/v1/deen/meals/recipes/:key` | One original (`key`) or household recipe (`user:<id>`; couple-scoped 404 otherwise). |
| POST | `/api/v1/deen/meals/recipes` | Create shared household recipe (couple). |
| PATCH/DELETE | `/api/v1/deen/meals/recipes/:id` | Edit/delete a shared household recipe (couple only). |
| POST/DELETE | `/api/v1/deen/meals/recipes/:key/favorite` | Toggle private favourite. |
| POST/PATCH | `/api/v1/deen/meals` | Create/edit meal incl. `leftoverPlan`, `prepTasks`, servings, guests, assignee, linked recipe validation (original or household). |
| GET/POST/PATCH/DELETE | existing `/api/v1/deen/meals/groceries` | Shared grocery list. |

## Mobile (`/deen/kitchen`)

- Weekly strip (Monday–Sunday around selected date) with dots for planned meals; day selector; day meals with prep-task checkboxes, leftover plan, servings/guests/assignee.
- Add meal form with linked recipe picker (autofills title), servings, guests, prep tasks (one per line), leftover plan.
- Shared grocery list with check/remove.
- Recipe collections chips, search, expandable recipe details (ingredients, steps, allergens, food safety), favourite toggle, "Use in meal plan" and household recipe add/delete form.
- Honest reminders: shared with spouse; no medical/nutritional claims; ingredient scaling guidance is textual only (structured quantity scaling is not modelled).

## Integration points

Meal plans, groceries, leftovers, prep tasks and household recipes are ready for Phase 8 household management (shopping, calendars, chores). No bank/delivery integrations exist.

## Verification limits

API tests cover recipe expansion/collections/regions, favourites per user, household recipe sharing/isolation, meal leftovers/prep tasks, assignee validation and recipe linking. Device UI and real-time two-device sync were not run.
