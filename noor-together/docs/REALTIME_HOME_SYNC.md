# Ordering and recovery

D1 holds the authoritative layout. A conditional update requires the active member, matching revision and unused request UUID. The same batch projects placements and logs the successful revision. Replays are matched against actor, base version and normalized JSON digest. Identical retries return the latest snapshot. Conflicting edits fail with 409. The app retains stale drafts until the editor reloads or cancels. There is no auto-merge.

The Worker publishes home.changed after commit to the couple Durable Object. Ticket-authenticated sockets send revision hints without layout content. The existing event deduper filters repeated event IDs. React Query rereads the authorized snapshot on hints and reconnection and periodically checks while mounted. A publication failure cannot roll back D1. Local drafts and cached snapshots are memory-only. Reopen after process death to load the last successful commit. There is no durable offline mutation queue.
