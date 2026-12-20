# Financial Privacy Model

## Default
Every financial record is `private` unless the user explicitly selects `shared` at creation/update. Visibility is enforced in SQL `WHERE (visibility='shared' OR owner_id=?)`; spouse-private rows are never fetched for dashboard, lists, overview, budgets, reports, CSV exports, realtime or admin endpoints.

## Rules by resource
- **Transactions/allocations:** private owner-only; shared visible to both. Allocation breakdown visible only with the shared transaction. Shared budget actuals aggregate only `visibility='shared'` transactions; private transactions never leak into shared totals.
- **Accounts:** manual accounts private by default; shared account summaries optional.
- **Recurring bills / obligations:** private by default; shared summary optional. Payment confirmations do not notify or expose private amounts.
- **Savings goals / contributions:** private or shared per goal; contributions inherit goal visibility. Shared contributions create a neutral inbox item without amount in the notification.
- **Budgets:** `personal` budget only owner; `shared` budget visible to both and aggregates only shared transactions.
- **Reports/exports:** default shared-only; private own records only with explicit `includePrivate=1`. Spouse private never included. CSV rows include visibility column.
- **Dashboard:** savings highlights only shared active goals; monthly totals include shared + own private for the viewer; never spouse private.
- **Realtime:** `expense.shared.created`, `budget.updated`, `savings.goal.updated`, `recurring.expense.updated` carry IDs/status flags only.
- **Admin:** no financial record endpoints exist in `/admin/life/*`; overview exposes only catalog counts.
- **Analytics:** aggregate product events only (`life_finance_transaction_created`, `life_savings_goal_created`) with no amounts, descriptions or merchant names.
- **Unlinking:** membership immediately blocks access; shared records are couple-scoped and retained for the existing 30-day purge window, then deleted by cascade; personal exports are only available while membership is active.
