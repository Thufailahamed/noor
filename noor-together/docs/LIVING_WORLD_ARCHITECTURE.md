# Living world

Home still owns a single salon layout. SharedHome places Residents inside the camera transform and opens WorldBook from a projected hit or an accessible chip. Draft layouts hide residents to keep editing independent. The mobile renderer computes depth from the same floor projection as furniture.

The typed catalog and simulation functions live in packages/types/src/world.ts. The Worker handles actions in services/api/src/routes/world.ts. Migration 0009 adds a bounded JSON snapshot per couple, an idempotency journal, a calendar, pet definitions and an accessory catalog row. Existing couple_pets, owned_items and reward tables remain in use. A D1 batch checks membership, revision, request and available funds. Each dependent write checks a fresh per-attempt commit ID. A losing writer cannot grant items or issue payments.

A read evaluates UTC rollover and current events. Stage calculations use the returned server time. No inactive home has a scheduled simulation. The journal grows with successful commands. Before rollout measure its storage cost and set a deduplication retention policy. Schema changes to the JSON payload need backward-compatible readers or a data migration.

See [synchronization](REALTIME_SYNC.md), [navigation](PATHFINDING_GUIDE.md), [garden](GARDEN_ARCHITECTURE.md), [progression](PROGRESSION_SYSTEM.md) and [evidence](PHASE_3_REPORT.md).

## Phase 3.1

Optional snapshot fields store cards, nap habits, pot positions and watering participants. No migration is needed. See the [Phase 3.1 report](PHASE_3_1_REPORT.md).

The second pass adds optional silks, pet.silk, portrait colors and displayedGift. Screen previews live under the development route guard. The room photo uses a local temporary file and the OS share sheet. No automatic upload occurs.
