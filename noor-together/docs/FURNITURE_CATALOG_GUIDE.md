# Catalog operations

For a placeable starter piece, add an original cutout and crop, register a piece in hearth.ts, add the matching item_catalog row in a forward migration and update the checksum. Add a starter coordinate only if one copy is guaranteed. Existing mount types need no renderer changes. Check both orientations, quantity limits and previews before merging.

The Furniture console requires catalog.manage. Choose an RGBA PNG up to 1 MiB and 1536 pixels per side. Set its collection, category, footprint, mirror support and premium label. Save a draft, inspect the footprint, then publish or retire it. The store displays previews only. A revised upload gets a distinct ID and content hash. The console's schematic preview cannot validate actual collisions.

POST /admin/furniture/image accepts PNG bytes and returns a SHA-256 hash. POST /admin/furniture takes name, collection, category, width, depth, rotatable, premium and hash. GET /admin/furniture lists the latest 50. GET /admin/furniture/{id}/image resolves only the catalog R2 prefix. PUT /admin/furniture/{id} takes status. GET /admin/starter and PUT /admin/starter/{key} manage future quantities from one to five. Changes are audited. Production needs full image decoding, rights review, retention and pagination.
