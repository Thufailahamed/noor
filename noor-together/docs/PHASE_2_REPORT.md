# Phase 2 implementation report

**Partial implementation, local development only.** The living room connects the Home tab to the Worker, shared inventory, persistent edits and couple notifications. Release approval and expansion to the rest of the house remain open.

## What a couple can do

Enter an already furnished living room, focus or fit the camera, inspect furniture, switch on a lamp, change names and finishes, choose shared weather and time, and decorate with a partner. The home retains the greeting, initials, presence, coin balance and daily question. The room list identifies five locked rooms.

| Area | Delivered | Remaining |
|---|---|---|
| Rooms | Living room with window, drapes, paneled walls and parquet | Bedroom, kitchen, Quran reading room, garden and courtyard. No room-to-room swipes or animated map yet |
| Artwork | Original generated salon shell and transparent atlas. Nine designs, 12 default owned copies, eight placed | At least 141 more unique designs for the 150 target. Art review, new shells, additional angles, texture and lighting passes |
| Catalog | Sofa, table, armchair, bookcase, olive, lamp, rug, frame and vase. Search, filters, A–Z, availability, wishlist, preview details | Recent items, complete category set, purchases and paid grants |
| Interaction | Sofa opens Play, table opens daily question, shelf opens learning, frame opens memories, window opens Style. Lamp toggles persist | Destination previews remain previews. No private photo assignment, operable curtains or fireplace |
| Environment | Five time presets and UTC auto, clear, cloudy, animated rain, floating particles, lamp glow, reduced motion | Accurate night art, smoother lighting changes, wind, water, seasonal effects and masks. Daylight is baked into the shell |
| Editor | Drag snapping, axis buttons, mirrored orientations, removal, first free position, layered occupancy, save, cancel, undo and redo | More surface and wall zones, moving supports with children, polished bottom drawer, native interaction QA and translated copy |
| Themes | Starter living room with three wall washes and two floor washes | Seven additional definitions unavailable. No whole-house theme selection or rug variants |
| Admin | Audited starter counts, R2 previews, hashes, draft creation, inspection, publishing and retirement | Uploaded artwork cannot become placeable automatically. No template, theme or standalone collection editors, billing, full decode validation or production admin QA |

## Implementation and evidence

The [architecture and API guide](VIRTUAL_HOME_ARCHITECTURE.md) describes the shared manifest, native renderer, migration 0006 and 0007 data model and routes. The [sync guide](REALTIME_HOME_SYNC.md) describes conflict and retry handling. Local D1 received both migrations. No remote database, purchases or production deployments were changed.

The simulator run used an existing iOS debug binary with a temporary test bundle and two newly paired local accounts. Starting both simulators together caused heavy load and a Metro timeout. The successful checks used **one active simulator and the other account via an API client**, then swapped roles. The test harness and temporary simulators were removed. The two synthetic accounts and their home remain in local development D1.

1. Aisha opened [the starter room](screenshots/living-day.png) on iPhone 17 Pro.
2. Bilal's API save moved and rotated the chair, changed the name, and selected rain and night. Aisha's [revision 1](screenshots/living-night.png) appeared without refresh.
3. Bilal opened [the same revision](screenshots/spouse-restart.png) on iPhone 17 Pro Max. Aisha's API save restored the chair and changed the light. Bilal saw [revision 2](screenshots/spouse-golden.png) without refresh.

The captures predate final preview and inspector changes. An Animated listener warning appeared on the second client. This run did not exercise manual dragging, both native editors together or physical Android devices. Concurrent Worker requests and independent WebSocket clients were tested separately.

## Verification

| Check | Result |
|---|---|
| Cloudflare Worker tests | 33 passed, including conflicting revisions, duplicate retry, reconnect, unrelated couple isolation, access to drafts and publication |
| Mobile tests | 10 passed across navigation and pure scene logic. No component automation |
| Database tests | 3 passed against SQLite |
| Types and lint | All 14 Together projects type-checked. Targeted ESLint checks and asset validator passed |
| Expo | iOS and Android exports passed, about 5.9 MB per Hermes bundle. No fresh signed native builds |
| Worker | Wrangler dry run passed |
| Dashboard | Next production build passed with --webpack. Default Turbopack hit a local CSS worker port restriction |
| Performance | 4.75 MB of room artwork. No measured device FPS, GPU memory or energy results. See [performance guide](HOME_PERFORMANCE_GUIDE.md) |

## Release risks and next steps

The Worker checks membership, copy IDs, placement and revision. WebSocket messages exclude layout content. The admin studio uses an isolated artwork prefix in the existing R2 bucket. Personal images never enter this pipeline. Preview publication conveys no ownership. No client currency grants or paid transactions are enabled. The existing admin authentication and image upload path need production review.

Snapshots and unsaved drafts live in memory. Retry and reconnect are available, but killing the app loses unsaved work. Remote artwork uses an in-memory preview cache. Persistent offline packs, prefetching, adaptive rendering and a complete developer inspector remain open.

Before Phase 3, run two native editors concurrently on suitable hardware, test accessibility and interrupted saves, resolve animation warnings, review artwork, profile representative Android and iOS devices and extend the template and ownership model across rooms. Complete the remaining rooms and catalog before promising a full house. Keep private photo selection, premium entitlements and purchases gated until separately verified.
