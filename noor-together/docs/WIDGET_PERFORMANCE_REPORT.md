# Widget performance report (Phase 9)

**No runtime performance was measured.** No Instruments trace, no memory high-water mark for the
extension, no timeline-reload timing, no Android frame or WorkManager timing. Nothing in this
file is a performance claim beyond the sizes below, which were read from disk.

## Measured (static)

| Item | Value | How |
|---|---|---|
| iOS widget extension (`NoorWidgetExtension.appex`, Release, simulator) | 3.7 MB | `du -sh` on build product |
| Widget art source (`apps/mobile/widgets/assets`, 28 pet poses + 2 environments + manifest) | 644 KB | `du -sh` |
| Android debug APK (arm64-v8a, whole app) | ~99 MB | file size; debug, not representative of release |

## Design choices meant to keep cost low (unmeasured)

- Snapshots are pre-built server-side and stored once per device in the App Group / app files;
  widget timelines read a local file, never the network on render.
- Pet art is palette-quantized PNG, no network images; drawings are vector strokes rendered on device.
- Timelines schedule entries at prayer boundaries and midnight instead of polling.
- One credential per platform per session family; one batched `GET /widgets/snapshots` per sync.

## What to measure next

1. iOS extension memory under the 30 MB WidgetKit limit for each kind and family (Instruments, device).
2. `getTimeline` wall time with a full snapshot file.
3. Android `provideGlance` time and bitmap memory for Love Canvas at large size.
4. Server: p50/p95 of `GET /widgets/snapshots` under realistic couples (it fans out internal sub-requests).
