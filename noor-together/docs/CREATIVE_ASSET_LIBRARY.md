# Creative asset library

The Creative Studio adds 92 original decorative assets on top of the Phase 7 `memories_asset_library` (303 assets) and organizes them into 10 collections.

## Asset kinds added

| Kind | Count | Examples |
|---|---|---|
| botanical | 12 | pressed flowers, leafy sprays |
| ribbon | 8 | bows, ribbons, seals |
| envelope | 6 | wax-seal envelopes |
| gift_box | 6 | keepsake boxes and chests |
| washi_tape | 8 | patterned tapes |
| paper_texture | 8 | cotton rag, kraft, linen textures |
| film_strip | 6 | sprocket strips, film frames |
| islamic_geometric | 8 | original geometric stars/arches (no scripture) |
| travel_illustration | 6 | compass, postcard, suitcase |
| vintage_object | 6 | teapot, frame, lantern |
| eid_decoration | 6 | lanterns, bunting, garlands |
| wedding_decoration | 6 | bouquets, rings, arch |
| decorative_shape | 6 | editable shapes |

Every row has a unique `creative:<kind>:<key>` id, collection, tags in JSON data, premium/future-Plus metadata, published status, version, provenance (`Original NOOR Together procedural artwork`) and licence (`NOOR Together original work`). Generated seed rows are deterministic; the database test asserts no `creative:*` asset has empty provenance or licence.

## Rendering honesty

Most of these assets share procedural vector/motif renderers (`MemoryMotif`, `MemoryPattern`, shapes) driven by their motif/palette metadata. They are original compositions with recorded provenance, but they are **not** 92 unique hand-drawn illustration plates. This is an explicit remaining artwork task.

## Collections

Ten curated collections (`creative_asset_collections`) group assets for discovery (`GET /creative/assets/collections`). Membership is stored in `creative_asset_collection_items`. Admins can create/update collections and toggle asset publication via `/admin/creative/collections` and `/admin/creative/assets`.

## Client usage

`GET /creative/assets?kind=&collection=&q=&favorite=1` returns paginated metadata; favourites are tracked in `creative_asset_favorites`. In the editor, holding/choosing an asset inserts a sticker, tape or frame layer referencing the asset key. Users cannot upload external vector assets into the shared catalog.
