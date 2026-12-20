# Advanced game engine

Phase 5.1 extends the existing registry in `packages/game-engine/src/registry.ts`. Every definition has typed rules, configuration and actions, a pure transition, turn resolution, completion, viewer-specific state and outcome. The API invokes the same runtime for board, question, drawing, physics and cooperative task games.

To add a game, define a versioned GameDefinition, validate configuration and actions with Zod, keep rules pure, register the game, add a key and catalog record, seed a game definition via an additive migration, and provide a mobile view renderer. Test invalid moves, authorization, completion, deterministic initialization, serialization and action retries before publication.

Version 1 of the new games currently supports sync and async private couple play. Existing state serialization and snapshots are retained; there is no general migration registry for multiple rule versions yet. Local practice and AI opponents require further work.
