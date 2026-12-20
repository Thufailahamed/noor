# Widget Action Engine

`POST /widgets/actions` (`widgetActionSchema`): `kind`, `configurationId`, `ref`, `idempotencyKey` (16–64 chars),
`createdAt`, optional `expectedRevision`, `params`.

1. Claim a receipt row (`widget_action_receipts`, PK user + key). A replay returns the stored outcome (`replayed: true`);
   reusing a key for a different action is `409 idempotency_mismatch`.
2. Reject actions older than 24 h (`expired`) or not allowed for the configuration's kind (`rejected`).
3. Execute through the owning feature route as the user:
   - `pet.care` → `/world` care action with a deterministic UUID request id derived from the idempotency key.
   - `task.complete` → `PATCH /life/tasks/:id` with `baseVersion` = `expectedRevision`; a version mismatch is `conflict`.
   - `affection.send` → `/interactions` gesture.
   - `note.react` → love-note reaction `heart`.
4. Outcome `succeeded | conflict | rejected | expired | failed`; the widget then refreshes snapshots.

`ref` comes from the snapshot and is never trusted: the feature route checks ownership and couple membership.
