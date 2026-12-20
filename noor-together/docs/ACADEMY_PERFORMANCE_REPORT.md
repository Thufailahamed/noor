# Academy Performance Report (Phase 10.3)

## Actual local measurements (2026-12-19, macOS, Node 24.16; no device profiling)

| Item | Measurement |
| --- | --- |
| Domain tests | 3 files, **39 tests**, ~0.2–0.4s |
| Database tests (all migrations + seeds applied twice) | **14 tests**, ~7–8s |
| Full API suite | 20 files, **252 tests passed**, 75.57s wall (`--maxWorkers=2`; includes Miniflare setup) |
| Focused Academy API files | 39 tests in ~11s |
| Mobile tests | 13 files, **64 tests**, ~0.5–1s |
| Admin Next production build | Pass (compile ~1.4s, TypeScript ~4.7s after cache, 3 routes) |
| Mobile Expo export | iOS + Android Hermes **12 MB each** (was 11 MB) |
| API Worker dry-run bundle | **5,873.94 KiB raw / 1,156.62 KiB gzip** |
| Content validation | PASS 0 errors, 16 draft warnings, 32 branch reports |
| Catalog seed sizes | `academy_content.sql` **~893 KB** + `immersive_content.sql` ~145 KB = **~1.04 MB** text data (20 courses, 170 lessons, 26 scenarios, 18 programs, 23 worksheets, 40 daily lessons, plus immersive content). Loaded from D1, not bundled into app startup. |

## Design/optimisation choices

- Structured JSON content in D1; lesson reads fetch one lesson + source rows; catalogue/courses
  are fetched as compact summaries. No catalogue-wide download at app startup.
- Deterministic pure local evaluation and bounded replay; no LLM/server rendering/per-frame
  network writes; realtime uses ids/status hints with query invalidation.
- Procedural SVG covers (19 motifs, path palettes) avoid image network requests; path-theme data
  is small constants in JS bundle.
- Worksheet 8-lesson courses use modulo scheduling fix in program APIs; no extra queries.

## Not measured / targets not claimed

Device startup (≈1s cached home target), lesson startup (≈500ms target), 60/30 FPS, scroll jank,
memory growth over 30–60 min sessions, texture memory, battery, audio/video startup (no media),
4G latency, workshop realtime latency, and 1k–500k couple load/soak remain **unmeasured**.
No external performance lab/device programme exists. See `ACADEMY_FEATURE_QUALITY_MATRIX.md`.
