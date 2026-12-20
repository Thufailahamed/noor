# Anniversary Experience

Anniversaries are fully configurable and optional. NOOR does not assume that all Muslim couples observe anniversaries in the same way; experiences can be disabled, reminders turned off, dates hidden or custom dates added/removed.

## Data model

- `anniversary_settings` (couple PK): `enabled`, `reminders_enabled`, `celebration_types` JSON, `theme_key`, updated_at.
- `anniversary_dates`: `couple_id`, created_by, `kind` (`wedding|nikah|custom`), `title`, `date`, `month`, `day`, `year`, `calendar` (`gregorian|hijri`), `yearly`, `enabled`, unique `(couple_id, kind, title)`.
  - Lazy default: if no dates exist and `couples.wedding_date` is set, a `wedding` anniversary row is created.
- `anniversary_presentations`: `couple_id`, created_by, `title`, `subtitle`, `anniversary_id`, `event_date`, `theme_key`, `cover_media_id`, `items` JSON (array of presentation items), `status` (`draft|ready|presented`), timestamps.
- Presentation item shape: `{kind: 'memory'|'milestone'|'message'|'voice'|'photo', refId, title, body, mediaId, memoryId, caption, date}`.

## API

- `GET /memories/anniversary` → `AnniversaryOverviewDto`: settings, dates with `nextOn`, `daysUntil`, `years`, upcoming enabled date, latest presentation, and up to 80 eligible memories (`visibility='shared'` active only).
- `PATCH /memories/anniversary/settings` — enable/disable experiences, reminders, celebration types, theme key; publishes `anniversary.updated` ids.
- `POST/PATCH/DELETE /memories/anniversary/dates` — add/edit/toggle/remove dates. Duplicate title for same kind returns 409.
- `PUT /memories/anniversary/presentation` — validates every memory item is accessible and `visibility='shared'` (rejects private with 400); media must belong to couple and be couple-visible (owner private media rejected); messages allowed; stores items and returns latest presentation. Upserts the latest presentation for the couple.
- Anniversary reminders: opt-in `anniversary` notification category (must be explicitly enabled in notification preferences) + `memory_preferences.anniversariesEnabled` and `anniversary_settings.reminders_enabled`; `runMemoryMaintenance` sends neutral reminder within 7 days of next enabled date, deduped for 20 hours, route `/memories/anniversary`.

## Mobile experience

- **AnniversaryScreen**: editorial hero, next-date countdown card with original rings motif, enable/reminder toggles, dates list with next countdown/enable toggle/delete custom, saved presentation card (Open/Edit), add date sheet (wedding/Nikah/custom), presentation editor sheet:
  - opening title/subtitle
  - selected items list with remove
  - select shared memories by chips (title, description, cover photo captured)
  - add personal message (title + body)
  - save & open presentation.
- **AnniversaryPresentationScreen**: dark editorial cinematic scroll:
  - opening screen: original motif, label, personalized title/subtitle, both names, event date, Begin button.
  - item screens: selected photos/motifs, date eyebrow, title, body, embedded voice player if memory has audio.
  - Previous/Next/Finish buttons, progress counter, reduced-motion no-animation fallback, closing keepsake "To many more chapters." with names and Close.
  - Every item was explicitly selected by the user; no private journals, worship records, sensitive messages or hidden memories are added automatically.

## Anniversary cards / keepsakes

20 original anniversary card metadata templates exist in `memories_asset_library`; mobile Keepsakes screen supports creating an anniversary card as PDF immediately or PNG/JPEG captured on device, and can download/share completed artifacts.

## Limitations

- Hijri anniversary date calculation is not implemented; date rows accept `calendar='hijri'` metadata but next-date computation uses Gregorian month/day. UI only adds Gregorian dates.
- No automatic gift planning/workflow; messages and selected memories serve as the presentation keepsake.
- Presentation is a single recorded presentation edited in place; no multiple presentation versions or presenter audio background track.
- No push verification for anniversary reminders; in-app notifications verified in tests.
