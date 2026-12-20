# Academy Asset Optimization Report (Phase 10.3)

- **No raster images, audio, video or fonts added.** All covers and scenes remain original
  procedural SVG using `react-native-svg` + Reanimated already in the app. `AcademyCover` now
  supports 19 motifs across 20 path palettes with compact/full variants and accessible labels.
- **Data payloads (D1 seeds, not app startup downloads):** `academy_content.sql` ~893 KB
  (20 courses/170 authored lessons/26 scenarios/40 daily lessons/18 programs/23 worksheets) +
  `immersive_content.sql` ~145 KB (stories/sims/skills/workshops/characters/environments) ≈
  **1.04 MB total generated SQL text**. Mobile Expo bundles rose from 11 MB to **12 MB** Hermes
  each (iOS + Android) after adding 15 courses data? Note: course content is in D1, not app
  bundle; the increase is from UI components/theme/motif code. Catalog content remains fetched
  per course/lesson.
- API Worker bundle dry-run: **5,873.94 KiB raw / 1,156.62 KiB gzip**.

## Optimisations & limits

- Path themes are tiny constants; `AcademyCover` renders vector shapes only; one component serves
  all covers; no image downloads or atlases.
- DB indexes from 0001–0030 support lookups; new `academy_content` still `INSERT OR IGNORE`.
- No offline asset packs, checksum verification, device tiering, cache eviction or media
  compression pipeline exist yet because no raster/audio/video assets are built. Future licensed
  plates/audio will need WebP/AVIF variants, 64–128 kbps audio assumptions, CDN caching and
  download-size testing.
- No device memory/CPU/battery profile performed.
