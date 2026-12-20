# Ingredient Substitution Notes

No automatic ingredient substitution engine is included in Phase 8.1. Grocery aggregation and recipe reuse suggestions operate on declared ingredient names and explicit preferences only. Users may manually edit grocery preview items or replace suggested meals. Allergen filtering is best-effort tag matching and never guarantees allergen-free food. See [GROCERY_ASSISTANT.md](GROCERY_ASSISTANT.md) and [MEAL_RECOMMENDATIONS.md](MEAL_RECOMMENDATIONS.md).

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
