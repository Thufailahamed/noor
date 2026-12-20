# Budget Engine

- `budgets` support monthly or custom periods, currency, personal/shared visibility, optional rollover and optional alerts; `budget_categories` store integer planned and explicit rollover minor units per category.
- Budget detail computes actuals from transactions inside the period:
  - shared budget → only `visibility='shared'` transactions (never a spouse's private row).
  - personal budget → caller's visible transactions (shared + own private).
- Rollover: when enabled, previous matching budget (same couple/name/visibility/owner) category remaining is carried into the current category; explicit `rollover_minor` is also added. No recursive unbounded rollover.
- `summarizeBudget` returns planned, actual, remaining, rollover applied, utilization basis points per category, and neutral `overBudget` flags. Mobile copy avoids shame-based warnings; alerts can be disabled (`alert_enabled`).
- API supports creating budgets with category lines, editing settings, upserting a category plan and archiving; mobile budgets screen shows progress bars plus tabular figures.
- Not implemented: PDF budget export, automatic budget alert notifications, multi-currency budget lines (budget currency is single; cross-currency transactions aren't auto-converted into budget actuals).
