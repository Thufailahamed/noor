# NOOR Together · Phase 3.1

**Partial local implementation, 17 December 2026.** The first salon, Persian and garden still need review before extending the catalog. No deployment, remote migration or Phase 4 changes.

[Pet care recording](screenshots/pet-care.mp4) · [Pet profile](screenshots/book-Pets.png) · [Garden](screenshots/book-Garden.png) · [Today](screenshots/book-Journal.png) · [Letters](screenshots/book-Letters.png) · [Album](screenshots/book-Album.png) · [History](screenshots/book-History.png) · [Two pets and diagnostics](screenshots/two-pets.png)

The iPhone 17 Pro simulator previews use development routes with sample data and the mobile components. The movie cycles through greeting, grooming, drinking and waking. The linked-account tests run against local Workers. No live release was deployed.

## Changes in the second pass

- The main room keeps its zoom and touch controls. Full screen hides preferences until requested. A room capture excludes controls and offers a temporary preview, discard and the native share sheet. The room directory opens the salon and garden. The garden is an illustrated planting terrace. Bedroom, kitchen, reading room and courtyard remain locked.
- The profile has a new illustrated window seat, eight care controls, gesture tools, a hidden ball activity and a wardrobe. The terrace lets users select a pot, see its note, change location, water or harvest, and browse an occasion timeline. Planting uses a calendar. Journal separates Today, Letters, Album and History with selectable collection artwork. An opened flower card can reserve a salon spot.
- Two residents now plan independently. The occupancy map holds departure and arrival cells during each step. Walkers can pause or replan around a moving neighbor. Persona and sleep history influence outings. One companion remains selected for persistent care. Socket setup avoids duplicate connections, ignores stale callbacks and reconnects on a missed heartbeat.
- Admin now previews all Persian frames, four flower varieties, watering effects on age and the multi-horizon coin forecast. Existing calendar edits retain their authorization and audit flow.

## Audit and implementation

| Area | Evidence and changes | Remaining acceptance work |
|---|---|---|
| Source artwork | Checked eight sprite and room PNGs and nine furniture definitions. Fixed uneven crop boundaries and aligned the visible bottoms of 48 pet and 16 garden sprites. The Persian gains 16 expressions plus two original scene backgrounds for profile and garden. | Art direction review, alpha edges, individual fur and limb animation, rigged models, accessory sockets and manual ground contact checks at every zoom. |
| Pets | White Persian, Ginger tabby, British Shorthair and Holland Lop each have four approaching and four departing frames, mirrored sideways, plus sit, delight, sleep and meal. Motion timing samples elapsed step time. A reaction during travel waits for the current edge. Hit coordinates follow the step. | Persian adds four sequences. Other pets still share delight for several actions. Dedicated running, ear, tail and jump clips remain. Foot sliding and abrupt pose changes remain possible. |
| Decisions | Six temperaments influence rest, social visits, destinations and waits. Explicit nap choices accumulate bounded chair and sofa preferences. The active pet settles after reaching a rest edge. A second companion may approach or rest nearby. | Coordinated play, multi-room routing and a full personality editor remain. |
| Navigation | Floor footprints, pots and guest reservations constrain breadth-first paths. The planner tries reachable alternatives and avoids returning directly to the previous start. A blocked tile triggers recovery. | One-cell occupancy does not guarantee sprite separation. Layout changes can snap to a new tile. No path smoothing, per-object authored poses or failure overlay. |
| Home and care | Tap or stroke for a local reaction. Hold for the profile. Expand to pan, zoom and toss a bouncing ball onto reachable floor. Care buttons, saved poses and shared ribbon remain. Added profile try-on. | Test recognizer conflicts and accessible alternatives on phones. Ball play is cosmetic. Brush and feather gestures use icon cursors. Full gesture testing, authored toy motion and clothing beyond silk bows remain. |
| Garden | Rose, lavender, sunflower and tulip each have four stages. Server time plus local elapsed time drives previews. Added a dated timeline, growth bars, water feedback, pot selection and salon positions with nearest-free fallback. Each spouse can join watering once per plant per UTC day. Only one growth boost applies. | Original photo links, bud artwork, new species, seasonal variants, a freeform bed editor and fluid simulation remain. |
| Atmosphere | UTC schedule and user presets retained. Added local window and floor light, narrowed rain to the window and fixed particle depth and butterfly placement. Original rain and wind loops are opt-in in full screen, with two levels, silent default, focus and background cleanup. | The rebuilt iOS app reports Expo Audio available. Verify device audio coexistence, silent mode and looping. No separate pet or interaction channels, dynamic curtains or fireplace. |
| Sharing | Journal offers four illustrated flower cards with a short message. Sending costs 20 shared coins. Opening is recipient-only. A card has no resale value or inventory transfer. Up to 24 cards remain, discarding the oldest opened card first. All unopened cards are kept. | The message is in the authenticated couple snapshot before the visual reveal. No personal secret storage or furniture gifts. Review retention, privacy export and delivery on device. |
| Interface | Profile bow preview, collection counts, unopened card cue and full-screen controls use existing theme components. Gallery exposes species, frames, nature, time, weather, furniture, grid and growth artwork in development only. | English strings need localization. Test RTL, font scaling, screen readers, reduced motion and both themes throughout. Existing admin calendar remains. Published content editors, reward editing and broader diagnostics remain open. |

## Economy

Run `../node_modules/.bin/tsx scripts/economy.ts` from noor-together. Starting from zero, each couple earns the welcome grant and three additional milestones for adoption, planting and including a note. They buy one ribbon and send one card per completed week. Active days start at the beginning of each week. Excludes other app earnings, seasonal events and later badges. Cells show coins and level.

| Profile | 7 days | 30 days | 90 days | 180 days |
|---|---:|---:|---:|---:|
| Casual, 2 days weekly, 1 task | 560 / 2 | 620 / 3 | 700 / 7 | 830 / 12 |
| Regular, 5 days weekly, 2 tasks | 680 / 3 | 1,130 / 10 | 2,260 / 27 | 3,950 / 53 |
| Active, daily, 3 tasks | 845 / 6 | 1,820 / 19 | 4,360 / 55 | 8,150 / 109 |

The 500 welcome grant covers the 100 ribbon. The daily world cap stays at 45. Additional adoptees unlock at levels 2–4. The Lake, Sage, Honey and Iris bow variants unlock at levels 2, 3, 5 and 7 for 125, 175, 250 and 350 coins. Later levels lack sufficient unlocks. The active scenario accumulates 8,150 coins despite weekly spending. Expand optional cosmetic choices and measure actual purchase rates before tuning grants. These simulations do not establish balance.

With optional colors enabled, the same model reserves 20 coins for the next card, then buys eligible colors once. The figures below are remaining balances.

| Profile | 7 days | 30 days | 90 days | 180 days |
|---|---:|---:|---:|---:|
| Casual | 435 | 320 | 150 | 280 |
| Regular | 380 | 230 | 1,360 | 3,050 |
| Active | 295 | 920 | 3,460 | 7,250 |

## Synchronization and scale

The Worker validates membership, request digest, revision and sufficient balance. Conditional D1 batches serialize debits and state. New JSON fields are optional for older worlds. Mobile retries a transient command once with the original UUID and refreshes after errors. Socket revision events and reconnect invalidation replace minute and five-minute scene polling. No pet movement writes, frame broadcasts or AI calls. A missed event on an apparently healthy socket can leave stale data until refresh. No durable offline command queue.

Estimates assume 12 active days per couple per month, one session per spouse per active day, two initial reads each, four combined commands and two refreshed endpoints on both phones per command. This yields 24 HTTP requests per active couple-day. Each command writes one world row and one action row at minimum. Two daily activities add four ledger inserts per active day.

| Monthly couples | Monthly HTTP | World and action row writes | Additional ledger inserts |
|---:|---:|---:|---:|
| 1,000 | 288,000 | 96,000 | 48,000 |
| 10,000 | 2,880,000 | 960,000 | 480,000 |
| 100,000 | 28,800,000 | 9,600,000 | 4,800,000 |

Estimates exclude triggers, indexes, notifications, reconnects, startup bonuses, assets, sockets, auth and unrelated endpoints. They do not measure capacity or billing. The action journal grows continuously.

## Verification

- Mobile 25 tests, API 40 tests and database 3 tests passed. Checks include projected movement, reserved cells, chair changes, planting fallback, adoption, concurrent purchase, replay, opening authorization, stale writes, watering, spouse accounts and unrelated couple isolation. Worker tests emitted event-return and binary response warnings. No live interrupted two-phone session was exercised.
- TypeScript passed for mobile and API. Expo exported iOS and Android. The Worker dry run and Next Webpack production build passed. Xcode built the iOS Debug simulator app and Gradle assembled the ARM64 Android debug APK. No signed release builds. The installed pnpm launcher was broken, so npm scripts used existing workspace dependencies and the local Expo Audio package. A clean frozen install remains unverified.
- Node 24.16 completed 10,000 starter grid builds and paths with 82,125 steps in 74.63 ms in one run. A 1254 square RGBA texture requires about 6 MiB before overhead. Eight decoded sheets would require about 48 MiB before the two new scene backgrounds. These are texture estimates. A five-second iPhone 17 Pro simulator sample with two walkers reported 58.0 JS frames/s and a 16.8 ms p95 interval. The native test captured and released a PNG. This does not establish GPU or physical-device performance. Memory, battery, cold load, network trace and production throughput were not measured. Auto quality samples JS frames over 1.6 seconds. Low reduces walk samples and removes butterflies. Particle budgets are 6, 18 and 32.
- Asset hashes and measured alpha bounds passed. Blender 5.2 imported a smoke-test GLB and rendered four directional PNGs plus four shadow images. Pillow packed the atlas. This checks the pipeline with a test mesh only.
- Reproduce with npm test, npm run typecheck and npm run build in apps/mobile and services/api. Run npm run build -- --webpack in apps/admin. From noor-together run node --test database/test/*.mjs, node scripts/check-assets.mjs, python3 scripts/atlas.py and ../node_modules/.bin/tsx scripts/benchmark-world.ts.

## Release review

Use /dev/salon?measure=1 for diagnostics and /dev/book?screen=Clips for the animation reel. Inspect each frame on light and dark backgrounds. Check ears and paw edges, ribbon alignment, light masks and rain containment. On two linked devices test a simultaneous purchase, a lost acknowledgement, rejoining after airplane mode, a new card and a pot blocked by a moved chair. Confirm balances and revisions agree. Verify accessible exits and silent playback before advancing the first room to production review.
