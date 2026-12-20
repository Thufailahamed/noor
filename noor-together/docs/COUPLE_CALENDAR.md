# Couple Calendar

## Features
- Private, shared, household, work and family calendars with personal colour and default sharing.
- Six mobile views: day, week, month, year, agenda and timeline.
- Event fields: title, description, start/end UTC timestamp, all-day, IANA time zone, location, category, custom category, colour, visibility, recurrence, reminders, attachments (private media), participant invitations and related task/trip IDs.
- Recurrence: daily, weekly (weekday set), monthly and yearly with interval, count/until. Expansion is bounded to a 5-year range and max 750 instances to protect Worker CPU.
- Time zones: local wall-clock times are converted with `zonedTimeToUtc`; recurring events preserve local wall time across DST transitions (tested for America/New_York spring-forward).
- Invitations: `invitePartner` creates a participant row and an inbox item; spouse accepts, declines or tentatively accepts. Private events cannot be invited.
- Default privacy: shared/date/anniversary/family/household/travel categories default shared; personal, work, appointment and religious categories default private. Users can explicitly override.
- ICS export exports only authorized events; busy-masked occurrences are exported as “Busy” with no title/location. ICS import defaults to private, tags `source='ics_import'`, preserves `external_uid` for duplicate prevention, and caps imports at 300 events / 2 MB.
- Realtime events carry only `eventId`/status flags and are suppressed for private events.

## Known limits
- External OAuth calendar sync is not implemented/verified; see `CALENDAR_INTEGRATIONS.md`.
- Attachment upload UI is not built in mobile; API links existing private `media_assets` owned by the creator.
- Recurrence exceptions/editing a single occurrence (EXDATE/RDATE) are not implemented; edits apply to the series.
