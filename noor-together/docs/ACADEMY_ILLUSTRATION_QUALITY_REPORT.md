# Academy Illustration Quality Report (Phase 10.2)

## System delivered

- **Course/story/workshop/path covers:** original procedural SVG `AcademyCover`
  (`apps/mobile/src/features/academy/art.tsx`) with 10 distinct compositions keyed by
  path/cover: arch (foundations/islamic), conversation bubbles, bridge (conflict), coins/chart
  (finance), home/plant, story characters + speech panel, workshop pair, garden/Ramadan, dotted
  path (curriculum), study books/globe. Deterministic; supports full and compact (`96×64`)
  variants; accessible image role/label; light/dark friendly.
- **Story scenes:** `StorySceneBackground` in `animated.tsx` composes an environment by key and
  object affordances: gradient sky day/night, sun/moon/stars, outdoor landscape or room, window/
  arch, bookshelf with books, pendant/table lamp, table with cups/books/plant, floor and
  furniture shadows, potted plants; camera framing shifts/scales. Objects are positioned on a
  perspective stage rather than scattered decoration.
- **Character figures:** layered SVG figures with consistent palette, hijab/no-hijab variants,
  clothing gradient, facial expression variants (7 expressions), sitting/standing/walking poses,
  hand/arm and listening cues.

## Provenance & licensing

Seeded rows in `academy_artwork_assets` cover course covers, 50 lesson scenes, 20 scenario
scenes, story covers (20+12), 2 workshop covers and 12 character sheets. Provenance/license are
explicitly original NOOR Together procedural artwork. Database tests verify 12 character sheet
rows and FK cleanliness; asset table has no untracked stock/stock-like assets.

## Coverage by requested collection

| Collection | Key/cover support | Status |
| --- | --- | --- |
| Marriage foundations, communication, conflict, finance, peaceful home | Dedicated path motifs + 50 lesson scene keys | Procedural delivery |
| Family life, parenting, personal development, long-distance, Ramadan | Environment registry + scene compositions (family rooms, playroom, airport, Ramadan dining, seaside, etc.) | Procedural delivery |
| Appreciation, household organization, shared learning | Story/workshop covers + scenes; home/study/workshop motifs | Procedural delivery |
| Knowledge/audio/video/workbook specific plates | No new dedicated raster art; transcript-only media; no workbook editor | Not applicable / missing |

## Honest limitations

- These are **original procedural illustrations**, not hand-finished painted/raster plates and
  not 300 unique illustrations. Category volume targets in the brief remain a production asset
  commission task.
- No actual device screenshot review was performed; composition math was code-reviewed and
  typechecked, and mobile export/build tests pass. Visual regression remains Blocked.
