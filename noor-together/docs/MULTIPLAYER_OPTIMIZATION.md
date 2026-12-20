# Multiplayer optimization

The existing API transmits viewer-specific snapshots and realtime invalidation hints. Polling every twelve seconds is the fallback for an open active/lobby/invited game. New board, golf and cooking games submit one action per turn. Drawing retains its existing bounded stroke batching. Changes prevent lower-sequence mutation responses from replacing newer cached state. Per-category deltas, long-running socket load testing, bandwidth measurements and tuning remain incomplete.
