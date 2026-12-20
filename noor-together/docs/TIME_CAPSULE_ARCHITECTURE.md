# Time Capsule Architecture

Time capsules extend the existing future-letter architecture into multimedia sealed keepsakes. Existing `future_letters` remain untouched; capsules use dedicated tables and link optional `future_letter_id` items.

## Data model

- `time_capsules`: `couple_id`, `created_by`, `title`, `description` (visible while sealed), `capsule_style_key`, `open_on` (`YYYY-MM-DD`), `open_at` (epoch ms resolved at 09:00 local in `timezone`), `timezone`, `status` (`draft|sealed|opened|cancelled`), `sealed_at`, `opened_at`, `opened_by`, `cancelled_at`, timestamps.
- `time_capsule_items`: `capsule_id`, `couple_id`, `kind` (`letter|photo|video|voice|aspiration|goal|reflection|scrapbook_page|memory`), `title`, `body`, `media_id`, `memory_id`, `scrapbook_page_id`, `future_letter_id`, `position`.
- `time_capsule_delivery_jobs`: one per capsule (unique `capsule_id`), `due_at`, `status` (`queued|processing|delivered|failed|cancelled`), attempts/error/processed_at.

Styles: 20 original capsule metadata styles (10 selected in mobile UI: vintage wooden box, golden envelope, botanical keepsake box, midnight celestial, wedding memory chest, anniversary gift box, minimal ivory, Ramadan lantern box, Eid gift chest, travel suitcase); `CapsuleArt` renders original procedural envelope/chest/capsule illustrations.

## Access rules (server-enforced)

1. Draft capsules are visible/editable only to `created_by`; spouse gets 404 by ID and they are excluded from list.
2. On `POST /memories/capsules/:id/seal` (creator only, requires ≥1 item, opening date today/future):
   - status becomes `sealed`, `sealed_at` set;
   - delivery job created with `due_at = max(open_at, now)`;
   - `capsule.scheduled` realtime event with capsuleId/openAt only;
   - queue job `capsule_ready` enqueued.
   - If sealed for today after 09:00 local, `open_at` becomes now and due notification can trigger immediately.
3. Sealed capsule reads (`GET /capsules`, `GET /capsules/:id`) return metadata (title, description, style, open date, status, itemCount, timestamps) but **no items or media**. `GET /capsules/:id/items` returns `403 capsule_sealed` until due.
4. `timeCapsuleDto` only includes `items` when `status='opened'`, OR `status='sealed' && open_at <= now`, OR draft creator. Items are not included in list responses while sealed before due; realtime events carry IDs only; notifications never include contents.
5. `POST /memories/capsules/:id/open` (any active spouse) enforces `open_at <= now` server-side (`403 capsule_sealed` early), marks `opened`, sets `opened_at/opened_by`, recomputes media access for capsule media (so both spouses can now load media), marks delivery job delivered, records connection event `memory_capsule_opened`, publishes `capsule.opened`.
6. Editing is only possible while `draft`. Sealed capsules cannot be patched/items changed (`409 capsule_sealed`).
7. Creator can cancel draft (delete) or sealed capsule (`POST .../cancel`), which marks cancelled and cancels job. Open capsules cannot be cancelled.
8. Unlinking cancels draft/sealed capsules immediately and cancels delivery jobs; access ends via membership. Account deletion sets created_by/opened_by null per FK (`SET NULL`) where configured; surviving spouse remains in couple and can still access opened/owned data as permitted.
9. No paid mechanics accelerate opening; opening date is immutable after sealing.

## Scheduled delivery

- `deliverDueCapsules(env, now)` queries `sealed` capsules with `open_at <= now AND opened_at IS NULL`:
  - If couple inactive → cancel capsule and job.
  - Otherwise, if job not delivered, send neutral `time_capsule` notification to each active member whose `memory_preferences.capsule_reminders_enabled` is true and notification preference isn't disabled; route `/memories/capsule?id=...`; mark job `delivered`.
  - Capsule **remains sealed** until a spouse presses Open; contents are gated by `open_at` anyway.
- `processMemoryJob` handles queue `capsule_ready` by invoking `deliverDueCapsule`; hourly cron `runMemoryScheduledJobs` and daily housekeeping also invoke maintenance as backstop.
- Delivery is idempotent via delivery job status check and conditional updates.

## Mobile experience

- Capsules list with `CapsuleArt` cards, status/open date/item count; create sheet with title/description/date/style preview.
- Draft detail: add keepsake sheet supporting letters/aspirations/goals/reflections, photo/video upload or library selection, voice recording or saved voice choice, memory link; list with media previews/removal; edit/delete/seal confirmation.
- Sealed (not due): cover art, title, description, item count, countdown, clear lock notice, creator cancel button.
- Sealed due: "The day has arrived" card with Open button; opening calls API, then fade-in items (respecting reduced-motion), embedded image/video/voice players, linked memory buttons, closing keepsake and privacy notice.
- Provider/legal notice: capsule is a keepsake, not a legal will or time-locked encryption service; operators with infrastructure access could technically read stored data; E2EE not implemented.

## Limitations

- No actual encryption at rest beyond R2/D1 provider defaults; access control is server-side, not client-held-key cryptography.
- Capsule reveal animation is a simple fade/disclosure, not a bespoke multi-scene illustrated animation per style.
- Capsule style art has 3 structural drawing variants (envelope/chest/capsule) with palette variations for 10 keys; remaining 10 metadata styles not shown in mobile picker.
- Scrapbook page/future letter item kinds are accepted by API/schema but not yet selectable in the mobile add-item UI.
