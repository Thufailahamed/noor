# Islamic artwork guide

## What exists (original)

- **SVG illustrations in `apps/mobile/src/features/deen/shared.tsx`**: eight `DeenHero` variants — `dashboard` (arch, geometric star, lanterns, crescent), `quran` (arch, book stand silhouette, lanterns), `duas` (crescent, hanging lanterns, flowers, soft hills), `ramadan` (night sky, crescent, three lanterns, architectural skyline, arcs), `eid` (bunting, crescent, lantern, domes), `salah` (mihrab arch, prayer rug), `dhikr` (bead ring with 27 beads and pendant), `calendar` (eight-fold geometric star with crescent), `learn` (arch bookshelf with books and lanterns). Drawn from palette tokens; scale losslessly; no Arabic text in artwork.
- **Compass dial**: original SVG in `salah.tsx` (gold ring, ticks, needle, hub).
- **Dua card previews**: original card frame concept with geometric seal and typography; card style keys persisted.
- **Seasonal home items**: ten catalogued decorations (`ramadan-nights` theme: golden lantern, crescent ornament, woven rug, date bowl, classic lantern; `eid-celebration`: bunting, tea pot, patterned cushion, gift box, flower garland) referencing existing original NOOR artwork keys in `packages/ui/src/artwork`.
- **Existing UI artwork** reused: `Panorama` covers, game/memory/festive illustrations (used only as keys, not regenerated).

## Rules

- Do not generate depictions of Allah or Prophets.
- Do not use AI-generated Arabic calligraphy as verified religious text. Artwork contains no Quranic or supplication text; all Quranic text is rendered from the verified data with the verified font.
- Sacred objects (Quran stand, prayer rug) are represented respectfully as prompts/icons, not placed in inappropriate positions or covered with fake scripture.
- If artwork is missing, say so; do not claim the Phase 6 target of 100 premium 2.5D illustrations is met.
- New artwork must be original or appropriately licensed, with source/licence recorded in the source registry or asset credits.

## Missing / not done vs targets

- Target 100 original illustrations: currently zero raster premium 2.5D illustrations were added in Phase 6; the implemented artwork is original vector/SVG art and reuse of existing NOOR artwork. A full premium illustration pack (Quran reading environments, gardens, mosques, pilgrimage scenes, Eid scenes, empty/loading states, collection covers) remains open.
- Seasonal home decorations are catalog material + selection state; full in-scene visual placement in the 3D/2D virtual home requires scene integration work.
- No AI image generation was performed in this phase.

## Phase 6.1 update

New original procedural SVG artwork system in `apps/mobile/src/features/deen/v2-art.tsx`: 10 Journey environments, 12 Quran Immersion environments + ambient overlays, 24 stationery designs, 8 reflection card styles, Dua Garden board + 10 flowers, 8 Eid cards, 12+ Discovery motifs, crescent countdown and letter reveal. Reused 19 existing original NOOR webp festive/architecture assets for seasonal home overlay. Raster/2.5D/Blender art batch remains missing; no AI-generated Arabic calligraphy or depictions of Allah/Prophets. See `ISLAMIC_ASSET_PIPELINE.md`.
