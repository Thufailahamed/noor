# Calendar Integrations

## Available and tested locally
- **ICS export** (`GET /life/ics/export`): exports authorized events, handles all-day dates and basic RRULEs, never includes spouse-private events unless explicitly shared, masks busy events as “Busy”. Mobile shares the ICS text via the system share sheet.
- **ICS import** (`POST /life/ics/import`): parses folded lines, UTC/TZID dates, basic RRULEs, duration/all-day; imported events default private, source is marked `ics_import`, external UIDs deduplicate, maximum 300 events per import and 2 MB payload.
- **Connection records** (`/life/calendar-connections`): `ics` can be recorded/revoked; records store no tokens.

## Prepared but NOT working
- Apple Calendar (EventKit) requires native permission flow and device verification.
- Google Calendar requires OAuth credentials, scopes and review.
- Microsoft Outlook requires Microsoft OAuth credentials and scope review.
- Device calendar access requires approved native permissions.
`POST /life/calendar-connections` for these providers returns `501 provider_not_configured` with an honest message. They are never claimed to sync. The API records revocation timestamps if a real adapter is added later.

## Privacy rules for future adapters
Request read-only scopes by default, require explicit calendar selection (never import all calendars), store tokens in a secrets-appropriate place (not in D1 plaintext), preserve external event IDs, show sync status, allow permission revocation, convert time zones, and never request unnecessary permissions.
