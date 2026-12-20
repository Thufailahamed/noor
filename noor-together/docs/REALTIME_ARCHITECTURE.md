# Realtime architecture

One `CoupleChannel` Durable Object per couple id, using hibernating WebSockets. D1 is the source of truth.

## Connect

1. `POST /api/v1/realtime/ticket` (signed in, in a couple) returns a random ticket valid 30 seconds.
2. `GET /api/v1/realtime?ticket=…` consumes it once, re-reads membership and upgrades.

Tokens never appear in URLs. At most 4 sockets per user; the oldest is closed with 4001.

## Events

`{ v: 1, id, type, at, actorId, data }`. Events carry ids and flags only; the client refetches through the API, which applies authorization.

Types: `presence.changed`, `question.answered`, `question.revealed`, `note.created`, `mood.updated`, `game.updated`, `home.changed`, `inventory.changed`, `goal.updated`, `activity.created`, `couple.updated`, `couple.dissolved`. The types for unbuilt modules are reserved and not emitted.

Clients send only `ping`; the object answers `pong` without waking.

## Client

Connects while the app is in front, reconnects with backoff, ignores duplicate ids, refetches everything after reconnecting. Close code 4003 means unlinked and is not retried.

## Later

Game turns and layout edits will need server-side ordering and versions (`GameAction.baseVersion`, `LayoutChange.baseVersion` are already in the contracts).
