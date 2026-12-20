# Long-Distance Mode

## Purpose

An optional, privacy-respecting mode for spouses who are apart. It shows both local times, an optional reunion countdown, consensually shared availability windows, quick gestures and shortcuts to long-distance content. **No GPS, device location, continuous presence tracking or hidden surveillance.** Time zone comes from the user's existing profile settings.

## Data model

- `couple_long_distance`: `couple_id` (PK), `enabled` (0/1), `reunion_date` (`YYYY-MM-DD` nullable), `updated_by`, `updated_at`.
- `long_distance_availability`: `user_id` (PK), `couple_id`, `share_availability` (0/1), `slots` JSON string array (each ≤80 chars, up to 20), `updated_at`.

## API

`GET /long-distance` (couple auth) returns:

```json
{
  "enabled": true,
  "reunionDate": "2027-02-14",
  "myTimeZone": "Asia/Kolkata",
  "partnerTimeZone": "Europe/London",
  "myLocalTime": "21:40",
  "partnerLocalTime": "16:10",
  "myAvailability": { "share": true, "slots": ["Weekends 8–9pm"] },
  "partnerAvailability": { "share": true, "slots": ["Saturday morning"] } | null,
  "reunionDays": 59,
  "updatedAt": 1730000000000
}
```

`PATCH /long-distance` (paired auth) accepts `enabled`, `reunionDate` (`YYYY-MM-DD | null`), `shareAvailability` (boolean), `slots` (array of short strings). Upserts couple row and caller's availability row.

- `partnerAvailability` is `null` unless the partner has explicitly enabled `shareAvailability`.
- Local times are computed on the server with `Intl.DateTimeFormat` per profile time zone (`localTime`); fallback UTC on invalid zones.
- Reunion countdown uses `daysBetween(today in couple/my zone, reunionDate)`, floor 0.
- Enabling emits content-free analytics `long_distance_mode_enabled`.
- Changes publish realtime `long_distance.updated` (enabled flag only) and clients refetch authorized state.

## Mobile experience

`LongDistanceScreen` (`/connect/long-distance`, in `activity-screens.tsx`):

- celestial hero art (`CategoryCover category="distance"`), title/tagline
- if disabled: privacy explanation + Enable button
- if enabled: dual local time card with swap icon; reunion countdown card + `DateField` to set/clear reunion date; availability section with `Toggle` "Share my availability with {name}", chip list of slots (tap to remove), text field to add a slot; partner's shared slots or "not shared" message
- shortcuts: quick good morning / good night interactions, postcard studio, `long-distance-love` conversation pack, date ideas, scheduled/future letters
- privacy note and disable button (does not delete saved settings; simply hides mode)
- loading/error states.

## Integration points

- Connect tab shows long-distance card and countdown when enabled (via `overview.longDistance`).
- Conversation pack `long-distance-love` and long-distance date ideas (`longDistance` flag).
- Postcards and time capsules are surfaced as recommended apart-together activities.
- No separate entitlement; available to paired couples.

## Tests

`phase41.test.ts` covers enabling, local times, reunion countdown/date update, availability sharing visibility (hidden until partner shares), and that a third couple cannot see state. No location permission or API is requested anywhere.
