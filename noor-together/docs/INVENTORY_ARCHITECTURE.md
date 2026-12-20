# Ownership

On first home read a D1 batch initializes starter copies, the room, placements and the revision-zero record. IDs are deterministic for a couple, key and copy number. Concurrent reads cannot create additional copies. Default ownership totals 12, with two chairs, two lamps and two olive trees. Eight pieces start placed. Count available copies by subtracting placed IDs from owned IDs.

Starter grants remain in owned_items with source and creation time. Admin changes affect future homes only. Returning an item never deletes its ownership. No transfer, revocation, payment or currency creation is exposed here. Add an append-only transaction ledger and server entitlement checks before enabling any paid grant or removal.
