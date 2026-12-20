# Our Memories Performance Report

This report separates **measured local evidence** from **unmeasured platform targets**. No native device/simulator performance profiling (FPS, memory, texture footprint, battery, video startup, upload reliability over real networks) was performed in this environment. Do not treat the estimates below as production targets achieved.

## Measured locally (this environment, Node 24 / local Miniflare D1+R2)

| Measurement | Result | Command / context |
|---|---|---|
| Pure domain tests | 13 passed in ~0.15–0.2 s | `corepack pnpm --filter @noor-together/memories test` |
| Document normalisation performance | 10,000 calls with 3 elements = **12.8 ms** (~1.3 µs/call) | tsx micro-benchmark on Node |
| Alignment guide calculation | 10,000 calls = **7.7 ms** | same |
| Film timeline compilation | 10,000 calls = **1.9 ms** | same |
| Minimal text PDF generation | 2,000 calls = **8.5 ms** (~4.3 µs/PDF) | same |
| Catalog build (100 templates) | **2 ms** | same |
| Migration + all seeds applied twice (database suite) | ~2.7 s total suite in node:sqlite (migration/seed test ~0.3–0.6 s per test) | `node --test database/test/migrations.test.mjs` |
| API integration tests | 13 files, 174 tests passed in ~21–25 s (includes Miniflare/workerd startup and all existing phases) | `corepack pnpm --filter @noor-together/api test` |
| Phase 7 API test file only | 14 tests in ~5.7–6.6 s | `vitest run test/phase7.test.ts` |
| Mobile tests | 8 files, 44 tests passed in ~0.3–0.5 s | `corepack pnpm --filter @noor-together/mobile test` |
| API Worker dry-run bundle | **3,205.13 KiB raw / 582.96 KiB gzip**, build succeeds | `pnpm --filter @noor-together/api build` (Wrangler dry-run) |
| Admin Next production build | compiled successfully in **687 ms**, TypeScript check 1,628 ms; routes generated (3 pages + `/[section]`) | `pnpm --filter @noor-together/admin build` |
| Mobile Expo export build | iOS + Android Hermes bundles **8.6 MB each** (was 7.8 MB before Phase 7), `dist` ~55 MB with assets, export succeeds | `pnpm --filter @noor-together/mobile build` |
| TypeScript checks | pass for api, mobile, admin, memories, api-client, ui, validation, types | `tsc -p` / `next typegen && tsc` |

## Implemented performance measures (not device-measured)

- **Virtualised lists:** mobile gallery uses a mapped grid (2-column, max 60 memories per query page from server); templates use mapped grid (100 cards renders SVG previews; should be virtualised further on low-end devices — see limitations); scrapbook viewer uses horizontal `FlatList`.
- **Lazy media loading:** `MemoryImage` only fetches authorized media when mounted; images use variant URLs (`thumbnail`, `gallery`, `fullscreen`/`preview`) so grids do not download originals. React Query staleTime 30 s and invalidation-driven refetch avoid continuous polling.
- **Local image optimisation:** `expo-image-manipulator` resizes/compresses main image (max 2560 px) and generates thumbnail (420 px) + gallery (1280 px) derivatives on device; original high-res is not used in grids.
- **Server pagination:** memory lists limit 1–60 (default 30) with offset cursor; albums/scrapbooks lists capped 100; exports capped 100.
- **Document rendering:** `ScrapbookPageView` renders only the active reader page + lightweight thumbnail previews (uses preview image when uploaded, otherwise mini vector page for up to pages list; books typically small). Editor avoids re-rendering duplicate background elements and keeps gestures on JS thread via `runOnJS(true)` (no Skia/worklet texture pipeline).
- **Autosave throttling:** local draft debounce 450 ms, server save debounce 1,700 ms; no per-drag database writes; server receives meaningful document saves only.
- **Upload sessions:** duplicate checksum detection prevents re-storing identical bytes; variants skipped gracefully if quota/variant fails.
- **Queue/background work:** capsule due notifications and export jobs can be processed via Cloudflare Queue; lightweight exports process inline to avoid latency. No GPU/rendering server.
- **Memory cleanup:** unused temp upload objects deleted on finalize/abort/expiry; stale edit sessions expired; soft-deleted assets purged after recovery period; dissolved couples purged with variants.

## Not measured / risks

- Scrapbook editor frame rate, gesture latency, memory usage and battery on mid-range Android/iOS devices.
- Full-screen pinch-zoom smoothness and video playback startup/buffering on real devices.
- Gallery scrolling performance for very large albums (no paged infinite-scroll UI implemented beyond server page limit; list currently fetches 60 memories).
- Template gallery renders many SVG `MemoryMotif` instances; could be heavy on low-end devices (recommend FlatList/thumbnail caching).
- Upload reliability/resumability on flaky networks (single PUT with retry/restart; no chunked resumable multipart/progress byte callbacks).
- Image compression time/size on device (server accepts up to 25 MB; assumed 2.2 MB average is a planning estimate, not measured).
- No load testing at 1k–500k couples; see cost model for planned telemetry.
- Server PDF export includes text only; no raster rendering benchmark.

## Recommended profiling plan before production

1. Profile editor gestures with React DevTools/Perfetto on a mid-range Android device and iPhone; move to Skia only if measurements justify the native rebuild.
2. Measure image picker→manipulator→upload timings and resulting file sizes across camera samples; tune 2560/0.86 and variant widths.
3. Virtualise template/sticker sheets and gallery infinite pagination; measure memory and JS thread stalls.
4. Measure video playback startup/seek and upload throughput on 4G/5G/Wi-Fi; evaluate resumable chunk uploads.
5. Add Cloudflare analytics telemetry for Worker CPU, R2 ops, D1 reads/writes and verify cost model assumptions.
