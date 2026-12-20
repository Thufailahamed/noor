# Annual Recap

A personalized, user-curated annual memory recap built only from explicitly eligible items. It is a keepsake, not a relationship score.

## Eligibility

`GET /memories/recap/candidates?year=YYYY` returns candidates from:

- shared, active, non-deleted memories whose `happened_on` falls in the year;
- visible relationship milestones in the year;
- active travel collections in the year;
- published scrapbooks updated in the year (shared access not required beyond couple; scrapbooks are couple resources and non-private? Query selects `status='published' AND deleted_at IS NULL` without visibility filter — note: private published scrapbook title could be candidate for partner; report as limitation/consider filtering owner in future);
- active shared albums updated in the year.

Excluded automatically: private memories, drafts, private journals/reflections, worship records (separate deen tables never queried), private messages, financial/savings data, relationship quality scores. No automatic resurfacing of deleted/excluded/private content.

## Data model

`annual_recaps`: unique `(couple_id, year)`, `created_by`, `year`, `title`, `note`, `message`, `hopes`, `status` (`draft|published`), `items` JSON (type, refId, title, subtitle, date, mediaId, caption), `created_at`, `updated_at`, `published_at`.

## API

- `GET /memories/recap/candidates?year=`
- `GET /memories/recap?year=` → `{recap|null}`
- `GET /memories/recaps` → all saved recaps
- `PUT /memories/recap` — saves/updates the year recap. Every submitted item is re-checked against eligible candidates map; ineligible/private/unrelated refs are silently dropped (never stored). Limits 60 items. Records `memory_annual_recap_saved`.
- `POST /memories/recap/:id/publish` `{status:'draft'|'published'}` sets `published_at`; partner can read saved/published recap via couple authorization.
- `DELETE /memories/recap/:id`.

## Mobile experience

- Hero explaining eligible-only policy and no scores/private content.
- Year candidates checklist with checkbox icons, selectable individually; saved recap preloads selections.
- Title, note, message to each other, hopes for next year fields.
- Save draft / Save & publish buttons; saved recaps list with title/status/item count/message/hopes/delete.
- Existing monthly connection recap (`/connection/recap`) remains separate and unchanged.

## Limitations

- No image collage/video presentation rendering for recap; output is structured text/items and usable as source for keepsakes/exports.
- Only current calendar year is offered in mobile UI (API supports any year 1900–2200).
- Scrapbook candidate visibility nuance noted above (private published scrapbook title could appear in candidates; should tighten to shared/owned in future).
- No automated test for actual relationship success etc. (by design never measured).
