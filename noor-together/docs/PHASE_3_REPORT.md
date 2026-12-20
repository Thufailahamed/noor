# NOOR Together Phase 3 implementation report

**Partial local implementation, 17 December 2026.** A couple can choose and name a companion, approve the adoption from a second account, interact with the pet, grow commemorative flowers, earn shared rewards and buy a ribbon. The salon stays central. Pets, Garden and Journal open from Home. The work has not been deployed.

[Simulator screenshot](screenshots/world-ios.png) · [Walking clip](screenshots/world-walk.mp4)

These captures use the first Persian and rose build with synthetic query data on an isolated iPhone 17 Pro simulator. They predate the other species, final plant atlas and butterfly. The temporary preview route and simulator were removed. The account tests ran separately against a local Worker.

## What shipped locally

| Area | Implementation |
|---|---|
| [Architecture](LIVING_WORLD_ARCHITECTURE.md) | Existing Expo camera and salon projection with local entities and a server-owned aggregate. A sheet and inline tabs combine the requested flows. |
| [Pet collection](PET_SYSTEM.md) | White Persian, ginger tabby, British Shorthair and Holland Lop. Free first choice, one of each, one visible at a time. Later visitors unlock at levels 2–4. |
| [Artwork](PET_ASSET_SPECIFICATION.md) and [animation](PET_ANIMATION_GUIDE.md) | Four original transparent pet sheets, eight walking poses per pet, mirrored directions, sitting, smiling, sleeping and eating. Native movement with local sprite changes. |
| [Behavior](PET_BEHAVIOR_ENGINE.md) and [paths](PATHFINDING_GUIDE.md) | Six temperaments, rest preference, idle pauses, exploration and trips to furniture edges. Breadth-first search over the 10×10 grid accounts for rotated footprints and indoor pots. |
| Interaction | Tap to greet, pet, feed, give water, play, brush, offer treats, rest, choose a nap spot, wear a bow, change visitors and save six virtual portrait poses per pet. |
| [Garden](GARDEN_ARCHITECTURE.md) and [growth](PLANT_GROWTH_SYSTEM.md) | Rose, tulip, sunflower and lavender. Four visual stages, three to six days to bloom, optional daily watering, picking and regrowth. Up to eight dated keepsakes with notes. Clay and jade finishes, automatic indoor placement and a butterfly near blooms. Existing rain, dust, lamps and light presets remain. |
| [Progression](PROGRESSION_SYSTEM.md) and [economy](VIRTUAL_CURRENCY_ECONOMY.md) | First accepted world action pays 500 Noor Coins. Each additional badge grants 50. Daily play, watering and brushing each pay 15 once per home. Badges and daily completions grant 20 XP each. Each 100 XP adds a level. The ribbon costs 100. No money purchases. |
| [Achievements](ACHIEVEMENT_SYSTEM.md) and [collections](COLLECTION_SYSTEM.md) | Welcome Home, First Pet, Our First Garden, First Keepsake, Garden in Bloom, Four Seasons and Full House. Journal shows discovery artwork, owned furnishings, current finish, recent activity, event participation and ledger entries. |
| [Seasonal admin](SEASONAL_EVENT_SYSTEM.md) | Seven drafts, dated publication and retirement, optimistic versions, audit attempts and a protected frame and plant-age preview. All events start unscheduled. |
| Infrastructure | Migration 0009 was applied locally. It adds worlds, world_actions and garden_events and seeds companions and a ribbon. Existing membership, inventory, account, reward trigger and notification infrastructure remain in use. |
| [API and sync](REALTIME_SYNC.md) | Versioned GET /pets, GET and POST /world, existing GET /rewards and admin GET and PUT /admin/garden-events. The typed client and revision hints share committed changes. No frame traffic. Generic home notifications cover adoption, ribbon purchase and selected gardening milestones. Push remains disabled locally. |

## Verification

| Check | Result |
|---|---|
| API | 38 tests passed, including two linked accounts, an unrelated pair, WebSocket isolation, confirmation, stale writes, replay, concurrent purchase, additional species, saved portraits, seasonal permission and publication conflicts. |
| Mobile | 19 tests passed, including existing theme and navigation checks, furniture collisions, routing and plant boundaries. |
| Database | 3 migration tests passed. Local Wrangler applied 0009. No remote schema changes. |
| Builds | API and mobile type checks passed. Wrangler dry run passed. Expo exported both iOS and Android bundles. Next production build passed with Webpack. Default Turbopack failed to bind a local port. No signed native release builds. |
| Assets and [performance](SIMULATION_PERFORMANCE.md) | PNG dimension, format and hash checks passed. 10,000 grid builds and route searches took 93.86 ms locally. No device FPS or capacity claim. |

Run npm test and npm run typecheck inside services/api and apps/mobile. Run npm run build in both and npm run build -- --webpack in apps/admin. Run node --test database/test/*.mjs and node scripts/check-assets.mjs from noor-together. The installed pnpm launcher pointed to a missing executable, so validation used npm scripts against the installed workspace.

## Remaining release work

- The new screens inherit theme tokens. Final Azure, Blossom, dark mode, RTL, accessibility, small-screen and physical Android checks remain. The new strings are English. The full native two-spouse workflow and interrupted mobile saves still need testing.
- Additional poses, distinct care clips, sound, richer age unlocks, color variants, interactive pet furniture, room transitions and species beyond the four starters remain. Generated atlases need production review. Portraits store in-app poses only.
- Garden uses an entry list and automatic indoor placement. A separate garden scene, markers, linked memories, additional species, curtains, birds, aquariums, fountains and fireplace effects remain.
- The admin calendar is editable. Economy, catalog, personalities, growth and achievements are still code-managed. Extended admin editing, seasonal collections and personalized anniversaries remain. Scheduled flower alerts and external push delivery have not been verified.
- Offline recovery refetches committed state. Durable offline editing, sustained frame timing, load testing, long-term storage costs, privacy export review and release security review remain open. See the [roadmap](ROADMAP.md).
