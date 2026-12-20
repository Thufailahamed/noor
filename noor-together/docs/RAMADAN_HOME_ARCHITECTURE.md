# Ramadan virtual home architecture

Seasonal decorations for the existing shared virtual home. Everything is cosmetic and optional, and is never unlocked by prayer, fasting, Quran reading or Dhikr counts.

## Data model

- `home_seasonal_themes` — four published themes seeded: `ramadan-nights`, `eid-celebration`, `ramadan-courtyard`, `eid-garden`.
- `home_seasonal_items` — 24 items total (lanterns, crescent ornament, rug, date bowl, teapot, cushion, curtain, arch, fountain, planter, table, flowers, gift boxes, bunting, cushion, gazebo and more), each with `art_key` pointing to original NOOR artwork already bundled in `packages/ui/src/artwork` (`seasonalArt` map).
- `home_seasonal_preferences` — per-couple active `theme_key` + `enabled` flag.
- `home_seasonal_item_preferences` — per-couple disabled item keys for the active theme.

## API

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/home/seasonal` | couple | Published themes + items, `selected` incl. `disabledItemKeys`, notice. |
| PUT | `/api/v1/home/seasonal` | couple | Apply/switch/remove theme. Validates published theme. Publishes `deen.home.season` identifiers only. |
| PUT | `/api/v1/home/seasonal/items` | couple | Enable/disable an item. Rejects items not belonging to the currently active enabled theme (`400 no_active_theme`). Publishes `deen.home.season`. |

## Mobile rendering

- `apps/mobile/src/scene/SeasonalOverlay.tsx` fetches `/home/seasonal` quietly and renders `SeasonalDecorLayer` above the shared home stage (`SharedHome.tsx`). It is `pointerEvents="none"` and fails silently.
- `apps/mobile/src/features/deen/ramadan-home.tsx` (`/deen/ramadan-home`) shows a preview scene, applies/removes themes and toggles individual decorations; changes are shared with the spouse in realtime.
- Dashboard and Ramadan screen link to the seasonal home screen.

## Interactive Ramadan home objects

`/api/v1/deen/home-actions` reads the existing `home_object_actions` registry and now includes:
- `ramadan_lantern` → `/deen/ramadan-journey` (Journey) and `/deen/ramadan`.
- `quran_stand` → `/deen/quran` and `/deen/immersion`.
- `writing_desk` → `/deen/reflections` and `/deen/dua-letters`.
- `bookshelf` → `/deen/learning` and `/deen/discovery`.
- `wall_calendar` → `/deen/calendar` and `/deen/ramadan-calendar`.
- new objects: `iftar_table` → `/deen/kitchen`, `gift_box` → `/deen/eid`, `garden_bench` → `/deen/ramadan-sessions` and `/deen/dua-garden`.

Objects only return static routes and labels. Private worship records are never displayed through shared home objects.

## Artwork and performance

Original reusable NOOR festive/architecture webp artwork is layered by the client. No new raster textures are required for the overlay; images are rendered with `resizeMode="contain"` and only enabled items are mounted (max 8 in the overlay). Seasonal removal is immediate.

## Known gaps

- Decoration placement is a curated overlay rather than editable isometric furniture placement inside the 3D-style room layout; this is intentional to preserve the existing home layout invariants.
- Additional original seasonal illustration targets (rug/furniture variants, custom courtyard sets) are not yet produced; see `ISLAMIC_ASSET_PIPELINE.md`.
- Device visual QA of the overlay was not run in this environment.
