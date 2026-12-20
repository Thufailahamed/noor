# Future Letter Architecture

## Model

`future_letters` stores: id, couple_id, author_id, title, body (≤8,000), stationery_key, media_id (couple-scoped private media), status (`draft | scheduled | delivered | cancelled`), deliver_on (`YYYY-MM-DD` local date), deliver_at (UTC ms), timezone, delivered_at, opened_at, cancelled_at, created_at, updated_at. Delivery evidence is appended to `future_letter_delivery_events` (`delivered`, `cancelled` with detail).

## Scheduling and time zones

- The author chooses a future local date and time zone (defaults to the author's profile time zone; validated with `Intl.DateTimeFormat`).
- Delivery time is 09:00 local time on that date, converted to UTC by `zonedTimeToUtc` in `packages/shared-utils` with two-pass offset correction (handles DST; covered by `recommendation.test.ts`).
- `POST /future-letters` requires `deliverOn > today` in the letter's time zone; otherwise `400 invalid_schedule`. Drafts may omit a date.
- `PATCH /future-letters/:id` edits a draft or scheduled letter before delivery and recomputes `deliver_at` if date/time zone changes; editing a delivered/cancelled letter returns `409 locked`.
- `POST /future-letters/:id/schedule` schedules a dated draft; `POST /future-letters/:id/cancel` cancels before delivery; `DELETE /future-letters/:id` removes drafts only.

## Recipient secrecy

- Recipient list endpoint `GET /future-letters?box=upcoming` returns only metadata (`id`, `deliverOn`, `deliverAt`, `stationeryKey`, `timezone`, `locked: true`) — never title or body.
- Recipient `GET /future-letters?box=all` excludes every non-delivered letter authored by the spouse.
- Recipient `GET /future-letters/:id` returns `404` until `status='delivered'`. `POST /future-letters/:id/open` also returns `404` before delivery.
- Notifications are only created at delivery time and use neutral copy (`future_letter`: "A letter is ready to open").
- The Connect overview exposes only upcoming metadata, never title/body.
- Realtime events are emitted only when delivered (`future_letter.delivered`) and opened (`letter.opened`); they carry the letter id only.

## Durable delivery

- No per-couple timer/process. A Worker Cron Trigger runs on the existing API Worker: hourly `0 * * * *` delivers due letters; daily `41 3 * * *` runs housekeeping (which also calls delivery for safety).
- `deliverDueFutureLetters(env, now)` in `services/background-jobs` selects `status='scheduled' AND deliver_at<=now AND delivered_at IS NULL LIMIT 100`.
- **Idempotency:** each delivery executes `UPDATE future_letters SET status='delivered', delivered_at=? WHERE id=? AND status='scheduled' AND delivered_at IS NULL AND deliver_at<=?`. Only the request that changes a row writes the delivery event, timeline entry, notification and realtime hint. Calling the job twice produces zero duplicate deliveries (tested).
- **Validation before delivery:** the query joins `couples` and `couple_members`. If the couple is not active or the author is no longer an active member, the letter is cancelled (`detail='couple_inactive'`) instead of delivered.
- **Unlinking:** `dissolve()` immediately sets scheduled letters to `cancelled` with a `couple_dissolved` event and purges realtime tickets; access to all rows ends with membership. Dissolved spaces are purged after 30 days including media.
- **Account deletion:** membership is dissolved (cancelling future letters), authored media is removed from R2, and cascading foreign keys delete the user's data.

## UI

- Composer: title, body, stationery selection, optional photo, delivery date picker, time zone picker, save draft, seal & schedule; read-only when delivered/cancelled.
- Scheduled letters: status pills, delivery date/time zone, edit, cancel, delete draft.
- Time capsules: upcoming locked metadata (no content), delivered received/mine, tap opens envelope animation and marks opened.
- Tests: past date rejected, exact UTC conversion, recipient cannot see title/body/list/overview, edit allowed before delivery, idempotent delivery, open after delivery, edit after delivery rejected, cancel, unlink cancellation.
