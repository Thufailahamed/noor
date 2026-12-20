# Performance Baseline (Phase 8.2)

No device/emulator profiling was run in 8.2 (§66/67 measurements require hardware).
Recorded here are the measurable baselines available in this environment, honestly scoped.

## Bundle / build baselines (measured 2026-12-19, this machine)

| Artifact | Measurement |
| --- | --- |
| Mobile Expo export (iOS Hermes) | 11 MB bundle — succeeds |
| Mobile Expo export (Android Hermes) | 11 MB bundle — succeeds |
| API Workers bundle | Not measured in 8.2 (wrangler binary unavailable in env); Phase 8.1 recorded 5,272.72 KiB raw / 998.10 KiB gzip dry-run |
| Admin `next build` | Passes (static + dynamic routes) |

## Test-runtime baselines (CI-equivalent, this machine)

- API suite: 16 files / 205 tests, ~27–38s wall (Workers vitest pool).
- Mobile suite: 11 files / 56 tests, ~1–2s. Life 49, Deen 20, Memories 13, Creative 29 — all <1s.
- Typecheck (mobile+API): seconds each, clean.

These measure test throughput, **not** app FPS/cold-start/memory (§66 targets unmeasured).

## Known hot spots from code audit (not profiled)

- `visibleEventsForUser`: loads ≤1000 events + participants/attachments per request,
  expands recurrences (limit 750 occurrences, slice 1500) — bounded, watch at scale.
- Memory gallery: every `MemoryImage` re-reads token store; no image cache (network per
  thumbnail; variants now net-charged but still fetched full-size for gallery variant).
- Whole-file uploads buffer in worker memory (see MEDIA_PIPELINE_TEST_REPORT.md).
- Creative canvas renders via RN Views (no Skia): large documents risk frame drops —
  unmeasured.
- Automation tick: threshold queries + per-record participant counts (N+1 on calendar
  scan, bounded by LIMIT 200 rows × thresholds).

## Targets (§67)

60fps capable-device / 30fps fallback, immediate local feedback, bounded media memory —
**none claimed achieved** without measurements. Baseline device matrix required:
cold/warm startup, Deen dashboard, Quran reader scroll, gallery fling, editor drag,
calendar month render, finance charts, virtual home — on one low-end Android + one iPhone.
