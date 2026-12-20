# Conditional Letters (Open When)

## Purpose

"Open When…" letters are sealed letters written for a future emotional moment: when you miss me, when you need encouragement, when you can't sleep, when we disagree, on a hard day, on our anniversary, or a custom condition. Also supports an optional `availableFrom` date so a letter stays locked until that day (couple time zone).

## Catalog

`open_when_templates` (seeded): **8 conditions** with icon keys:

`miss-me`, `need-encouragement`, `cant-sleep`, `we-disagree`, `hard-day`, `anniversary`, `long-distance`, `need-a-smile` (keys as seeded in `phase41_content.sql`), each with condition text, title, description, `icon_key`, position, active. Custom conditions are always allowed through `customCondition`.

## Schema

`open_when_letters`: `id`, `couple_id`, `author_id`, `condition_key` (nullable for custom), `custom_condition`, `title`, `body` (≤6000 chars), `stationery_key`, `media_id`, `voice_letter_id`, `drawing_id`, `available_from` (YYYY-MM-DD), `status` (`draft | sent | opened | deleted`), `opened_at`, `created_at`, `updated_at`, `deleted_at`.

## Sealing and authorization

`toOpenWhen(row, viewerId, timeZone)` returns:

- Always: id, authorId, conditionKey/customCondition, title, stationeryKey, availableFrom, status, openedAt, createdAt/updatedAt, `isMine`, `locked`.
- Only when `(status === 'opened' || isMine) && !locked`: `body`, `mediaId`, `voiceLetterId`, `drawingId`.

`locked` is true for the recipient when status is not `opened`, `available_from` is set, and `available_from > today` in the couple time zone (unlock is date-based, evaluated server-side; never a client timer).

List endpoint returns metadata only for sealed recipient letters (no body/media/drawing/voice ids). Detail endpoint:

- author can always read own letter
- partner gets 404 for drafts
- partner gets `403 sealed` for unopened sent letters (body not returned even though list metadata is visible)
- `POST /open-when-letters/:id/open`:
  - author call returns own letter (no state change)
  - draft → 404
  - if `available_from` is in the future for the couple time zone → `403 locked_until` with date
  - otherwise atomically sets `status='opened'`, `opened_at`, timeline event `open_when_opened`, publishes `inbox.updated`, returns full content.
- PATCH is author-only and allowed only while `draft` or `sent` (not opened) → `409 locked` after open. Setting `draft: false` publishes notification/realtime.
- DELETE is author-only while draft or sent (soft delete); opened letters cannot be deleted by sender.

Attached drawing/voice/photo/stationery are validated to belong to the same couple, the author (drawing/voice), and active stationery template. Letter must contain body text or at least one attachment.

## Notifications and privacy

On send: neutral `open_when` notification with route `/connect/open-when?id=…`, realtime `open_when.created` id-only, timeline metadata "Wrote an Open When letter", analytics `open_when_sent`. No content is present in any of these. `inbox.updated` on open carries type/id only.

## Mobile screens

- `open-when` (`/connect/open-when`): sealed letter list split into Received and Mine, with envelope art, lock/date pill, opened state, and empty states. With `?id=…`: sealed envelope view and Open button (disabled if locked) or opened letter with stationery paper art, title, body, optional photo, voice player, drawing; edit/delete for author.
- `open-when-compose` (`/connect/open-when-compose?id=…`): condition chips + custom field, title, body, photo, stationery picker, availableFrom `DateField`, save draft/send, edit locked state. (Voice/drawing attachments are supported by the server and types/client; the current compose UI exposes text/photo/stationery — attaching an existing voice/drawing through the API is available, UI attachment pickers are a follow-up.)

## Tests

`phase41.test.ts` covers templates, sealed metadata hiding, draft privacy, open returning body, second open/lock semantics, `available_from` locking (`locked_until`), PATCH after open → 409, attachments validation, delete rules, and third-couple isolation.
