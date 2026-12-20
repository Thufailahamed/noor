# Game engine specification (Phase 5, foundation)

Status: the engine, session lifecycle, API and three games are implemented and tested locally. Nothing is deployed. The other twelve games are not built.

## Layers

| Layer | Location | Knows about |
| --- | --- | --- |
| Rules | `packages/game-engine/src/games/*` | Nothing but state, players and a seed. No network, storage, clock or randomness beyond the seed. |
| Runtime | `packages/game-engine/src/runtime.ts` | Starts sessions and applies one action: membership, schema, turn, rule check, transition, completion. |
| Registry | `packages/game-engine/src/registry.ts` | The list of implemented games. |
| Rewards | `packages/game-engine/src/rewards.ts` | Pure grant calculation from a rule and a daily count. |
| API | `services/api/src/routes/games.ts` | Authorization, persistence, concurrency, rewards in D1, events. |
| Storage | `database/migrations/0012_game_platform.sql` | Sessions, participants, action log, results. |

## The game contract

`GameDefinition<State, Action, Config>` (`types.ts`): `info` (key, version, modes, players, duration, cooperative, reward), `parseConfig`, `actionSchema` (zod), `init(players, config, seed)`, `turn`, `validate`, `apply`, `isComplete`, `view(state, viewer)`, `outcome`.

Rules that every game must follow:

- `apply` is pure and runs only after `validate` returned `null`.
- `view` must omit hidden data, not mask it. Unflipped Memory Match cards and unrevealed answers are absent from the payload.
- `info.modes` lists only modes the rules support. Today that is `sync` and `async`. Local same-device play and solo practice are not implemented, so no game offers them.
- Scores describe the game only. Outcomes never carry compatibility, love or faith meaning.

## Adding a game

1. Write `packages/game-engine/src/games/<name>.ts` exporting a `GameDefinition`.
2. Add it to `registry.ts`.
3. Add its key to `game_definitions` (a migration or seed) with status `live`. Keys already exist in `gameKeys` (`packages/types/src/games.ts`).
4. Add rule tests next to `test/engine.test.ts`.

No API, schema or realtime change is needed for turn-based or simultaneous games whose state fits in JSON.

## Session lifecycle

`invited → lobby → active → completed`, with `declined`, `cancelled` and `expired` as exits.

- Create: the inviter is ready; the invitee is not. One open session per couple per game is enforced by a partial unique index, so duplicate invitations answer 409 with the existing session id.
- Accept moves to the lobby. Each player sets ready. When both are ready the engine initializes state from the stored seed and the session becomes active.
- Decline and cancel carry no penalty and free the slot at once.
- Expiry is lazy: reads and writes mark an overdue open session `expired`. Time to live is 7 days for `async`, 2 hours for `sync`, extended on each action. There is no sweeper job yet.
- Rematch creates a new invitation from a completed session with a new seed.
- Unlinking a couple cancels its open sessions and membership checks cut access immediately.

## Server authority and concurrency

- Clients send `{clientActionId, action}`. They never send scores, turns or state.
- Each accepted action increments `seq`. The write is one D1 batch: a guarded `UPDATE … WHERE seq = old AND status = 'active'`, the action-log row, and on completion the result and reward rows. The action and result rows are conditional on the session already holding the new `seq`, and `(session_id, seq)` is unique, so only one of two racing writers wins. The loser re-reads and retries up to four times, then answers 409 `seq_conflict`.
- A retried `clientActionId` returns the current snapshot with `duplicate: true`.
- The action log stores type only, not payloads, because payloads can hold private answers.
- Hidden state sits in `game_sessions.state` as plain JSON in D1. It is not encrypted beyond platform encryption at rest, and no admin route reads it. A database operator could.

## Rewards

Granted once, in the completion batch, as `reward_transactions` rows with dedupe key `game:<session>:<currency>`. Amounts come from `reward_definitions` key `game.<gameKey>.complete` (coins, `daily_limit`) and fall back to `info.reward`. The default limit is 5 rewarded completions per rolling 24 hours per couple. Rewards depend on finishing, never on score or winning. Initial amounts: How Well Do You Know Me 20 coins, Would You Rather 15, Memory Match 20. These are balancing assumptions, not tuned values.

## Realtime protocol (current)

The existing couple channel carries hints only. After every state change the API publishes `game.updated` with `{sessionId, seq, status}`. Clients then fetch `GET /games/sessions/:id`, which returns the per-viewer snapshot. Missed events cost nothing: the snapshot carries `seq`, and any reconnect re-fetches it. The versioned per-game event types in the Phase 5 brief (`game.invited`, `game.round.completed`, and so on) are not implemented. Durable Objects are not used for games yet, which keeps the cost at one D1 batch per action.

## API

All under `/api/v1`, couple membership derived from the session, never from the request.

| Method and path | Purpose |
| --- | --- |
| `GET /games` | Catalog. Implemented games show `available`; the rest show `planned`. |
| `GET /games/sessions` | Open sessions and recent history. |
| `POST /games/sessions` | Invite. Body `{gameKey, mode, config?}`. |
| `GET /games/sessions/:id` | Snapshot for the caller, used for reconnection. |
| `POST /games/sessions/:id/accept`, `/decline`, `/cancel`, `/ready`, `/rematch` | Lifecycle. |
| `POST /games/sessions/:id/actions` | Submit an action. |

A session id from another couple answers 404.

## Games implemented

| Game | Modes | Variants | Content shipped |
| --- | --- | --- | --- |
| How Well Do You Know Me? | sync, async | 2–12 rounds, custom answers on or off, categories, alternating roles, subject confirms near-miss text | 12 questions |
| Would You Rather? | sync, async | 2–12 rounds, up to 10 custom scenarios | 12 scenarios |
| Memory Match | sync, async | 4×4 or 4×6, turns or cooperative | 16 symbol names, no artwork |
| Drawing Challenge | sync, async | 2–8 rounds, alternating drawer, pen/brush/eraser, 12-colour palette, undo/redo/clear, hints, manual accept, give up | 24 prompts |

The brief asks for 400 questions and 400 scenarios. The shipped sets are small, original and neutral, and have not had editorial review.

## Drawing Challenge

State lives in the session JSON like every game. Coordinates are integers 0–1000 on a square canvas, sent as flat `[x,y,…]` arrays, at most 400 numbers per batch. A client sends the same stroke `id` again to extend an open stroke, so a long line is several small batches. Server limits: 2,000 numbers per stroke, 200 strokes and 6,000 numbers per round (`clear` frees space), 10 guesses per round, 3 hints. The prompt and its accepted aliases never reach the guesser until the round ends. Guesses are normalized (case, accents, punctuation) and the drawer can accept a near-miss. Finished rounds are served by `GET /games/sessions/:id/drawing/:round`, couple-scoped; a live round is never served there. Rewards: 25 coins and 12 XP, initial assumptions.

Known gaps: each stroke batch is one D1 write plus a refetch, not a Durable Object stream, so the guesser sees lines at batch cadence, not point by point. There is no timer, free-draw mode, shape tool, per-round image export or R2 snapshot yet. Rules are tested; the canvas UI (Skia), touch accuracy and real-time feel are untested because no mobile screen exists. Accessibility: drawing is visual-only and has no alternative interaction.

## Not built

Couples Puzzle, Dream Home, Date Roulette, Our Story, Secret Message, Bingo, Word Association, Who Is More Likely, Guess My Answer, Islamic Trivia, Daily Mini Games, Game Night, recommendations, achievements, seasonal events, home integration, the Play tab redesign, game artwork, audio and haptics, admin tools, developer tools, analytics beyond event counters, and every mobile screen. Islamic Trivia in particular needs sourced, scholar-reviewed content before any code ships it.
