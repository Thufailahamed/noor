# Islamic audio system

Audio infrastructure for Quran recitation and Islamic audio content. No copyrighted audio was bundled and no background music is ever mixed into Quran playback.

## Source and licensing rules

- Recitation streams directly from the Quran Foundation Content API when `QF_CLIENT_ID`/`QF_CLIENT_SECRET` are configured. It is never proxied through NOOR Workers and never stored in R2.
- Without credentials, `/deen/quran/reciters` and `/deen/quran/audio/:surah` honestly report unavailable with `AUDIO_NOT_CONFIGURED`.
- Downloads/caching of recitations are allowed only where the provider licence permits. This build does not download unlicensed audio; the UI states this and links to offline manifest metadata.
- Quran text and translation licences (Tanzil CC BY 3.0, QuranEnc terms) remain recorded in `content_sources` and `quran_translation_editions`.

## APIs

Existing Phase 6 endpoints plus:
- `GET /api/v1/deen/quran/audio-progress` and `PUT /api/v1/deen/quran/audio-progress` — private continue-listening positions stored in `deen_audio_progress` (`user_id`, `surah`, `reciter_id`, `position_ms`, `updated_at`). Upsert per user/surah; never shared or exposed to spouse/admin.
- `GET /api/v1/deen/quran/listening/*` — synchronized listening with new `environment` action and `environmentKey`.
- `GET /api/v1/deen/audio` — existing licensed audio content index.

## Mobile player improvements

`AudioScreen` (`apps/mobile/src/features/deen/quran.tsx`) now includes:
- direct URL playback via `expo-audio` with `setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' })`;
- play/pause, ±10 second seek, progress, duration, buffering indicator, attribution;
- queue management (add/remove/play next on finish);
- repeat surah loop on finish;
- sleep timer chips (15/30/45 minutes + cancel with remaining time);
- continue-listening resume chip from saved progress; auto-save every ~10s while playing and on unmount;
- honest unavailable states and download/licence notice;
- shortcut to Quran Immersion and shared listening.

## Limitations / unverified

- Live playback, background/lock-screen media controls, Bluetooth routing, audio interruptions and native buffering recovery were **not** verified on device (no credentials/device run in this environment). The code uses the platform audio session; runtime behavior needs device QA.
- No download manager exists for provider audio (licence-dependent). Offline downloads of authorized audio are not implemented.
- Sound effects for Tasbih are not bundled; no licensed tick asset was added.
- No background music or generated recitation exists or is permitted.
