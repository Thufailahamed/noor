# Quran audio architecture

## Principles

- Audio is streamed directly from the authorised provider URL (Quran Foundation Content API) on each device. The multiplayer API never proxies or caches audio and no recitation files are stored in R2.
- No recitation is generated synthetically.
- Audio playback only begins after an explicit user action (`Play`). Accepting a listening invitation does not start audio.
- Download rights depend on the provider licence; the current build streams only.

## Server

`services/api/src/lib/quran-audio.ts` lazily constructs `QuranFoundationProvider` from `@noor/quran-content` when `QF_CLIENT_ID` and `QF_CLIENT_SECRET` are configured (`QF_ENVIRONMENT`, `QF_SCOPE` optional). Without credentials:
- `GET /deen/quran/reciters` returns `{ available: false, reason: 'audio_not_configured', notice }`.
- `GET /deen/quran/audio/:surah` returns HTTP 200 with `available: false`, `url: null`, a clear notice and attribution. The client shows an honest explanation instead of failing.

With credentials the endpoints list reciters and return the provider's surah audio URL and ayah timing segments. `quran_reciters` stores optional cached metadata (licence, source URL, provider id) managed from the admin console.

## Mobile playback

- `AudioScreen` (`/deen/recitations`) uses `expo-audio` (`useAudioPlayer`, `useAudioPlayerStatus`) with background audio mode, play/pause, ±10s seeking, progress and a 15/30-minute sleep timer. It loads the URL with `player.replace({ uri })` only after a user-selected surah/reciter.
- Retries and interruptions are handled by reloading the URL when the provider becomes available; no audio is stored on disk.

## Synchronized listening sessions

`quran_listening_sessions` stores: surah, optional reciter, status (`invited`, `active`, `paused`, `completed`, `declined`, `cancelled`), `current_ayah`, `position_ms`, `position_updated_at`, `playing`, `version`, `started_by`, `partner_id`.

Actions: `accept`, `decline`, `play`, `pause`, `seek`, `ayah`, `leave`, `complete`, `cancel`.
- Optimistic concurrency: clients send `baseVersion`; the server updates `WHERE version=?`, returning 409 `version_conflict` when stale.
- Server responses include `serverTime`, `positionMs`, `positionUpdatedAt`, `playing`, `currentAyah` and `version`.
- Devices extrapolate position from `positionMs + (now - positionUpdatedAt)` while playing. If local audio drifts more than 1.8 seconds from the computed expected position, the client silently seeks to catch up. Play/pause state is corrected to the server state.
- Drift uses provider ayah timings when available to align starting ayahs with their offset (`currentAyah > 1`, `positionMs === 0`).
- `leave` keeps the session paused so either spouse can reconnect; `complete`/`cancel` closes it.
- Reconnect: `GET /deen/quran/listening/active` and `/:id` return authoritative state; the mobile screen polls every 2.5 s while open and realtime `deen.session.*` events invalidate the `['deen']` query family (events carry only session id, ayah, playing flag and version — never private content).
- Session state is shared-only explicit couple activity. It never exposes reading history, reflections or audio volume (volume is per-device).

## Infrastructure

State lives in D1 (small per-session rows) and realtime hints flow over the existing per-couple Durable Object channel. There is no continuous per-couple media server.
