# Leftovers and Meal Prep

The leftovers planner helps households record leftovers/freezer portions manually, plan batch cooking and reuse ingredients across meals. It makes no food-safety guarantees.

## Data and API
- `life_leftovers` stores title, optional quantity/unit, storage location (fridge/freezer/pantry/other), frozen flag, optional use-by note, source recipe/meal link, status (available/frozen/used/discarded) and notes.
- `GET/POST /life/leftovers`, `PATCH/DELETE /life/leftovers/:id`.
- `POST /life/meals/prep-plan` with week start/days returns suggested preparation batches from planned meals (prep minutes, servings, reused ingredients) and a notice.
- `POST /life/meals/reuse-suggestions` takes optional ingredient names or recorded leftovers and suggests recipes that reuse them with reasons.

## Mobile
`future/leftovers` records items, marks used/frozen/discarded, builds a weekly prep plan and requests reuse suggestions. It clearly states that storage conditions and food suitability are the user's responsibility.

## Limitations
No barcode scanning, image recognition, temperature tracking or expiry enforcement. Dates are user-entered hints only.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
