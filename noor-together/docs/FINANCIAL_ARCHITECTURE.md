# Financial Architecture

## Scope
Our Finances is a manual organization and planning tool. It does not hold, transfer or invest money, does not connect to bank accounts, does not provide investment advice, and does not create enforceable debts. All amounts are integer minor units; ledger calculations live in `packages/life/src/money.ts` and are unit-tested.

## Tables
`life_financial_preferences`, `financial_accounts`, `financial_transactions`, `expense_allocations`, `expense_settlements`, `budgets`, `budget_categories`, `recurring_expenses`, `recurring_expense_payments`, `savings_goals` (extended existing table linked to `shared_goals`), `savings_contributions`, `financial_obligations`, `obligation_payments`, `exchange_rate_snapshots`, `financial_audit_log`. Transaction edits/deletes append audit rows.

## Core rules
- Expense amount is stored positive; `kind` is expense/income/refund/adjustment. Refund allocations are stored negative so allocations reconcile with signed total. Income/adjustments remain positive; categories and totals distinguish them.
- Shared transactions require/allow equal, percentage (basis points summing to 10,000) or custom (exact integer minor units summing to total) splits. `income` mode returns `income_basis_unavailable` until both spouses voluntarily share income data. Default for a shared expense is equal split across the couple.
- Voluntary settlements are recorded only; no payment initiation or demanding reminders.
- Recurring bills use `recurring_expense_payments UNIQUE(recurring_id, due_date)` to prevent duplicates and advance the due date on manual confirmation. Bills are never auto-marked paid. Optional transaction creation from a confirmed payment is explicit.
- Reports default to shared records only; `includePrivate=1` includes only the caller's own private records, never the spouse's. Missing historical exchange-rate snapshots are flagged, never silently converted with current rates. CSV export is provided; printable PDF export is not implemented in this phase.
- Privacy is enforced in SQL queries and response serialization (see `FINANCIAL_PRIVACY_MODEL.md`).

## Remaining gaps
No bank/open-banking/payment integrations (explicit Phase 8 boundary). No PDF report export. Income-based split preferences UI is not built. Legacy Ramadan Kitchen hardcoded recipes remain separate from the new recipe table (documented).
