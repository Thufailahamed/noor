# Memory Map & Travel Collections

## Privacy-by-design map

The Memory Map is a private, voluntary geographic visualization. It is **not** a tracking product:

- No device geolocation permission is requested for map/memory features.
- No continuous location tracking, spouse location monitoring or background location access.
- No precise GPS metadata from uploaded photographs is read, stored or published; mobile `pickAndUploadImage` re-encodes the image and marks `metadataRemoved`, and the API accepts only user-entered approximate labels/precision.
- No third-party map tiles / paid map SDK are used; therefore there are no map API expenses and no external location requests.
- Locations are optional; users can remove location metadata by editing a memory and setting precision `none`.

## Data model

- `memory_locations` (replaces/extends any inline fields): `memory_id` PK, `couple_id`, `label`, `city`, `country`, `precision` (`none|approximate|city|country`), optional rounded `approx_lat/approx_lng` (only stored when precision `approximate`, rounded to 2 decimals), timestamps.
- `travel_collections`: `couple_id`, created_by, `title`, `destination`, `country`, `cover_media_id`, `start_date`, `end_date`, `notes`, `status` (`active|archived`).
- `travel_collection_memories`: travel_id, memory_id, day_date, position, added_at.

## API

- `GET /memories/map` → `{ pins, places, travel, notice }`. Only memories accessible to caller with location precision ≠ none are included. `places` aggregates counts by city/country for clustering; `pins` include approximate coordinates only when explicitly chosen. `travel` lists active journals.
- `POST /memories/travel`, `GET /memories/travel`, `GET/PATCH/DELETE /memories/travel/:id`, `POST /memories/travel/:id/memories`, `DELETE /memories/travel/:id/memories/:memoryId`, `POST /memories/travel/:id/book`.
- Travel memory addition requires an accessible memory (author own or shared); spouse private memories return 404. Removing from a travel journal never deletes the memory.
- Travel book export: `travel_book` PDF + structured manifest (trip, notes, day-ordered memories) via `processExportJob`, downloadable as authorized export media.

## Mobile UI

- **Memory Map** (`experiences.tsx`): editorial map-texture illustration with original `MemoryPattern` 'map', clickable place labels with counts, pinned memory cards with thumbnails/place/date opening memory detail, travel journal list with create link, and explicit privacy notice ("never tracks device location ... no precise GPS").
- **Travel journals**: list + create sheet (title, destination, country, start/end date, notes), detail with destination/dates/notes, add memory sheet (accessible memories only), remove from trip, export travel book, delete journal (memories kept).
- **Memory creation** exposes optional place label/city/country + precision selector (`No location`, `City`, `Country only`) with notice that only typed labels are stored and precision details are never read from EXIF/GPS.

## Limitations

- No interactive draggable map canvas or offline map tiles; map is a private list/place visualization with original pattern art.
- No city geocoding/autocomplete; users type labels.
- Hijri calendar display in Memory Calendar is an estimated display (`Intl` islamic-umalqura) and is not a confirmed local moon-sighting date.
- Approximate lat/lng schema exists but the mobile composer does not collect coordinates (labels only).
