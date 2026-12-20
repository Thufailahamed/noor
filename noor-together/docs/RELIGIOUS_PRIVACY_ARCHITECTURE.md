# Religious privacy architecture (Phase 6.1)

This extends `DEEN_PRIVACY_ARCHITECTURE.md` from Phase 6. Core principle: private by default; explicit opt-in sharing; no spouse monitoring; no faith scores.

## Data classification

| Domain | Table(s) | Default visibility | Sharing mechanism |
|---|---|---|---|
| Prayer records | `prayer_records` | Private | None exposed (shared reminders are separate and never read records) |
| Fasting records | `fasting_records` | Private | Per-entry `visibility='shared'`; scope revocation makes them private |
| Quran reading position/history/bookmarks | `quran_reading_positions`, `quran_reading_log`, `quran_bookmarks`, `deen_audio_progress` | Private | None; only shared session positions explicitly shared |
| Personal duas / journal | `deen_duas` | Private | Explicit `visibility='shared'`; scope revocation |
| Ramadan Journey / last-ten / general journal | `deen_journal_entries` | Private | None (no sharing path; explicitly private) |
| Dua Letter drafts / scheduled | `deen_dua_letters` | Private to sender | Becomes visible to recipient only after delivery/send; scheduled letters cancellable; never auto-shared |
| Dua Letters received | `deen_dua_letters` | Sender + active recipient only | Active couple membership required; unlinked couple recipient access blocked |
| Dua Garden markers | `deen_dua_garden_markers` | Private | Explicit per-marker `visibility='shared'`; revoke hides immediately |
| Spiritual Journey entries | `deen_spiritual_journey_entries` | Private | Explicit per-entry `visibility='shared'`; export contains only what caller may see |
| Quran reflections | `quran_reflections` / comments | Private | Explicit shared; revoke hides comments |
| Shared Quran reading sessions | `quran_reading_sessions`, `quran_reading_session_positions` | Invitation + own position private; partner position only if `share_position=1` | Explicit toggle; off hides immediately; no personal history created |
| Discovery progress | `deen_discovery_progress` | Private | None |
| Dhikr sessions | `dhikr_sessions` | Private | None; no realtime/publish |
| Charity/savings contributions | `charity_contributions`, `deen_savings_contributions` | Private | Explicit shared rows only feed shared totals |
| Zakat drafts | `zakat_plans` | Private | `shared` flag only if explicitly set; not exposed by default |
| Location & Deen preferences | `user_deen_preferences` | Private | Never returned to spouse; APIs use caller only |
| Prayer/fasting/journal/letter content in notifications | `notifications` | Neutral generic previews | `neutralOnly` categories + `show_previews` control; no text in payloads |
| Realtime events | Durable Object messages | ids/flags only | `safeEventData` strips denylisted keys (`body`, `note`, `title`, `reflection`, `arabic`, `text`, `amount`, `latitude`...) |
| Admin studio | `/admin/deen/*` | No private tables joined | Tests ensure private content never appears |

## New API privacy rules enforced server-side

- `GET /deen/journal`, `/deen/dua-letters`, `/deen/dua-garden`, `/deen/spiritual-journey`, `/deen/quran/audio-progress`: derive `user_id` from authenticated session only.
- Spouse shared queries always include `couple_id = membership.coupleId AND partner_id = membership.partnerId` and require active couple status (membership helper). After unlink, partner data is no longer returned.
- Unauthorized access returns 404 (not 403) for private resources, preventing existence leaks.
- Dua Letter delivery job cancels scheduled letters if the couple is not active; no delivery after unlink.
- Shared reading positions never copy into private reading history and never expose partner position unless `share_position=1`.
- Reflection card sharing reveals the published card's verified text only; no personal journal data.
- Notifications:
  - Dua Letter delivery uses category `dua` → neutral lock-screen preview “A gentle reminder” (category in `neutralOnly`).
  - Reading/listening invitations use `quran_session`/`quran` neutral previews.
  - No notification is emitted for prayer/fasting records, Dhikr, journals, private duas or garden markers (except the sender's own explicit letter delivery).
- Realtime events emitted in Phase 6.1: `deen.letter.sent` (`letterId`), `deen.letter.opened` (`letterId`), plus existing session events. Journey journal/garden/spiritual entries/discovery progress emit no realtime events. Shared home updates send theme/item ids only.

## Monitoring and anti-coercion rules

- No endpoint reports missed prayers, fasting status, whether a spouse read/listened, or reasons for non-participation.
- No faith/streak/ranking endpoints exist.
- Shared activities/sessions never require completion and never record decline/missed as failure (declines are session-local).
- Home objects/routes contain no private data.
- Privacy notices appear on every sensitive screen and API response.

## Offline and local cache rules

- `queryClient` is memory-only by default; no shared content persisted to unencrypted storage.
- SecureStore holds only auth tokens; future draft sync must scope keys by user + couple (existing connect helper pattern).
- Offline manifest excludes private records; shared caches must never contain journals/letters/garden entries.

## Verification and gaps

Automated tests (pair + third unrelated account + solo user + admin roles) cover private defaults, cross-couple 404s, visibility revocation, scheduled cancellation/delivery, media ownership, admin privacy, and no private-worship realtime. Gaps: no independent penetration test, no E2EE claim, native local storage inspection not performed; in-memory only offline means no persistent private cache yet. See `RELIGIOUS_PRIVACY_ARCHITECTURE.md` tests list in `DEEN_TESTING_GUIDE.md`.
