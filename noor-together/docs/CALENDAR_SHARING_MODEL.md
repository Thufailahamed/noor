# Calendar Sharing Model

## Sharing levels
| Level | Spouse sees |
| --- | --- |
| `none` (default) | Nothing from the calendar. |
| `availability` | Busy/free timing only: title, description, location, category, participants and attachments are stripped server-side. |
| `details` | Full details of events on that calendar. |
| `categories` | Full details only for selected event categories. |

Each calendar starts `private`/`none`; personal, work, medical-style (`appointment`) and sensitive events are never auto-shared. Explicitly shared events are visible on their own terms. Availability blocks carry `visibility='busy'` and `masked=true`.

## Revocation
- `PUT /life/calendars/:id/share` with `none` revokes the grant, marks `calendar_shares.revoked_at`, and resets non-private events on the calendar back to private.
- `POST /life/calendars/:id/revoke-sharing` revokes the grant and removes all non-owner event participants immediately.
- Because authorization is checked on every read, revocation takes effect on the next request and any realtime hint triggers an authorized refetch that no longer returns the events.
- Unlinking a couple stops membership access immediately; reminders and external connections are cancelled.

## Not implemented (by design)
No location tracking, no continuous spouse activity monitoring, no read receipts for calendar views, and no automatic import of private calendars.
