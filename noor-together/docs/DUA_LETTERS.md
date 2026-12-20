# Dua Letters

A signature experience for writing personal supplications/letters on original stationery, optionally including a sourced dua and a private voice note, with immediate or scheduled delivery and a shared keepsake.

## Content types

- **Personal letter** — user's own words. Never labelled Quran or Hadith.
- **Sourced dua letter** — selects a published `islamic_content` row of type `dua`/`dhikr` (with citation) from the seeded library; shown with `dua:` source reference and pending scholarly review notice.
- **Mixed** — personal message plus a sourced dua.
- Optional private voice recording uploaded to existing couple media (`media_assets`, R2) and played with existing `VoicePlayer`.

## Stationery

`deen_dua_letter_stationery` seeds 24 original designs across the 9 required collections: Moonlight, Rose Garden, Ramadan Lanterns, Ocean Blue, Blossom Pink, Golden Anniversary, Arabian Courtyard, Minimal Ivory and Eid Celebration. Each row has a palette (3 colours), motif and `premium_hint` metadata (no selling/gating is implemented). Stationery is rendered procedurally in `StationeryCard` (`v2-art.tsx`), never with generated Arabic calligraphy.

## Dua Letters table and lifecycle

`deen_dua_letters` columns: `id`, `sender_id`, `recipient_id`, `couple_id`, `title`, `body`, `letter_kind`, `stationery_key`, `dua_content_id`, `voice_media_id`, `status` (`draft|scheduled|sent|opened|cancelled`), `scheduled_for`, `sent_at`, `opened_at`, `saved_keepsake`, timestamps, `deleted_at`.

Rules enforced by API:
- Drafts and scheduled letters are visible **only** to the sender; recipient receives 404.
- Editing is allowed only in `draft` status. Sent/scheduled letters must be cancelled/deleted appropriately.
- Sending/scheduling requires an active paired couple; solo users can keep private drafts/keepsakes.
- Scheduling requires at least 60 seconds in the future and at most one year ahead; delivery uses timestamps (ms).
- `POST /:id/cancel-schedule` returns the letter to `draft`, clears recipient and scheduled time; it will never be delivered.
- Scheduled delivery runs from the hourly scheduled handler via `deliverScheduledDuaLetters` (`lib/dua-letters.ts`). If the couple is no longer active at delivery time the letter is cancelled quietly. On delivery: status `sent`, neutral notification category `dua` (route `/deen/dua-letters`), realtime `deen.letter.sent` ids only.
- Recipient opens via `POST /:id/open` (sets `opened`, `opened_at`, publishes `deen.letter.opened`). Sender cannot open as recipient.
- Keepsake flag can be set by either participant for sent/opened letters; sender `DELETE` allowed for drafts/cancelled or kept sent letters (soft delete).

## API

| Method | Path | Auth |
|---|---|---|
| GET | `/api/v1/deen/dua-letters/stationery` | user |
| GET | `/api/v1/deen/dua-letters` | user (outgoing own all; incoming sent/opened from active spouse only) |
| POST | `/api/v1/deen/dua-letters` | user |
| GET | `/api/v1/deen/dua-letters/:id` | sender, or active recipient for sent/opened |
| PATCH | `/api/v1/deen/dua-letters/:id` | sender, draft only |
| DELETE | `/api/v1/deen/dua-letters/:id` | sender, draft/cancelled/kept rules |
| POST | `/api/v1/deen/dua-letters/:id/send` | paired sender |
| POST | `/api/v1/deen/dua-letters/:id/schedule` | paired sender |
| POST | `/api/v1/deen/dua-letters/:id/cancel-schedule` | sender |
| POST | `/api/v1/deen/dua-letters/:id/keepsake` | participant |
| POST | `/api/v1/deen/dua-letters/:id/open` | active recipient |

## Mobile

- `/deen/dua-letters` — incoming/outgoing lists with stationery previews, scheduled cancel, keepsake, delete draft, collection browser.
- `/deen/dua-letter` — compose/edit draft with stationery picker (24 designs), body, sourced dua picker, optional voice recording (expo-audio recorder uploaded via `api.uploadMedia`), save draft, send now, schedule date/time (hourly delivery may arrive within the hour).
- `/deen/dua-letter-open` — animated envelope/letter reveal (`LetterReveal`, respects reduced motion), sourced dua Arabic/meaning/source, voice player, keepsake toggle.

## Honest limitations

- Qualified scholarly review of transmitted duas remains pending; no supplication is presented as guaranteeing an outcome.
- Hourly scheduled delivery is not minute-exact; documented in UI.
- Voice recording requires microphone permission and paired couple storage; not tested on a physical device here.
- No real payments/premium stationery gating; `premium_hint` is metadata only.
