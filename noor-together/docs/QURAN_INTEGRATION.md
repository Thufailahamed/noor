# Quran integration

## Reused existing NOOR components

The existing NOOR Quran application (`apps/quran` and root packages) is the source of truth for reusable Quran code and data. NOOR Together imports the pure helpers from `@noor/quran-content` (workspace package at `packages/quran-content`) and the curated lifestyle library from `@noor/lifestyle` (`packages/lifestyle`):

- `parseTanzilText`, `parseTanzilMetadata`, `AYAH_COUNTS`, `juzOfAyah`, `pageAyahs`, `pageOf`, `MUSHAF_PAGE_COUNT`, `splitBasmalah`, `foldSearch`, `parseReference`, `parseJump` — tested pure helpers.
- `TANZIL` checksums and version constants.
- The verified data files `packages/quran-content/data/quran-uthmani.txt`, `quran-data.xml.txt`, `quran-simple-clean.txt` (Tanzil Project, CC BY 3.0) are used at seed-generation time only.
- Translation packs in root `.translations/` (built from QuranEnc.com by the existing NOOR script) are read verbatim.

NOOR Together does not share the NOOR Quran database, API, R2 bucket or credentials. Its D1 database receives a generated seed from the verified source files; see `scripts/generate-deen-seed.mts`.

## Data seeded

- `quran_surahs`: 114 rows from Tanzil metadata.
- `quran_ayahs`: 6,236 Uthmani Arabic strings verbatim plus Simple Clean text for Arabic search matching, juz/page numbers and sajda flags.
- `quran_translation_editions`: `english_saheeh` (1.1.2) and `english_rwwad` (1.0.21), each with SHA-256, byte count, licence metadata and version. Additional existing NOOR editions can be added by extending `editionsToSeed` and regenerating.
- `quran_ayah_translations`: 6,236 rows per edition, verbatim translation text and footnotes.
- `quran_metadata`: source checksums, juz/page/quarter/manzil/sajda start tables.

The seed generation script aborts if any source file or translation pack fails its recorded SHA-256 or byte size. See `QURAN_CONTENT_INTEGRITY.md`.

## API endpoints (all under `/api/v1/deen/quran`)

| Endpoint | Purpose |
|---|---|
| `GET /surahs?search=` | 114 surahs with Arabic/simple/translated names |
| `GET /surah/:number?translation=&from=&to=` | Surah metadata + ayahs with translations; supports progressive ranges |
| `GET /ayah/:surah/:ayah?translation=` | Single ayah |
| `GET /juz/:number?translation=` | All ayahs of a juz |
| `GET /page/:number?translation=` | Madani mushaf page 1–604 with spread |
| `GET /search?q=&translation=` | Reference jump (`2:255`), page/juz jump (`page 42`, `juz 3`), Arabic/simple text search, translation search |
| `GET /translations` | Published editions with licence, version and checksum |
| `GET /reciters` | Licensed reciter catalogue (Quran Foundation if credentials configured) |
| `GET /audio/:surah?reciter=` | Direct authorised audio URL + timings, never proxied |
| `GET/PUT /position` | Private last reading position |
| `GET/POST /bookmarks`, `DELETE /bookmarks/:id` | Private bookmarks |
| `POST /read`, `GET /history`, `GET /progress` | Private reading log and gentle progress summary (no score) |
| `GET/POST/PATCH/DELETE /plans` | Private flexible reading plans with automatic recalculation |
| `GET/POST /goals`, `POST /goals/:id/action`, `POST /goals/:id/progress` | Shared voluntary goals |
| `GET /listening/active`, `GET /listening/history`, `GET /listening/:id`, `POST /listening`, `POST /listening/:id/action` | Synchronized listening sessions |
| `GET/POST /reflections`, `GET/PATCH/DELETE /reflections/:id`, `GET/POST /reflections/:id/comments` | Private reflections, explicit sharing and discussion |

## Mobile reader

`apps/mobile/src/features/deen/quran.tsx`:
- Quran home with continue-reading, search, translation hints, 114 surah list.
- Progressive surah reader (loads ranges of 20 ayahs), adjustable font size 20–40sp scaled around the verified Noto Naskh Arabic font, translation visibility and edition chips, bookmark, reflect and "mark read" controls.
- Audio player using `expo-audio`, direct provider URL, sleep timer and background audio mode.
- Listening screen with invitation, explicit accept, do-not-auto-play, synchronized state, drift correction, reconnect polling, leave/end.
- Goals, reflections and reading plans forms.

## Layouts

- Ayah-by-ayah reading: implemented in the default reader list.
- Translation visibility and font size: implemented.
- Reading themes/layout preference persisted in user preferences (`ayah`, `continuous`, `mushaf`).
- Mushaf page data and API page endpoint are implemented and tested; a dedicated continuous/paged visual Mushaf reader mode is partially implemented (preference exists; mobile currently renders the ayah list with page/juz metadata). This is listed as remaining work.
