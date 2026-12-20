# Postcard System

## Purpose

Send illustrated, keepsake-style postcards with an optional private photo or drawing, a short message, a manually entered location label and date label. Location/date are free-text labels typed by the sender — **no GPS, device location, or automatic place detection** is used or requested.

## Catalog

`postcard_templates` (seeded in `phase41_content.sql`): **16 original templates** across 8 collections (`thinking-sun`, etc.), each with:

- `key`, `name`, `collection`, `description`
- palette `background`, `accent`, `ink`
- `artwork_key` (original keyword-based motif rendered by `PostcardArt`)
- default `stamp_key`, `position`, `active`

`GET /postcard-templates` returns active templates. Admin endpoints can list/upsert templates (`/admin/postcard-templates`, audited).

`PostcardArt` (`packages/ui/src/connection-art.tsx`) draws an original editorial postcard: colored ground, sun/rays/motif lines derived from `artworkKey`/`templateKey`, stamp frame, wavy cancellation lines, and optional label. No copyrighted images or competitor assets are used.

## Data model

`postcards`: `id`, `couple_id`, `sender_id`, `recipient_id`, `template_key`, `title`, `message` (≤1200 chars), `media_id`, `drawing_id`, `stamp_key`, `location_label`, `date_label`, `status` (`sent | opened | deleted`), `opened_at`, `saved_at`, `created_at`, `updated_at`.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/postcard-templates` | Active designs (couple auth) |
| GET | `/postcards?box=all|received|sent` | Couple-scoped; unified inbox cards derive from this |
| GET | `/postcards/:id` | Couple-scoped read |
| POST | `/postcards` | Requires paired couple; validates template active, photo is couple-owned image, drawing is author-owned; requires message OR photo OR drawing |
| POST | `/postcards/:id/open` | Recipient first open records event/timeline and publishes `inbox.updated`; sender open is a no-op |
| POST | `/postcards/:id/save` | Keeps in collection (`saved_at`) |
| DELETE | `/postcards/:id` | Sender-only soft delete |

Sending records a timeline event (`postcard_sent`), a content-free analytics event, a neutral `postcard` notification (route only), and realtime `postcard.created` (id only). The mobile studio also posts a chat reference message (`subtype: 'postcard'`) so the partner sees a tappable card in chat.

## Mobile screens

- `postcard-studio` (`/connect/postcard-studio?template=…`): template picker grid with live `PostcardArt` preview, title, message, optional photo (private upload), sender-typed location/date labels, send → navigates to the sent postcard.
- `postcard` (`/connect/postcard?id=…`): full art card with message, labels, photo, drawing; opens automatically for recipient; save / reply (new postcard); link to collection.
- `postcards` (`/connect/postcards`): Received/Sent tabs as a two-column art collection with saved badges and empty states.
- Inbox and Connect "From your spouse" cards use `PostcardArt` thumbnails.

## Privacy

- Photos remain private R2 media behind authorized `/media/:id`; postcard content is never placed in notifications, realtime payloads, analytics, or logs.
- Location labels are optional and manually typed; there is no hidden tracking.
- All reads/writes are couple-scoped and third-couple isolation is tested.

## Tests

`phase41.test.ts` covers 16 postcard templates, sending with validation, recipient open, save, collection boxes, image/media validation, drawing attachment auth, and third-couple isolation. Mobile UI is typechecked and copy-tested; not device-tested.
