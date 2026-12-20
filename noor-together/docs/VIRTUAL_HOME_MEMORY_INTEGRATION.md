# Virtual Home Memory Integration

Photographs, albums, scrapbooks and keepsakes connect to the existing shared virtual home through the `home_object_actions` interaction registry and the `memory_wall_frames` / `memory_garden_plants` displays.

## Interaction registry (seeded)

`database/seeds/memories.sql` adds `INSERT OR IGNORE` rows to the existing `home_object_actions` table (`object_key`, `action_key`, route, position):

| Object | Action | Route |
|---|---|---|
| frame | memory_wall | `/memories/frames` |
| frame | memory_map | `/memories/map` |
| bookshelf | scrapbooks | `/memories/scrapbooks` |
| garden_bench | memory_garden | `/memories/garden` |
| writing_desk | new_memory | `/memories/create` |
| wall_calendar | memory_calendar | `/memories/calendar` |
| mailbox | time_capsules | `/memories/capsules` |
| table | keepsakes | `/memories/keepsakes` |

The existing connection home-spots UI (`apps/mobile/src/features/connect/home-spots.tsx`) reads `/connection/home-actions` from this registry and renders tappable objects with labels. The existing home destination `memories` also points to `/memories/overview`, and the Journey tab links to Memories.

## Memory wall frames (`memory_wall_frames`)

Fields: couple_id, created_by, `frame_key`, `style_key`, `placement` (`wall|desk|shelf|chest|postcard_board|digital_frame`), `room_key` (living/bedroom/study/garden), normalized x/y, scale, rotation, `memory_id`, `media_id`, `slideshow_enabled`, `slideshow_interval_seconds`, crop x/y/scale, caption, timestamps.

Rules (server-enforced):

- Creating/updating a frame with a memory requires an accessible memory with `visibility='shared'` and `status='active'`; private memories are rejected (400).
- Frame frameKey must be a published asset in `memories_asset_library` kind `frame` (10 styles used in mobile UI: champagne, ivory, gold-leaf, film, lace, minimal, vintage, arch, linen, postcard; 42 seeded including variants/aliases).
- Media must belong to couple, be available, and be couple-visible OR referenced by a shared memory/album/scrapbook (otherwise rejected). If memoryId given without mediaId, the memory cover/primary photo is used.
- Selecting media creates a `media_references` row (`ref_type='frame'`, ref_id=frameId); visibility recomputed → couple.
- Authorization: all frame endpoints are couple-scoped; unrelated couples get 404.
- Revoking memory sharing clears `memory_id`, `media_id`, `caption`, deletes frame media references and recomputes media visibility immediately; the frame becomes empty (no private leak). Deleting a memory does the same.
- Realtime `memory.frame.updated` carries ids only; frames render optimized `thumbnail` via authorized `/memories/media/:id`.
- Slideshow fields are stored/editable (interval 3–120s) but automatic multi-photo slideshow transition is not yet implemented — single photo frames display; "slideshow display" is prepared metadata.

## Mobile Memory Wall screen (`frameworks`/`MemoryFramesScreen`)

- Editorial hero; privacy note; stage preview with wall texture and frames positioned using x/y with frame style colours/borders; "rooms" listing; add/edit frame sheet: choose shared memory, frame style chips, placement chips, room select, caption, slideshow toggle & interval, position nudge buttons; list of placed frames with thumbnails, metadata, edit/nudge/remove/open memory actions; delete confirmation keeps memory.

## Memory Garden integration (`memory_garden_plants`)

- Commemorative plants are symbolic only. Schema: plant_key, name, note, planted_on, optional `memory_id`, marker_key, flower_key, position.
- Memory link requires shared active memory (private rejected); revoking sharing clears the link; removing plant keeps memory.
- No plant health, growth, worship/activity dependency, relationship score, or disclosure of sensitive memories through garden objects. Mobile screen shows original flower motifs, optional linked memory thumbnail, add plant sheet (9 plant types, name, planted date, note, shared memory chips), remove confirmation.
- Existing Phase 3 pet/garden systems are untouched; memory garden is a separate commemorative layer.

## Limitations

- No actual 3D/2.5D furniture placement integration inside the living-room scene for memory frames yet; frames are placed/edited in the dedicated Memory Wall home surface and reachable from home interaction points. Furniture placement transform registry integration is prepared via `room_key/x/y` fields.
- Slideshow playback not implemented.
- Garden plants not drawn on the existing isometric garden canvas; displayed in Memory Garden screen using original motifs.
- No physical frame crop UI beyond cover crop fields in API (mobile uses cover defaults).
