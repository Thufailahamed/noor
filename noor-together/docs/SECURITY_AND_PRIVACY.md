# Security and privacy

## Authentication

- Passwords: scrypt (N=2^15, r=8, p=3), 10 to 128 characters. Needs the Workers Paid CPU limit.
- Sessions: random opaque tokens, only SHA-256 hashes stored. Access 15 minutes, refresh 30 days with rotation; reuse revokes the family.
- Email codes: 6 digits, 15 minutes, limited attempts.
- Google and Apple: server-verified. Disabled until credentials are configured.
- Account recovery: password reset by email code.

## Authorization and isolation

- Couple membership is read from the database for each request; clients cannot choose a couple.
- One active couple per user and two members per couple, enforced by the database.
- Invitations: 10-character code, hashed, single use, 48 hours, rate limited, identical failure for every bad code. The inviter must accept the request.
- Spouse answers stay hidden until both have answered. Mood sharing follows each person's setting.

## Data

- Media: private R2, authorized download only, no public or signed URLs, type and size limits, quota.
- Logs: request id, method, path, status, duration. No bodies, query strings, message text or credentials.
- Analytics: fixed event names with no content. Events sent by the app respect the analytics consent.
- Lock screen: generic text only.
- AI: no live provider requests exist. Private content is never sent automatically.
- Encryption: TLS in transit and Cloudflare encryption at rest. **The app is not end-to-end encrypted.**

## Unlinking, export, deletion

- Unlinking ends shared access at once and closes live sockets. The space and its media are purged after 30 days by the daily job.
- Export returns what the requesting person wrote, never the spouse's content.
- Deleting an account requires the password (or a sign-in within 10 minutes for Apple/Google accounts), removes that person's data and dissolves the space. The spouse's account is unaffected.

## Administration

- Role-based permissions checked per route: owner, support, content_editor, content_reviewer, analyst.
- Admin views show counts and masked emails, never private content. Listings and changes are audited.
- **Exceptional access** to private content has no tooling. It would require a documented legal basis, two-person approval, a written record and notice to the users where lawful.

## Known gaps

- Admin tokens are kept in `sessionStorage`, readable by any script on that origin. Move to httpOnly cookies and add SSO or two-factor before production.
- No email change, two-factor or device list.
- No certificate pinning, jailbreak detection or external security review.
- Invitation links use a custom URL scheme, which another app could register. The inviter's approval step limits the damage; universal links are still needed.
- The mobile analytics toggle shows "on" by default and does not read the saved value back.
- A privacy policy and terms have not been written.
