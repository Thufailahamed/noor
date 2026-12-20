# Shopping List Architecture

## Data model
- `shopping_lists` (shared or personal, optional store/colour/template state).
- `shopping_list_items` (normalized name, category/manual flag, quantity, unit, estimated/actual integer minor-unit price, currency, notes, optional photo media, favorited, checked state/by/at, position, source, optimistic version, `client_mutation_id`).
- `shopping_categories` + `product_dictionary` (deterministic classification; 13 categories, 150+ seeded terms; manual correction always allowed).
- `shopping_templates` / `shopping_template_items`; seeded system templates plus couple templates saved from lists.
- `shopping_item_mutations` + `life_sync_receipts` for idempotent offline mutations.
- Legacy `grocery_items` rows are migrated once in `0025_our_life.sql` into one shared list per couple.

## Sync semantics
- Shared lists visible to both spouses; personal lists only to the owner.
- Item create/update returns existing item when the same `clientMutationId` is replayed.
- Update with older `baseVersion` returns `409 version_conflict` and does not silently overwrite the other spouse's change.
- Offline queue on mobile stores idempotent mutations in SecureStore scoped per user and flushes through `POST /life/sync/push`; conflicts return server state so the UI can refresh. Caches are cleared on sign-out through the existing draft registry.
- Realtime events (`shopping.item.added/updated/completed`) carry IDs/checked flag only and are not published for personal lists. No push/inbox noise is created for ordinary shopping changes.

## Shopping mode
Large 44px check targets, category grouping, remaining count, estimated total, search, quick add and completed-item recovery. Offline check/uncheck is optimistic and queued; quick-add of brand-new items while offline is intentionally limited (the name is kept in the input) because server-side category assignment and ID generation require connectivity.
