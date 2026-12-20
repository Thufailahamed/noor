# Widget Offline Actions

A tap while offline keeps its optimistic change and is appended to `pending-actions.json` (iOS App Group / Android files dir)
with its idempotency key and `createdAt`. Queued actions are retried by the widget on its next refresh and by the app on
launch/foreground. Because the key is reused, a retry can never double-apply. Actions older than 24 h are refused as
`expired` and the next snapshot restores the server truth. The queue is wiped on sign-out.
