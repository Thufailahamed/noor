# World synchronization

Under /api/v1, GET /pets reads definitions, GET /world returns the authorized snapshot and POST /world accepts a strict command with revision, UUID requestId and action. GET /rewards reads the existing ledger. A matching retry returns current state. Reusing a key for different input or submitting an obsolete revision returns a conflict.

The Worker publishes world.changed v1 with a revision after commit. Existing socket ticket checks, event deduplication and reconnect invalidation apply. Both world and rewards caches refresh. The client rejects a snapshot older than its current revision. Active connections never carry frame coordinates. The salon and garden advance growth locally from the latest server timestamp. Reconnect refreshes authoritative snapshots. Transient command failures retry once with the same key.

Offline changes have no durable queue. Reopen to fetch committed data. If a command fails, inspect the refreshed state before trying again. Tests use two independently authenticated members and another couple for isolation. Two physical phones and network interruption during a live purchase remain unverified.

A pending ticket blocks overlapping connects. Stale connections are ignored after cleanup. One missing pong triggers close on the next 25-second heartbeat and reconnect invalidates active queries.
