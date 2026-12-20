# Eid Together

An expanded seasonal celebration experience: countdown, shared preparation, original greeting cards with opening state, private shared photos and seasonal home decorations.

## APIs and behavior

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/deen/eid` | Calculated `eids`/`next` (explicitly estimated, never confirmed), shared `plan`, greetings with `openedAt`, shared `memories`, 8 `cardKeys`, `prepSuggestions` (checklist, visits, gifts, meals, charity), notice. |
| PUT | `/api/v1/deen/eid/plan` | Shared couple plan JSON incl. `intentions`, `checklist[]` etc. |
| POST | `/api/v1/deen/eid/greetings` | Send greeting to active spouse with `kind`, `message`, `cardKey` (validated key set, 8 designs); neutral `eid` notification + realtime `deen.eid.greeting` ids only. |
| POST | `/api/v1/deen/eid/greetings/:id/open` | Recipient only (active couple); sets `opened_at`, returns `openedAt`. Sender/outsider 404. |
| GET/POST/DELETE | `/api/v1/deen/eid/memories[/:id]` | Shared couple photo memories. `mediaId` must exist in the couple's media and be an image; audio is rejected; other couples cannot access. Deleting is couple-scoped. |

Eid dates come from the selected Hijri converter and ±3-day local offset. The UI and API notice state the date is estimated and local sighting may differ.

## Mobile (`/deen/eid`)

- Eid courtyard hero + estimated countdown/date card for both Eids.
- Shared prep checklist (seeded from suggestions, toggle + save with notes) and idea hints for visits/gifts/meals/charity.
- 8 original `EidCardArt` designs rendered from code (lantern, crescent, garden, stars, bunting, rose, ivory, emerald) in horizontal picker with live greeting preview.
- Incoming greeting cards reveal message only after opening (recipient calls open endpoint); sender sees sent state.
- Shared photo memories: add via `pickPhoto()` (private couple media), caption, grid rendering with `PrivateImage`, owner delete.
- Links to Eid home decorations (`/deen/ramadan-home`), Eid meal planning (`/deen/kitchen`) and Together sessions (`/deen/ramadan-sessions`).

## Optional Eid morning visual transformation

The `eid-garden` theme and items (flowers, gift boxes, bunting, teapot, cushions, gazebo) can be applied in `/deen/ramadan-home`; they are decorative only and carry no religious merit.

## Limits

- Calculations are estimates; no local authority verification.
- Greeting cards are original vector designs, not animated video/lottie; opening uses lightweight transitions.
- Device photo upload/gallery and two-device realtime were not run here.
