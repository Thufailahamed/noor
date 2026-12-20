# Creative analytics

## Event allowlist

`packages/creative/src/analytics.ts` defines an allowlist of content-free product events (e.g., creative project created, template selected, timeline saved, export started/succeeded/failed, gift updated, film project created). Payloads contain only enumerated identifiers/statuses/booleans/counts — no titles, captions, messages, document content, memories, media URLs or recipient names.

## Server tracking

API helpers call `track()` with events: `creative_project_created`, `creative_template_selected`, `creative_scrapbook_completed`, `creative_export_started`, `creative_export_succeeded`, `creative_export_failed`, `creative_film_project_created`, `creative_film_timeline_saved`. Events are stored in the existing analytics tables with `userId`/`coupleId` and content-free properties.

## No relationship scoring

There are no relationship scores, merit scores, streaks, read receipts or content-derived inferences in creative analytics or UI. Cards/gifts/cinema explicitly avoid pressure mechanics.

## Limits

- No admin analytics dashboard charts beyond overview counts; no payload inspection UI.
- No client-side event batching beyond existing app tracking patterns; no vendor analytics/external AI service integration.
- Tests cover the allowlist/sanitizer at the engine level and API integration flows at a high level; production analytics pipeline/retention is outside this local phase.
