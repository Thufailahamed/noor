# Expense Splitting

- Modes: `equal` (default for shared expenses), `percentage` (basis points, must total 100%), `custom` (exact minor-unit amounts, must sum exactly), and reserved `income` (rejected with `income_basis_unavailable` until both spouses voluntarily share relevant income information).
- Participant validation ensures only active couple members participate; stored rows in `expense_allocations` are unique per (transaction, user).
- API returns the calculation breakdown: per-user share_minor, mode and percentage_bp. The mobile transaction view displays each spouse's share and percentage.
- Editing a transaction's amount/kind recomputes equal/percentage allocations (preserving stored percentages when the participant set is unchanged) and rejects custom splits unless new amounts are supplied.
- Refunds produce negative shares; adjustments/income are recorded positively and are not expense allocations.
- Settlements (`expense_settlements`) are voluntary records linking optionally to a shared transaction; no money moves and no automatic demanding reminders are sent.
- Explicit non-goal: allocations are not a legally enforceable debt.
