# Our Life Privacy Architecture

## Principles
Private by default; explicit sharing; resource-level authorization; no spouse surveillance; no automatic disclosure; transparent export/revocation.

## Enforcement
- Couple membership derived only from session (`requireCouple`); client-supplied couple IDs are never trusted. Direct object access re-checks couple_id + visibility/owner/participant.
- SQL queries select only `(visibility='shared' OR owner_id=?)` for personal resources. Tests verify a spouse cannot see private events, tasks, transactions, goals, budgets, planning lists, personal packing lists, private documents, private obligations, private decision votes before reveal, or another couple's data.
- Calendar masking strips title, description, location, category, participants and attachments in server output for availability-only sharing; private event updates are not published over realtime.
- Financial privacy applies to API responses, budgets, dashboards, reports, CSV exports, realtime (ID-only), inbox notifications (neutral copy) and admin (none).
- Documents: owner-only edit/share; revocation immediate; file downloads re-authorized and logged; high-risk identity uploads disabled.
- WebSocket events carry IDs/neutral status flags only; authorized REST reads after a refetch apply visibility. No continuous activity/location monitoring.
- Lock-screen notification previews remain neutral by default; new Our Life categories are in `neutralOnly`.
- Analytics: new events are aggregate-only (`life_calendar_event_created`, `life_calendar_share_*`, `life_calendar_ics_imported`, `life_finance_transaction_created`, `life_savings_goal_created`) with no amounts, descriptions, titles, addresses or document content.
- Admin: `/admin/life/*` exposes catalogs and aggregate catalog counts only; `/admin/life/overview` allows `overview.read` or `content.read`; mutations require `catalog.manage`; all writes audited. Access tests cover non-admin, analyst (read-only overview), content_editor (manage).
- Export (`/life/export`) includes only caller-owned or explicitly shared eligible records; never spouse private rows. Unlink cancels reminders/external connections immediately, blocks API access, archives decisions, and relies on existing retention purge/cascade for couple-scoped rows.

## Known limitations
No application-level/E2EE encryption for documents or financial fields at rest (Cloudflare storage controls only); decision private votes hidden by API but stored readable in D1; no reauthentication/biometric gate; no external penetration test; no formal data-retention export purge workflow beyond existing retention; shared record deletion by non-owner blocked in finance/obligations/documents but calendar event deletion owner-only etc. These are documented as Phase 8.1 items.
