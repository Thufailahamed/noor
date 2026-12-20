# Manifest v1

The piece factory in packages/types/src/hearth.ts emits serializable definitions. id is the immutable key. name, description, collection, category, rooms, rarity, price, ownership and entitlement describe the listing. The bundled manifest is the available starter set. image and preview share a PNG. crop is left, top, width, height in source pixels. width is projected width. anchor is the vertical foot fraction with horizontal centre fixed. w and d count cells. support is the surface lift. mount, rotations, action and animation drive behavior. A 90 orientation uses a mirror variant.

Run node scripts/check-assets.mjs from noor-together. It verifies pinned bytes, RGBA type, dimensions, size, crops, anchors, orientations, IDs, starter references and footprints. It does not measure transparent margins or certify art quality. Remote previews have a separate content hash and no executable fields.
