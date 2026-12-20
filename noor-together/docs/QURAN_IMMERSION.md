# Quran Immersion

A calm immersive Quran listening and reading experience with 12 original procedural environments.

## Environments

Seeded in `deen_immersion_environments` (12 published):

1. `galaxy-stars` — Galaxy & Stars (`stars`)
2. `peaceful-ocean` — Peaceful Ocean (`ocean`)
3. `rainy-forest` — Rainy Forest (`rain`)
4. `mountain-sunrise` — Mountain Sunrise (`sunrise`)
5. `desert-sunset` — Arabian Desert Sunset (`desert`)
6. `moonlit-courtyard` — Moonlit Courtyard (`moon`)
7. `flower-garden` — Flower Garden (`garden`)
8. `waterfall` — Waterfall (`waterfall`)
9. `cloud-night-sky` — Cloud-Filled Night Sky (`clouds`)
10. `reading-room` — Peaceful Reading Room (`room`)
11. `snow-mountain` — Snow-Covered Mountain (`snow`)
12. `ramadan-lantern-courtyard` — Ramadan Lantern Courtyard (`lanterns`)

All environments are original layered SVG compositions in `apps/mobile/src/features/deen/v2-art.tsx`. Lightweight animated overlays (stars, clouds, rain, petals, snow, lantern glow, water shimmer) use React Native `Animated` with native driver and loop only while the screen is focused and the app is active. `staticMode` or system reduce-motion disables every loop. Static mode is always available and persisted in `user_deen_preferences.quran_immersion_static`; last environment is persisted in `quran_immersion_environment`.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/deen/immersion/environments` | Published environments, selected env, static preference, notice. |
| GET | `/api/v1/deen/quran/audio/:surah?reciter=` | Existing direct licensed audio URL or honest unavailable response. |
| GET | `/api/v1/deen/quran/reciters` | Existing licensed reciter metadata. |
| GET/PUT | `/api/v1/deen/quran/audio-progress` | Private continue-listening positions per user (`surah`, `reciterId`, `positionMs`). |

## Mobile experience (`apps/mobile/src/features/deen/immersion.tsx`, screen `/deen/immersion`)

- Environment picker with original swatch previews, selected env persisted.
- Surah selector (114), reciter selector (from licensed catalogue; unavailable state shown honestly when credentials are missing), verified Arabic text from D1, licensed translation toggle, Arabic text visibility toggle.
- Ayah highlighting uses the provider's `timings` when available; otherwise it is not fabricated — reading navigation moves ayah by ayah.
- Play/pause, previous/next ayah (seeks to timing offsets when available), repeat surah, sleep timer 15/30/60 minutes, continue-listening resume chip, progress bar; full-screen modal with the same minimal controls.
- Text renders in Noto Naskh Arabic and is never warped, clipped or used as background decoration.
- Environment motion is suspended when screen loses focus or app backgrounds via `useFocusEffect` + `AppState`.

## Audio licensing and limitations

- Live recitation requires `QF_CLIENT_ID`/`QF_CLIENT_SECRET`; without them the API and UI report unavailable and the reading mode remains usable with verified text.
- Audio streams directly from the licensed provider and is never proxied/stored in R2. No background music is added.
- Live audio playback, lock-screen controls, Bluetooth interruption and mirroring were **not** tested on device in this environment.
- Download for offline listening is only permitted where provider terms allow; this build does not cache unlicensed recitations and documents the limitation in the UI and `OFFLINE_DEEN_ARCHITECTURE.md`.
