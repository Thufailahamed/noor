# Our Life Quality Report (Phase 8.2)

Scope: 69 future-module screens (dashboard/command centre, calendar, planner, tasks,
household, shopping, meals, finances, dreams, travel/dates, projects, documents/family/
decisions, automation studio). Backend `routes/life-*.ts`; domain `@noor-together/life`
(49 tests pass). Migrations 0025 (Our Life) + 0026 (Intelligent Life).

## Verified sound

- Money engine: integer minor units, BigInt rational conversion, exact largest-remainder
  allocations, validation rejecting excess precision (details in
  FINANCIAL_CALCULATION_TEST_REPORT.md).
- Privacy filtering `(visibility='shared' OR owner_id=?)` consistent across finance reads;
  calendar busy-masking strips details; surprises forced private; search only returns
  authorized rows; morning-briefing notifications carry counts only.
- Server sync: receipt-based idempotency (`client_mutation_id` unique indexes), version
  conflicts return server snapshots instead of overwriting.
- Document Vault server side: private-by-default, owner-only edit/delete/share, download
  proxy with audit logging, high-risk categories cannot carry files. (Mobile attach UI
  missing — below.)
- Legacy surfaces honestly report unconfigured providers (501 with reasons: external
  calendar sync, barcode lookup).

## Fixed in 8.2

- **P0 calendar revocation** (see defect registry) — removed/declined participant handling.
- Mixed-currency summation across overview/budgets/dashboard/insights (P1-01).
- Currency relabelling on PATCH for transactions/savings/budgets (rejected).
- Quick Capture validation bypass (currency) in planner routes.
- Mobile money input hardcoded 2 decimals / silent-zero helpers on the main form path.
- Offline shopping: quick-add discard, conflict-retention loop, failed-drop, delete
  version-blindness.
- Automation tick threshold consumption + shared scheduled scope (P1-02/03) — see
  AUTOMATION_RELIABILITY_REPORT.md.
- Future Simulator progress bar hardcoded 0.5 → computed.

## Open P2/P3 (selected)

- Automation Studio mobile builder is a stub: hardcoded personal scope, empty trigger
  config (scheduled triggers then fail validation), draft-expense amount fixed at 1000
  minor units, no condition builder, “Approve as spouse” shown to owner (server rejects).
- Document Vault mobile cannot attach/view/download files (metadata-only forms);
  receipt media likewise unrendered in mobile finances.
- Grocery confirm applies stale pantry deductions and totals per-unit prices ignoring
  quantities; recipe ingredient prices are effectively absent (estimates ≈ 0).
- Non-owner spouse can edit shared financial records (delete is owner-only — inconsistent;
  policy decision needed). Obligation-payment guard is dead code.
- Sync: planner/project multi-step applies have crash-window duplicate risk (receipt
  written after insert); savings contribution retry can double-count when `baseVersion`
  absent (server-only paths today). Failed queue entries now stay queued but have no
  discard UI.
- Calculator UX requires raw minor units / JSON blobs (server calculators are real).
- “Generate meal plan suggestion” actions create notification stubs without content.
- External calendar sync (non-ICS), barcode lookup, PDF financial exports: honestly
  unavailable (501 / disclosed), not faked.

## §33 dashboard redesign status

**Not redesigned in 8.2.** Family Command Centre retains Phase 8/8.1 composition with the
correctness fixes above. Customisable-section and progressive-disclosure redesign remains
future work.
