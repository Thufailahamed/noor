# Security

## In place

- Passwords: scrypt, N=2^15, r=8, p=3, per user salt, constant time comparison.
- Sessions: random 256 bit tokens, only SHA-256 hashes stored, revocable, rotating refresh with reuse detection.
- Login does the same hashing work for unknown emails and wrong passwords.
- Authorisation: every private query filters by the session's user ID. Cross user access tests exist.
- Input: Zod validation, bound parameters (Drizzle), body size limit.
- CORS allow list, secure headers, rate limits.
- Logs contain method, path, status and timing. No bodies, tokens, emails or query strings.
- Secrets: Wrangler secrets and `.dev.vars` (ignored by git). The mobile app holds no provider keys.
- Entitlements are decided only on the server. Quota is consumed atomically.
- Account export and deletion.
- The app keeps session tokens in the Keychain or Keystore (`expo-secure-store`), not in its database.
- AI Study: the key is a Worker secret. Anthropic receives the commentary, work name, ayah number and answer
  language, with no user identifier. Users type nothing into the prompt. The app says what is sent beside the
  button. Logs record the error name and status only.
- Circles: every route checks membership and answers `404` to others, so a circle cannot be found without its
  invite code (8 characters from 31, about 8.5 × 10^11 codes; joins are rate limited per account; the owner can
  reset the code). Other members see an opaque member ID and the name chosen for that circle, never the account
  ID or email. Owner-only actions are checked on the server. Ramadan check-ins share only that a day was checked
  in. Circle deletion is audited.

## Known gaps (close before any public release)

- Registration reveals whether an email is registered (`409`). Fix with email verification.
- No email verification or password reset.
- No Turnstile; rate limiting is per Cloudflare location and approximate.
- No consent management, privacy policy or data retention schedule.
- No admin authentication (the admin app exposes no data).
- No purchase verification or webhook signature checks.
- Expired sessions are never purged; add a scheduled cleanup.
- No error monitoring (Sentry) or analytics.
- No independent security review.
- AI cost abuse: accounts are free and unverified, and each has its own allowance. Set a spend limit in the
  Anthropic console before enabling AI Study.
- AI: no privacy policy names Anthropic yet, and its data retention terms have not been reviewed.

## Rules for later phases

- Voice: explain, obtain consent, state retention, allow deletion, never train on it without separate consent.
- AI: treat retrieved and user text as data; validate every citation against the source registry.
- Analytics: never send reading history or religious questions to third parties.
- Children: collect the minimum, parental consent, no public messaging.

## Reporting

Quran Foundation requires security incidents to be reported to developers@quran.com within 24 hours.
