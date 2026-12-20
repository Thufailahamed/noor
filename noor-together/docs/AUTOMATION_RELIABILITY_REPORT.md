# Automation Reliability Report (Phase 8.2)

Engine: `packages/life/src/automation.ts` (pure) + `services/api/src/lib/intelligent-life.ts`
(outbox/dispatcher/tick) + `routes/life-automation.ts`. API phase81 suite passes.

## Verified sound

- Allowlists only: 18 triggers, 12 safe actions; no code execution, payments, bookings,
  external messages. Conditions bounded (depth ≤3, ≤20 leaves, allowlisted fields).
- **Permission-at-execution enforced at three points:** evaluation re-checks currently
  granted permissions; execution re-reads grants and skips revoked actions; confirmation
  re-validates owner-active + rule version + permissions. Sensitive shared permissions
  stay `pending` until spouse approves; owner cannot self-approve; rule updates reset
  approvals and cancel stale pendings.
- Idempotent executions: `UNIQUE(couple_id, rule_id, event_id, rule_version)` +
  `INSERT OR IGNORE`; outbox inserts idempotent; autopilot unique per day; outbox claim
  is atomic (`pending → processing`).
- Shared rules cannot trigger on private events (dispatcher scope check).

## Fixed in 8.2

- **P1-02 threshold consumption:** tick emitted one-shot IDs (`bill-due:{id}:{date}`) whose
  payload was computed at first sight and processed immediately — a `daysBefore:3` rule
  first evaluated at 30 days out never fired. Tick now loads enabled rules' thresholds per
  couple/trigger and emits `…:t{T}` events the first time a record is within each threshold
  (exactly once per threshold via INSERT OR IGNORE; catch-up if a day was missed).
  Celebration trigger matching gained the missing `daysBefore` check.
- **P1-03 shared scheduled rules dead:** tick always emitted personal/private schedule
  events, which the dispatcher rejects for shared rules. Schedule events now carry the
  rule's scope. Recurring schedules honour configured minutes (first hourly tick at/after
  local time; still hourly-granular — documented).
- Calendar approaching events: threshold-aware emission with scan window sized to the
  largest configured `minutesBefore` (was fixed 65 min regardless of rule config).

## Open P2

- **No chained causation on the real path:** automation actions create records via direct
  inserts/`publish()` and never emit domain events with `depth`/`causationChain`, so
  downstream automations silently don't fire and loop/depth checks are dead code there.
- **Confirmation path bypasses checks:** `confirmAutomationExecution` re-validates
  version/permissions but never calls the evaluator (no loop/daily/cooldown re-check);
  chain hardcoded `[]`; planned actions rebuilt from current rule definition (mitigated by
  version-equality check).
- **Stuck states:** outbox rows claimed to `processing` are never lease-recovered
  (`locked_at` written, never read); crashed `running` executions never resume. No reaper.
- Declared `retryLimit` / `idempotencyWindowHours` validated but unenforced server-side
  (hardcoded 3 outbox attempts).
- Daily-limit check-then-insert race (concurrent events can exceed `maxRunsPerDay`);
  shopping duplicate prevention is check-then-insert without unique index; undo counts
  no-op steps as undone; pending confirmations have no TTL. (All P3 except confirmation.)

## Idempotency conclusion

Repeated delivery of the same *user* event does not duplicate executions (unique guard) —
**pass**. Repeated *time-based* triggers now fire once per threshold — **fixed**.
Permission revocation between queue and execution is honoured — **pass**. Chaining,
confirmation re-evaluation, and stuck-state recovery remain **open P2**.
