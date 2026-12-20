# Memory Globe

Engine: `packages/creative/src/experiences.ts` (`buildMemoryGlobeData`, `projectGlobePoint`, `globeGraticule`); mobile: `features/creative/experiences.tsx` (`MemoryGlobeScreen`).

## Inputs and privacy

The globe is built only from voluntary approximate place labels added to memories (`GET /memories/map` pins) and travel journals. It never reads GPS/exif location or tracks devices. Places without approximate coordinates are plotted at a deterministic placeholder and flagged approximate; the UI and engine notice state this clearly. Year filters use memory dates; trips show route connections only when places are explicitly listed/matched within a trip.

## Rendering

- `projectGlobePoint` orthographically projects latitude/longitude onto a 2D sphere with rotation and tilt; `globeGraticule` generates original wireframe lines (no third-party map tiles/datasets).
- React Native SVG draws the sphere, graticule paths and selectable points; points vary with memory count and depth opacity.
- Controls: auto-rotate pause/play, rotate left/right, reset view, year chips, selectable point details with cover photo and links to memories, readable places list and trip cards with links to travel journals.

## Tests and limits

- Engine tests cover globe data aggregation, approximate labelling, deterministic projection and graticule generation.
- Globe screen was typechecked and bundled but not tested on a device; SVG point hit areas are small, so the accessible places list is provided as the primary alternate navigation.
- No geocoder, map tiles, country boundary polygons or precise GPS; no fabricated routes. Trips without matching places show no route line rather than an invented path.
