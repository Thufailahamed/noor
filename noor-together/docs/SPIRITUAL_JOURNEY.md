# Our Spiritual Journey

A voluntary shared timeline of meaningful memories. It is not a religious progress measurement and is never populated automatically from worship records.

## Data model

`deen_spiritual_journey_entries`: `id`, `user_id`, `couple_id`, `title`, `body`, `category` (`first_ramadan|quran_session|reflection|learning|hajj_umrah|eid|family_milestone|charity|gratitude|other`), `entry_date` (YYYY-MM-DD), `visibility` (`private|shared`), `photo_media_id` (optional, private couple media), timestamps.

Private by default. Only entries explicitly set `shared` are returned to the active spouse. Only the owner can edit/delete. Unrelated accounts and unlinked couples see none of the shared entries.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/deen/spiritual-journey` | Own entries + active spouse's shared entries (newest first), categories, notice. |
| GET | `/api/v1/deen/spiritual-journey/export?format=json\|text` | Export of exactly what the caller can see (own + shared spouse entries), including `photoMediaId` references. |
| POST | `/api/v1/deen/spiritual-journey` | Create entry; `visibility='shared'` requires active partner; optional `photoMediaId` must belong to the caller or their couple media. |
| PATCH | `/api/v1/deen/spiritual-journey/:id` | Owner only; validates media ownership. |
| DELETE | `/api/v1/deen/spiritual-journey/:id` | Owner only. |

## Mobile

- `/deen/spiritual-journey` — timeline cards, filter (all/shared/private), photo rendering via `PrivateImage` (authenticated, no public URL), edit own/deletion confirm, export via native share sheet.
- `/deen/spiritual-journey-entry` — create/edit with title, category, date, notes, visibility, optional private photo uploaded via `pickPhoto()` (couple media) with change/remove.

## Phase 7 scrapbook hook

Entries already store optional `photo_media_id`, `entry_date`, `category` and explicit visibility. The export endpoint is the stable read contract for future scrapbook/anniversary generation; scrapbooks must preserve the same privacy filtering and must not read private entries of the spouse.

## Verification limits

API tests cover private defaults, shared visibility, unrelated couple isolation, edit/delete restrictions, revocation, export content, and cross-couple photo rejection. No real device photo upload was run; the UI relies on existing private media picker utilities.
