# Offline Our Deen architecture

## Implemented

- **Server manifest** `GET /api/v1/deen/offline/manifest`: `deen-offline-v1` with verified Quran text/metadata SHA-256 checksums, surah/ayah counts, translation editions with version/sha256/bytes and endpoint references for surahs, surah text, pages, duas, adhkar and calendar.
- **Deterministic calculations** are pure and can run with no network when bundled: prayer/adhan calculations (`@noor/lifestyle`), qibla, Hijri conversion, Ramadan dates/timetables, reading plan scheduling, review gating.
- **Local Dhikr counting** works without a connection in the mobile counter; saving a session is an explicit network action (no background queue yet).
- **Seed verification** ensures every environment starts from checksummed Quran and translation data.
- **No private data in shared caches**: private records are user-scoped in D1 and never included in content packs.

## Not yet implemented in the mobile client

- Persistent on-device download storage for the full Quran text, translations and licensed audio is **not** wired in this build. `apps/quran/mobile` has download infrastructure (`expo-file-system`), but NOOR Together mobile does not yet depend on it. The offline screen shows the manifest honestly and says persistent downloads are not implemented.
- Offline caching of the dashboard/duas/calendar responses beyond React Query in-memory caching is not implemented.
- Offline mutation queue for reflections, duas or dhikr sessions is not implemented; only the existing Phase 4 chat outbox exists for messaging.

## Planned implementation

1. Add `expo-file-system` storage module keyed by `deen-offline-v1`, downloading `quran_surahs`, `surah` ranges, selected translation, duas/adhkar and calendar with SHA-256 verification against the manifest.
2. Store private data drafts in SecureStore/file-protected storage and sync idempotently on reconnect with conflict resolution.
3. Add audio download only where the provider licence allows, verified by checksum/timings.

## Honest status

Basic offline *capability* (manifest, verified packs, pure local logic) is implemented server-side; full offline reading/audio in the app remains a documented limitation.

## Phase 6.1 update

Offline manifest is now `deen-offline-v2` and lists 8 versioned content packs (Quran corpus, translations, Ramadan Journey, Islamic Discovery, Dua library, Dua Letter stationery, Quran Immersion metadata, Ramadan session templates, reflection cards) with counts, endpoints and checksums where applicable. Mobile Offline screen displays all packs and honest limitation notices. Still **not implemented**: persistent on-device content/audio downloads, download progress/checksum verification on device, storage-quota UI/writes, offline mutation queue and background sync. Only manifest metadata, in-memory query cache while the app is open, local Dhikr counting, and local prayer/Qibla calculations work offline today. Private data is never included in shared caches.
