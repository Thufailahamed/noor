# Game state recovery

Authoritative JSON snapshots and action sequence numbers support reconnect by fetching the session. The server rejects stale turn-based actions when a base sequence is supplied, preserves idempotent final action retries, and allows concurrent drawing or simultaneous actions under their game-specific constraints. Active sessions are fetched separately from recent history, ensuring older games remain resumable. Full offline action queues and physical two-device recovery testing remain open.
