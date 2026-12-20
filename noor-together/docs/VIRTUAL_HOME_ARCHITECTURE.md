# Shared home architecture

Start in apps/mobile/src/scene/SharedHome.tsx. A React Query snapshot is keyed by couple, the editor owns an in-memory draft, and SalonView renders either one. packages/types/src/hearth.ts holds the manifest, projection and validation used by both mobile and the API. The Phase 1 SceneRenderer adapter still serves onboarding and welcome. Its style picker is a local preview.

The Worker derives membership from the session. Migration 0006 adds an authoritative JSON layout to home_rooms, projection into placed_items by trigger, starter catalog rows and a unique revision log. Migration 0007 adds admin-managed artwork previews. Apply both through Wrangler before deploying either client. Only local D1 was migrated. No live deployment or billing change is required for testing.

## REST contract

All paths below use /api/v1. See API_REFERENCE.md and the generated OpenAPI document for guards and request schemas. Home reads require an active space, including solo spaces. IDs for owned copies come only from the server.

| Request | Result |
|---|---|
| GET /home or /rooms/living/layout | Salon with revision, owned copies and Layout fields |
| GET /rooms | Room keys with availability |
| GET /inventory | Copies with id, key and placed flag |
| GET /store or /store/{item} | Bundled catalog or single sprite definition |
| GET /home/themes or /home/collections | Theme definitions or published collection names |
| GET /home/revision | Current revision |
| GET /home/activity | Last 50 revisions, actor IDs and timestamps |
| GET /home/previews or /home/previews/{id}/image | Latest 50 published metadata rows or PNG data URI |
| PUT /rooms/living/layout | Save an entire draft atomically and return latest Salon |

For PUT, take a snapshot, remove owned and revision, edit the remaining Layout, and submit this body with a fresh UUID per distinct edit. An empty items array returns all copies to inventory.

```json
{
  "requestId": "68e1c7b6-9713-4d22-bc41-e8dc781d9b22",
  "baseVersion": 0,
  "layout": {
    "name": "Our sanctuary", "room": "Living room",
    "wall": "sage", "floor": "oak", "time": "auto", "weather": "clear",
    "items": [], "wishlist": ["sofa"]
  }
}
```

An item contains id, key, integer x and y, rotation and boolean on. Add, move, rotate, remove, light, wishlist, naming and appearance changes use this same contract. A 400 identifies invalid input or placement. A 409 requires reconciliation. No public endpoint issues coins or extra copies.

See [sync](REALTIME_HOME_SYNC.md), [inventory](INVENTORY_ARCHITECTURE.md), [rendering](SCENE_RENDERING_ENGINE.md), [tests](HOME_TESTING_GUIDE.md) and [release report](PHASE_2_REPORT.md).
