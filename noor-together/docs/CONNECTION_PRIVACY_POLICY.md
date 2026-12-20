# Connection Privacy Policy (Product & Engineering)

This document describes how NOOR Together handles relationship information in Phase 4. It is a product engineering policy, not a substitute for the public legal privacy notice that must be prepared before public release.

## Principles

- Relationship information is highly sensitive. Collect the minimum needed, default private, require explicit sharing, never monetize or analyze private content.
- No hidden spouse monitoring, location surveillance, secret message analysis, mandatory read receipts, compatibility scoring, automated accusations, AI suspicion detection or forced sharing.
- No private relationship content is sent to external AI providers. Phase 4 performs no external AI inference at all.
- Administrators cannot read answers, letters, moods, reflections, messages, photos or journals. Admin routes expose only aggregate counts, catalog data, reports (reason/note written by reporter) and audit logs.

## Data ownership and visibility

| Data | Owner | Default visibility | Shared when |
|---|---|---|---|
| Question drafts | user | private | never (until submitted) |
| Submitted answers | user | hidden | both spouses submit non-withdrawn answers → mutual reveal |
| Skipped/replaced day | couple | removes answers/drafts/reactions | new question assigned |
| Private mood / reflection | user | private | visibility explicitly set to shared (and `share_mood` on) |
| Mood journal | user | own only | never automatic |
| Love letter drafts | user | private | sent by author |
| Sent letters | author writes, spouse receives | couple | sent; envelope opened state shared |
| Future letters | author | author only | delivered at scheduled time if couple still active |
| Emotional interactions / hugs | sender/recipient | couple | sent |
| Appreciation | author | couple | sent |
| Relationship preferences | user | private | `shared=1` chosen by owner; can be revoked |
| Ritual completions | user/couple | couple (ritual responses shared by design) | completion recorded |
| Private messages | sender/recipient | couple | sent |
| Read receipts | recipient control | shared only if recipient enables; otherwise hidden from sender | per-user preference |
| Connection timeline | couple | shared events only (metadata/titles, no private bodies) | event recorded |
| Saved memories | couple | couple | explicitly saved from already shared/revealed content |
| Media | user (avatar) or couple | authorized members only via `/media/:id` | active couple membership |

## Privacy controls

- `PATCH /connection/settings`: per-category notification toggles, quiet hours, `notifyPrivacy` (neutral lock-screen; default true), `readReceipts` (default true), `shareMood` (default true), `contentSensitivity` (`general | reflective | sensitive | religious`; default reflective), `coupleTimeZone`.
- Mood entries can be made private or deleted by their owner; partner reactions and shared timeline hints are removed immediately.
- Shared relationship preferences can be made private/deleted; shared timeline hint removed.
- Love letters can be deleted by their author; scheduled future letters can be cancelled before delivery.
- Connection privacy screen shows transparent policy facts including `endToEndEncryption: false`, `aiProcessingOfPrivateContent: false`, `adminAccessToPrivateContent: false`, unlink behavior, and a safety note pointing to qualified local support services (the app is not an emergency service).

## Account controls

- **Export (`GET /privacy/export`)**: exports the caller's account, profile, preferences, consents, authored answers/drafts/extra answers, saved/favorite questions, own moods/reflections/connection reflections, authored letters + received letters shared with them, authored future letters, authored appreciations, sent interactions, own journey and ritual completions, own relationship preferences/responses, own sent messages and own media metadata. Never includes the spouse's private authored content.
- **Unlink (`DELETE /couples/current`)**: immediate revocation of membership-based access and realtime sockets (`couple.dissolved`, socket code 4003); realtime tickets removed; pending invitations revoked; undelivered future letters cancelled; active/paused journeys abandoned; shared data purged after 30-day retention window including R2 media. Surviving spouse keeps their own account.
- **Account deletion (`DELETE /auth/account`)**: dissolves active couple (same cancellation/retention rules), deletes owned R2 media, deletes user row (cascade removes personal rows), records deletion request and audit log. Spouse's account is untouched.
- **Session revocation**: logout, logout-all and password reset revoke session families; suspension revokes all sessions.

## Safety

- No mood is treated as a diagnosis; mood selection does not trigger alarming notifications.
- The app does not automatically encourage confrontation or reconciliation in unsafe circumstances. The privacy screen includes a non-intrusive safety note for users experiencing coercion, abuse or unsafe situations.
- No streaks, guilt reminders or spouse comparisons in Phase 4.

## Known gaps before public release

- Legal privacy policy/terms require counsel review for target jurisdictions.
- End-to-end encryption is not implemented; messaging and letters are encrypted in transit and protected by server-side authorization only.
- Data export is JSON via API; there is no self-serve email delivery yet.
- Couple unlink purges after 30 days; a user-facing data-deletion confirmation flow is still recommended.
