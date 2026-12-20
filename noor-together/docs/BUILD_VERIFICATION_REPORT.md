# Build Verification Report (Phase 8.2)

Date: 2026-12-19. Machine: macOS (darwin), Node 24.16.0. Global `pnpm` shim broken in
this environment (`…/@pnpm/exe/pnpm: No such file or directory`); all commands run via
repo-local binaries (`node_modules/.bin/vitest`, `tsc`, `expo`, `next`) — same tasks the
pnpm scripts wrap.

## Results

| Check | Command (equivalent) | Result |
| --- | --- | --- |
| API tests | `vitest run` (services/api) | **205/205 pass** (16 files) |
| Mobile tests | `vitest run` (apps/mobile) | **56/56 pass** (11 files) |
| Life tests | `vitest run` (packages/life) | **49/49 pass** |
| Deen tests | `vitest run` (packages/deen) | **20/20 pass** |
| Memories tests | `vitest run` (packages/memories) | **13/13 pass** |
| Creative tests | `vitest run` (packages/creative) | **29/29 pass** |
| Typecheck | `tsc --noEmit` mobile, API, life, types, design-tokens, localization | **clean** |
| Mobile bundle | `expo export --platform ios --platform android` | **pass** (11 MB Hermes each) |
| Admin build | `next build` (apps/admin) | **pass** (static `/`, dynamic `/[section]`) |
| Workers dry-run | `wrangler deploy --dry-run` | **Blocked** — wrangler binary not linked in env (pnpm broken); last verified Phase 8.1 (5,272.72 KiB raw) |
| iOS/Android native builds | `expo run:*` / xcodebuild / gradle | **Not run** (no simulator/device session; prebuilt `android/` build dirs exist from prior phases) |
| DB migrations on local D1 | `wrangler d1 migrations apply --local` | **Not run** (wrangler unavailable; 8.2 added no migrations) |
| Lint | `eslint .` (root) | **Not run** over noor-together (root eslint config targets workspace apps; pnpm unavailable). TypeScript strict checks used instead. |

## Errors introduced & fixed during 8.2 verification

- Mobile typecheck caught: `expo-file-system` legacy-import for `cacheDirectory` in dua
  export; shopping queue state type missing `'create'` op. Both fixed and re-verified clean.

## Not verified (explicit)

- Native iOS/Android builds, simulator runs, device QA, two-device realtime, push delivery,
  Quran Foundation live calls, Cloudflare deploy, D1 migration apply. Each is listed as
  Blocked where relevant in PHASE_9_READINESS_REPORT.md. Nothing above should be read as
  production deployment evidence.
