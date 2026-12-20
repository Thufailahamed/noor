# Game security

The API uses the linked couple scope, participant checks, validated action schemas, optimistic sequence checks and viewer-specific state. The existing engine hides quiz answers and face-down Memory Match cards. Golf validates shot parameters and computes the movement server-side; cooking validates the task index and selection; Connect Four validates the column and current turn. Duplicate action IDs are checked before the game-over rejection. Full threat review, version migration, media authorization for new galleries, and concurrency load testing remain incomplete.
