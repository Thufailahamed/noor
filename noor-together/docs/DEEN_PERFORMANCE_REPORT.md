# Deen performance report (Phase 6.1)

## Measured locally (18 Dec 2026)

| Metric | Measured value | How |
|---|---|---|
| API Worker dry-run bundle | 2,812.23 KiB raw / 509.50 KiB gzip (+~147 KiB raw / ~29 KiB gzip vs Phase 6 report) | `npm run build` in `services/api` (wrangler dry-run); includes new routes/lib; seeds are in D1, not bundled |
| Mobile Hermes bundles | 7.8 MB iOS, 7.8 MB Android (Phase 6: 7.5 MB) | `npx expo export --platform ios --platform android --output-dir dist` (15.5 s) |
| Admin production build | Compiled, typechecked, 3 pages generated in 4.9 s total | `npm run build` in `apps/admin` |
| API tests | 160 passed / 12 files in 17.6–21.4 s (two local runs) | `vitest run` services/api (parallel files, local workerd) |
| Mobile tests | 39 passed / 7 files in 269 ms | `vitest run` apps/mobile |
| Deen pure package tests | 20 passed / 2 files in 261 ms | `vitest run` packages/deen |
| Database migration/seed tests | 7 passed / ~1.4 s | `node --test database/test/migrations.test.mjs` |
| Migration + seed load (SQLite memory) | 119.4 ms + 104.4 ms | `scripts/deen-benchmark.mjs` |
| 60 parallel local requests | all 200, test body ~281 ms | concurrency test in deen-v2.test.ts (single local workerd) |

### Synthetic query timings (SQLite in-memory; NOT D1/device)

| Query | avg ms | p95 ms |
|---|---|---|
| Surah 20 ayahs Arabic | 0.018 | 0.022 |
| Surah 20 ayahs + translation | 0.029 | 0.034 |
| Journey overview + day 12 | 0.016 | 0.020 |
| Journey day + passage + translation | 0.021 | 0.024 |
| Discovery 28 cards | 0.029 | 0.038 |
| Duas catalogue 113 rows | 0.286 | 0.333 |
| Translation LIKE search (no FTS) | 0.806 | 0.861 |
| All 114 surah metadata | 0.053 | 0.060 |

## Optimisations implemented

- Quran passages/translations fetched per needed range with indexed `(surah, ayah)`/`(edition_key, surah, ayah)` PKs; Journey day endpoint fetches only referenced verses and one translation.
- Immersion environments and stationery/discovery metadata are tiny seeded tables; mobile uses React Query caching with staleTime 30 s (memory only).
- Animated environment overlays use native-driver `Animated` opacity/translate loops and stop on blur/background; static/reduced-motion disables all loops.
- Journey overview returns compact day list; full reading content only on day screen.
- Images use existing bundled `.webp` artwork; no remote image fetch for seasonal overlay.
- Server never proxies audio; direct provider streaming avoids Worker throughput cost.
- Scheduled letter delivery and relative reminders run in the existing hourly cron; no continuous per-couple process.
- API client caches query keys; realtime `deen.*` events invalidate the `['deen']` namespace.

## Not measured / gaps

- No device startup time, memory, battery, FPS, texture memory (no GPU textures used; SVG) or network profiling was performed. Expo export only proves bundling.
- No Cloudflare D1 production latency measurement; local workerd tests exclude network.
- UI animations/interaction performance on mid-range Android is unverified.
- Admin build time and bundle not evaluated beyond build success.
- Cold start of Worker not measured.
- `AudioScreen` and `ImmersionScreen` run player/animations; battery impact untested.
- Performance targets (“smooth on mid-range Android”) are **not claimed achieved** without device measurement.

## Recommended next measurements

Device: cold start, dashboard first render, SurahScreen scroll of 286 ayahs (currently paginated 20 at a time), audio time-to-first-sound, memory during 30 min Immersion, battery drain with/without animation, offline cache IO. Server: D1 query timings p50/p95 from staging, Worker CPU time, cache hit rate, load test targets in `RAMADAN_SCALABILITY_REPORT.md`.
