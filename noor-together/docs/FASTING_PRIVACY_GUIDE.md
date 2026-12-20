# Fasting privacy guide

## Defaults

Every fasting record in `fasting_records` is created with `visibility='private'` and `user_id` set to the authenticated user. Even within a shared couple space, the spouse cannot read it unless the owner explicitly changes that specific entry to `shared`.

## API

- `GET /deen/fasting` returns the caller's entries as `items`. `shared` is empty unless `includeShared=1` and the couple is active; then it returns only rows the partner explicitly marked `shared` (and never their note/reason unless shared with that entry).
- `PUT /deen/fasting` upserts by `(user_id, day, kind)` with status `fasted`, `missed`, `excused` or `not_fasting`, optional note and `visibility` default `private`. No reason is required.
- `PATCH /deen/fasting/:id` and `DELETE` are owner-only.
- `DELETE /deen/fasting` with `{confirm:'CLEAR'}` clears the owner's entire private history.
- `GET /deen/fasting/summary` is a private aggregate count with no streak, score or relative ranking.
- No realtime events are published for fasting records or edits. `safenEventData` explicitly denylists `fastingStatus`, `prayerStatus`, `medical`, `reason`, `note` etc.

## Rules in code and tests

- API tests create a `missed` Ramadan record with a sensitive note; the spouse's default list and `includeShared=1` list contain no trace; only after explicit `PATCH visibility='shared'` (which also removes the note in the test) does the spouse see the chosen day.
- Unrelated third accounts receive 404 on delete attempts.
- Revoking the `fasting` sharing scope in `PUT /deen/sharing` sets all shared fasting rows private immediately.
- Reminders never inspect fasting records; there is no “you didn't fast” notification.

## Language

Status labels in the mobile UI are neutral: “Fasted”, “Not fasting today”, “Excused — no details needed”, “Did not fast (optional note)”. The summary notice says missed days are never shown as failure.

## Limits

No medical or menstrual cycle advice is provided. The journal is intentionally a simple user-owned log.
