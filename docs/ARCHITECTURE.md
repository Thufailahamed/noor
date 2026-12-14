# Architecture

Solid lines exist today. Dotted lines are planned.

```mermaid
flowchart LR
  M[Mobile app<br/>Expo] -->|downloads, tafsir,<br/>account sync, explanations| API[API Worker<br/>Hono]
  A[Admin app<br/>Next.js] -->|health only| API
  M --- LS[(Device SQLite<br/>guest data)]
  M --- QT[Bundled Tanzil text<br/>checksum verified]
  API --> D1[(D1<br/>users, reader, billing)]
  API --> KV[(KV<br/>content cache, 24h)]
  API -->|OAuth2 client credentials| QF[Quran Foundation<br/>Content API]
  API --> R2[(R2<br/>translation files)]
  QE[QuranEnc.com] -->|build script| R2
  M --- TF[(Device files<br/>saved translations and recitation)]
  M -->|audio stream and download| QA[Provider audio host]
  API -->|one tafsir passage| LLM[Claude API]
  API -.-> Q[Queues]
  API -.-> V[(Vectorize<br/>approved sources)]
  API -.-> STORE[Apple and Google<br/>billing]
```

## Decisions

| Decision | Reason |
| --- | --- |
| Opaque sessions stored hashed in D1, not JWTs | Immediate revocation, no signing key to leak. One indexed read per request. |
| Refresh rotation with family revocation | A reused refresh token signals theft. |
| scrypt (`nodejs_compat`) | Memory hard; Web Crypto PBKDF2 on Workers has been capped below current guidance. |
| Drizzle schema is the source of truth; SQL migrations are generated and committed | CI fails if they drift. Migrations are forward only. |
| All content access goes through `QuranContentProvider` | Provider can change without touching screens. Credentials stay server side. |
| Canonical text ships in the app, byte for byte, and is not stored in D1 | Offline reading; no accidental normalisation. |
| Translations are whole-edition files in R2, saved on the device and checked by SHA-256 | Offline reading with one request; altered or partial files are never shown. |
| Recitation is one file per surah with per-ayah timings | Gapless playback, one download per surah, ayah highlighting and repeat. |
| KV holds only re-fetchable cache | Never authoritative for purchases or entitlements. |
| Rate limiting uses the Workers rate limit binding | Per location and approximate: abuse damping, not accounting. Quotas are counted atomically in D1. |
| Shared packages ship TypeScript source | Wrangler, Metro and Next compile it; no build step. |

## Not yet created

A separate AI Worker, `packages/api-client`, Queues, Vectorize and Durable Objects are added with the
feature that needs them. No feature needs a Durable Object yet.

## AI Study

`POST /api/v1/ai/explain` takes a tafsir ID, surah, ayah and answer language from a signed-in user. There is no
free text. The Worker reads that commentary through the same cached provider call as the tafsir screen, sends up
to 120,000 characters of it to the model, and checks the answer:

- Each paragraph must quote at least 20 characters that appear in the passage it names. Others are dropped.
- Paragraphs that write out Quran text (Quran brackets or runs of vowelled Arabic) are dropped.
- If the model says the commentary is enough but no paragraph passes, or it refuses or fails, the request
  errors and the quota is returned. An "insufficient" answer is counted.

These checks show a quote exists. They do not show the paragraph follows from it. Answers are not stored on the
server. No vector database: one ayah's commentary fits in one request.

The model is behind the `Explainer` interface (`workers/api/src/ai`). The adapter uses `claude-opus-5-5`, with
Anthropic's server-side fallback when a request is declined.

## Offline and sync

The app has no request queue. The device store is the record while offline, and a sync runs when the app
starts or returns to the front, and a few seconds after a bookmark or the position changes.

- Bookmarks: three way merge against what both sides agreed on at the last sync, so a removal is told apart
  from a bookmark the other side has not seen. A first sync only adds.
- Reading position: the newest timestamp wins.
- Reflections are the account's notes. Each has a client generated UUID, so `POST /reader/notes` with that
  `id` is safe to repeat. A device edit since the last sync wins over an edit elsewhere; a deletion wins over
  an unchanged copy (deletions are kept as tombstones until the server confirms them). A note cannot move to
  another ayah, so moving a synced reflection deletes the old note and uploads a new one. Reflections synced
  with one account are uploaded to the next account signed in on the device.
- Bookmark and session creation is idempotent, so a sync cut off part way is safe to run again.

Collections, history, Hifz, khatam plans, goals, fasting and prayer settings are not synced: they stay on
the device.

## Navigation

Five tabs, each always labelled: Home, Quran, Journey (`app/(tabs)/journey.tsx`), Prayer
(`app/(tabs)/life.tsx`) and Learn (Hifz and AI study). Each tab opens with a grid of every screen it leads to
(`FeatureGrid` in `src/kit.tsx`). Home ends with "Everything in NOOR", which lists every screen in the app by
group. Progress (`app/progress.tsx`) opens from Journey, and Settings (`app/settings.tsx`: language, account,
translations, reciters, prayer location, reminders, streaks) from the gear on Home. `app/(tabs)/study.tsx`
only redirects to Learn, so old links keep working.

## Journey and lifestyle

- `packages/quran-content/src/journey.ts`: khatam plans (read marks as a 6236-bit hex string per plan,
  whole printed pages per day when the plan is 604 days or less), weekly progress, milestones and the
  reflection sync planner. Pure functions with tests.
- `packages/lifestyle`: prayer times and qibla (adhan), the Hijri calendar with a moon sighting offset,
  Islamic events and fasting days, the Ramadan timetable, the fasting summary, adhkar, cities and resources.
  No network and no React; tested against published reference values.
- Reminders are local notifications (`expo-notifications`) scheduled on the device for the next few days,
  at most 60 at a time (iOS keeps 64), and rescheduled when the app opens or a setting they depend on
  changes. Nothing is sent to a server, and no push service is used.
- Location (`expo-location`, when in use only) is asked for only when the reader taps "Use my location". The
  coordinates stay in the device store; a city can be chosen instead.
