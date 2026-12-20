# Digital Gifts

Engine: `packages/creative/src/experiences.ts` (`GIFT_ARCHETYPES`, `validateGiftAssembly`, `giftVisibilityForRecipient`); server: `lib/creative.ts` + `routes/creative.ts`; mobile: `features/creative/gifts.tsx`.

## Archetypes (8)

A Box of Memories (up to 12 items), A Bouquet of Photographs (9), A Collection of Love Letters (8), A Miniature Scrapbook (10), An Anniversary Treasure Chest (15), A Personalised Photo Frame (3), A Travel Memory Collection (12), A Dua Letter Collection (7). Each restricts allowed item kinds (`photo`, `letter`, `voice`, `memory`, `dua_letter`, `postcard`), maximum item count, container, opening animation and original decoration key.

## Rules

- Personal keepsakes only — **no paid randomized rewards, loot boxes, gambling, rarity or scores**.
- Items are meaningful references the sender explicitly selects (authorized photographs/videos/voice recordings, memories or user-written notes/letters). Empty gifts fail validation.
- Drafts are visible only to the sender. Sending immediately makes content available to the recipient; scheduling creates a `scheduled` gift and `scheduled_gift_deliveries` row.
- Before delivery, the recipient sees only a sealed notice — never title, message, item count or items. The server applies this filtering in `digitalGiftDto`; tests verify sealed/scheduled gift privacy and unrelated-account denial.
- `deliverDueGifts` runs lazily on gift routes and from scheduled Worker jobs; it delivers due gifts only for active couples and skips cancelled/draft gifts. Recurring delivery, cancellation and unlink cleanup are tested.
- Sender can edit draft content, send, cancel draft/scheduled gifts, or delete draft/cancelled gifts. Deleting/cancelling releases media references so media access is revoked (unless otherwise referenced). Unlinking a couple (`dissolve`) cancels pending/scheduled gifts and their delivery rows.

## Mobile UI

Create gift sheet with archetype selector, title/message, items from memories or custom note/letter, delivery now/scheduled date (local timezone), validation errors/notices; gift list grouped by all/received/sent; detail panel showing sealed state or contents with authorized image/voice rendering; send/cancel/delete actions; recipient open action.

## Limitations

- Delivery time is stored as a timestamp and timezone; scheduled delivery UI offers a date at 09:00 local time rather than arbitrary time pickers.
- No push notification is guaranteed to be sent by the phase code for every gift transition; delivery is server-checked when the Worker cron runs or the app reads gifts.
- Not verified end-to-end on two physical devices.
