# Islamic asset pipeline and artwork inventory (Phase 6.1)

## Asset provenance rules

- Original artwork only, created in code (vector SVG/RN views) or existing NOOR Together original `.webp` artwork stored in `packages/ui/src/artwork/`.
- No third-party illustrations, stock photos or copied app artwork were added.
- **No AI-generated Arabic calligraphy** is ever used as verified Quran text or decorative Quranic text. Quran text is always rendered by typography components from the hash-verified Tanzil corpus, and is never warped, clipped, rotated or placed inside decorative patterns.
- No depiction of Allah or Prophets.
- Every asset has provenance: procedural SVG is authored in `apps/mobile/src/features/deen/v2-art.tsx`; reused webp art is mapped in `packages/ui/src/artwork.tsx` (`seasonalArt`) and was already part of the NOOR original artwork set.

## New original procedural artwork produced in Phase 6.1

| System | Count | Location | Notes |
|---|---|---|---|
| Ramadan Journey environments | 10 distinct illustrated SVG scenes | `JourneyScene` in `v2-art.tsx` | crescent courtyard, lantern market, peaceful garden, quiet library, desert sunrise, mountain dawn, evening village, moonlit arches, Eid courtyard, river lanterns; each with unique palette. |
| Quran Immersion environments | 12 layered SVG environments with separate animated overlays | `ImmersionBackdrop` | stars, ocean, rainy forest, mountain sunrise, desert sunset, moonlit courtyard, flower garden, waterfall, cloud night sky, reading room, snow mountain, Ramadan lantern courtyard. Overlays: twinkle stars, drifting clouds, rain streaks, floating petals, snow, lantern glow, water shimmer. |
| Journey/pathway cards | Reuses 10 environments at compact sizes | `JourneyScene` | Rounded, cropped, no Arabic art. |
| Dua Letter stationery | 24 original designs / 9 collections | `StationeryCard` + `Motif` in `v2-art.tsx`; DB rows `deen_dua_letter_stationery` | Motifs: crescent, stars, geometric, rose, botanical, lanterns, waves, shell, petals, frame, arch, palm, tile, rule, sprig, eid, bunting, garden. |
| Reflection card styles | 8 backdrop styles | `ReflectionCardBackdrop` | emerald arch, midnight gold, sage botanical, desert dawn, blossom silk, lantern night, ocean mist, rose garden. |
| Dua Garden | Board scene + 10 original flower SVGs | `GardenFlower`, `dua-garden.tsx` | jasmine, rose, daisy, lavender, tulip, olive, bluebell, lotus, marigold, iris. |
| Eid greeting cards | 8 original designs | `EidCardArt` | lantern, crescent, garden, stars, bunting, rose, ivory, emerald. |
| Discovery illustrations | 12+ motifs | `DiscoveryArt` | quran, kaaba, madinah/mosque, library, stars/astrolabe, paper, calligraphy motif (geometric stroke, no real words), lamp, plant, home, tea, travel. |
| Countdown/seasonal effects | Crescent countdown, seasonal decor overlay, letter reveal | `CrescentCountdown`, `SeasonalDecorLayer`, `LetterReveal` | Motion suspended on blur/background; reduced-motion respected. |

## Reused existing original NOOR artwork

- `packages/ui/src/artwork` contains the pre-existing original `.webp` illustration library (games, mood, food, garden, pets, festive, architecture, ocean, forest, travel, memories — >150 files).
- `seasonalArt` exports 19 festive/architecture keys used by the seasonal home overlay (gold lantern, crescent ornament, date bowl, bunting, teapot, patterned cushion, gift box, flower garland, ceramic star, moon cookie, baklava plate, tea cup, curtain, rug, lantern, mosaic fountain, archway, olive planter, gazebo).
- Existing `DeenHero` variants (dashboard, quran, duas, ramadan, eid, salah, dhikr, calendar, learn) remain used for existing screens; new screens call `JourneyScene`/`ImmersionBackdrop`/`DeenHero` as appropriate.

## Target vs delivered (honest)

| Requested target | Delivered | Status |
|---|---|---|
| 12 Quran Immersion environments | 12 procedural layered environments (animated overlays, static mode) | Met in vector/procedural form; no painted raster art. |
| 10 Ramadan Journey environments | 10 | Met in vector/procedural form. |
| Ramadan home decorations | 4 themes / 24 items layered with existing original artwork | Met functionally; additional painted furniture variants missing. |
| 20+ Dua Letter stationery | 24 original designs across all 9 collections | Met in vector/procedural form. |
| Discovery illustrations/diagrams | 12+ vector motifs + original card layouts | Partial: no detailed historical maps/scene paintings. |
| Eid artworks/cards | 8 original card designs + courtyard/seasonal items | Met functionally in vector form. |
| Learning collection covers | Existing DeenHero cover key + typography; no new painted covers | Partial. |
| Hajj/Umrah educational illustrations | Discovery kaaba/geography card + travel mode UI; no detailed architectural plates | Partial, intentionally avoids depicting rituals/figures. |
| Blender/2.5D raster asset batch | Not produced | **Missing** — no Blender/3D pipeline was available or run. Procedural SVG provides lightweight environments instead. |

## Optimisation guidance for future assets

- Prefer SVG for patterns/icons/overlays; raster `.webp` at 2x–3x for illustrated scenes, with per-density variants and lazy loading.
- Keep environment layers small (<= 12 layers per scene) and use `useMemo`/static SVG to avoid re-render cost; animate opacity/transform with native driver only.
- Suspend environmental loops when screen blurs or app backgrounds (`useFocusEffect` + `AppState` already implemented in `v2-art.tsx`).
- Do not bake Quranic Arabic into artwork; always render text with `DeenArabic`/`DesignTokens` typography from verified data.
- Record every new asset in this doc and its source/licence in `ISLAMIC_CONTENT_LICENSES.md`.
- No generated Arabic calligraphy; human review required for any decorative Arabic word.
