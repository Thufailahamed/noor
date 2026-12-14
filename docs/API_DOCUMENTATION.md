# API

Base path `/api/v1`. JSON only. Authenticated routes need `Authorization: Bearer <accessToken>`.
Request schemas: [`packages/validation`](../packages/validation/src/index.ts).

Errors:

```json
{ "error": { "code": "validation_failed", "message": "...", "requestId": "...", "details": [] } }
```

Limits: 300 requests per minute per IP, 10 per minute on credential routes, 64 KiB bodies.
List routes take `limit` (1 to 100, default 50) and `offset`.

`GET /health` (no prefix) reports database reachability and whether content credentials are set.

## Auth

| Route | Auth | Notes |
| --- | --- | --- |
| `POST /auth/register` | no | `email`, `password` (10+), `displayName?` |
| `POST /auth/login` | no | Returns `tokens`: access 15 min, refresh 30 days |
| `POST /auth/refresh` | no | `refreshToken`. Single use; reuse revokes the login |
| `POST /auth/logout` | yes | |
| `GET /auth/me` | yes | |
| `GET /auth/me/export` | yes | All personal data |
| `DELETE /auth/me` | yes | `password`. Permanent |
| `POST /auth/forgot-password`, `/reset-password`, `/verify-email` | | `501`: no email provider yet |

## Quran (public)

| Route | Notes |
| --- | --- |
| `GET /quran/surahs`, `/quran/surahs/:number` | `language` |
| `GET /quran/surahs/:number/ayahs` | `page`, `perPage` (max 50), `translations` (comma separated IDs) |
| `GET /quran/surahs/:number/words` | `language` (word meanings; unsupported languages fall back to `en`). Returns every ayah's words with meaning and transliteration. |
| `GET /quran/surahs/:number/script` | `script=indopak` (required). Returns the surah's verses in that script. `uthmani` answers `404`: it is bundled in the app. |
| `GET /quran/ayah/:surah/:ayah` | |
| `GET /quran/pages/:page` | Mushaf page 1 to 604 |
| `GET /quran/reciters` | `language`. `{ id, name, style }`. Needs scope `content.audio.read`. |
| `GET /quran/audio/:reciter/:surah` | `{ url, timings }`. `url` is the whole surah; `timings` is `[startMs, endMs]` per ayah, or `null` when incomplete. |
| `GET /quran/audio/:reciter/sync` | `token` (optional). Content Sync for one reciter: `{ syncToken, surahs }`; `surahs` is `null` when nothing changed. `410 content_sync_expired`: call again without a token. Needs scope `content.sync.read`. |
| `GET /quran/tafsirs` | `language`. `{ id, name, author, language }`. Needs scope `content.tafsirs.read`. |
| `GET /quran/tafsirs/:source/:surah/:ayah` | `{ sourceId, sourceName, verses, blocks }`. `blocks` are `{ kind: heading or text, text }`, never HTML, and empty when the work says nothing here. `verses` lists every ayah the commentary covers. |
| `GET /quran/juz`, `/search` | `501`: not built. The app searches on the device. |

Responses are `{ data, provenance: { provider, attribution, retrievedAt } }`. Clients must show the
attribution. Without credentials: `503 content_not_configured`.

## Translations (public)

| Route | Result |
| --- | --- |
| `GET /quran/translations` | `{ data: [{ key, language, languageName, direction, title, version, bytes, sha256 }], provenance }` |
| `GET /quran/translations/:key` | The whole edition as one JSON file, byte for byte as published. `404` unknown key, `503 content_not_published` when it has not been uploaded to R2. |

The file is `{ key, version, title, source, surahs }`, where `surahs[s][a]` is `[translation, footnotes]`.
Clients must compare its SHA-256 with the catalog before showing it.

## Reader (authenticated)

| Route | Notes |
| --- | --- |
| `GET`, `POST /reader/bookmarks`; `DELETE /reader/bookmarks/:id` | POST is idempotent |
| `GET`, `POST /reader/collections`; `GET`, `POST /reader/collections/:id/items` | |
| `GET`, `PUT /reader/position` | Newest `updatedAt` wins |
| `POST /reader/sessions`; `GET /reader/history` | Client generated session `id` deduplicates retries |
| `GET`, `POST /reader/notes`; `PUT`, `DELETE /reader/notes/:id` | POST with a client `id` is idempotent; the app syncs reflections through these |

## Progress sync (authenticated)

| Route | Notes |
| --- | --- |
| `GET /progress?since=&limit=` | Records with `version > since`, oldest first, up to 1000; `cursor` is the last version, `more` says whether to ask again. Deleted records come back with `data: null`. |
| `POST /progress` | `{ changes: [{ kind, key, data, base }] }`, 1–200, each value at most 4 KB as JSON. A change is written only if `base` is the record's current version (0 for a new record); otherwise it is returned in `conflicts` with the current value, for the app to merge and send again. Answers `{ applied: [{ kind, key, version }], conflicts }`. |

Kinds: `hifz` (key `surah:ayah`), `plan` (plan id), `day` (`YYYY-MM-DD`), `read` (surah), `fast` (day), `milestone` (id),
`goals` (`goals`). Versions come from one counter per user. Rows are deleted with the account.

## Circles (authenticated)

A khatam shared by a family or friends, or a Ramadan group challenge. Every route answers `404` to anyone who is
not a member. Members are addressed by an opaque member ID; account IDs and emails are never sent to other
members. Changes answer with the whole circle (`{ circle, me, members, juz, checkins }`).

| Endpoint | Notes |
| --- | --- |
| `GET /circles?day=YYYY-MM-DD` | The caller's circles with counts only: `memberCount`, `juzDone`, `myOpen`, `myDone`, `checkedInToday`, `meCheckedIn` for `day` |
| `POST /circles` | `{ kind: khatam, name, displayName }` or `{ kind: ramadan, name, displayName, hijriYear, startDay, endDay }`. Creator is the owner; 30 free juz. `409 circle_limit` past 20 circles |
| `POST /circles/join` | `{ code, displayName }`. Spaces, dashes and case in the code are ignored. Joining again is a no-op (`200`). `404 invite_not_found`, `409 circle_full` (60 people). Rate limited per account |
| `GET /circles/:id` | The circle, members in join order, this round's juz, check-ins by day |
| `PUT /circles/:id` | Owner: `{ name }` |
| `DELETE /circles/:id` | Owner: deletes it for everyone (audited) |
| `POST /circles/:id/invite` | Owner: new invite code; the old one stops working |
| `PUT /circles/:id/me` | `{ displayName }` |
| `DELETE /circles/:id/members/me` | Leave. An owner's role passes to the next member; an empty circle is deleted |
| `DELETE /circles/:id/members/:memberId` | Owner: remove a member |
| `POST`, `DELETE /circles/:id/juz/:juz/claim` | Take (body `{ memberId }` lets the owner give it to someone) or give back a juz. `409 juz_taken`, `409 juz_completed` |
| `POST`, `DELETE /circles/:id/juz/:juz/complete` | Mark read or not read. A free juz goes to the caller; only the owner marks someone else's |
| `POST /circles/:id/rounds` | Owner, after all 30 juz are read: a new round with every juz free. `409 round_unfinished` |
| `POST /circles/:id/checkins` | Ramadan only: `{ day }`, within a day of now and inside the circle's dates (`400 checkin_day`). Idempotent |
| `DELETE /circles/:id/checkins/:day` | Undo a check-in |

`GET /auth/me/export` includes the caller's memberships, juz and check-ins.

## Events (public)

| Route | Notes |
| --- | --- |
| `POST /events` | Anonymous analytics batch, 1–50 events, `202`. Allow-listed names and short-code properties only; retries are deduplicated by event `id`. See [ANALYTICS.md](ANALYTICS.md). |

## Subscriptions

| Route | Auth | Notes |
| --- | --- | --- |
| `GET /subscriptions/plans` | no | Returns reference plans and whether RevenueCat purchasing is configured |
| `GET /subscriptions/current`, `/entitlements`, `/usage` | yes | Current subscription records, effective plan allowances, and usage for the current UTC month |
| `POST /subscriptions/verify`, `/restore` | yes | Reconciles the session account against RevenueCat and returns effective entitlements. No request body is needed |
| `POST /subscriptions/webhook` | RevenueCat shared authorization | Reconciles affected accounts from RevenueCat. Configure the endpoint as described in [SUBSCRIPTIONS.md](SUBSCRIPTIONS.md) |

## Not built

`/ai/*`, `/hifz/*`, `/learn/*`, `/notifications/*` return `404`.
