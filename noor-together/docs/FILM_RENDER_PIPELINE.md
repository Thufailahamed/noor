# Film render pipeline

## Intended device pipeline

1. Client creates a job via `POST /creative/films/:id/exports` with format, resolution, fps, includeAudio, deviceTier, platform and `nativeModuleAvailable`. Server validates visibility, scene presence, device limits (resolution/duration/scene/video-clip caps) and returns a stored job with a deterministic export plan (`segments`, `config`, `audioPlan`, limits, warnings).
2. For `json`, the server immediately stores a timeline manifest as an export artifact and completes the job. JSON is metadata only, not a playable film.
3. For `mp4`, the client advances the job through `PATCH /creative/films/:id/exports/:jobId` (`start` → `progress`/`phase` → `complete`/`fail`/`cancel`), uploads the rendered MP4 as private media, then calls `complete` with `mediaId`. The server requires the asset to be an owned `video/mp4`, records a `creative_exports` row with width/height, marks the film `exported` and audits/tracks success or failure.
4. `retry`, `recover`, `cancel` and `fail` transitions are implemented in the pure state machine and tested. `temporaryFilesToCleanup` describes cache paths the native layer must remove.

## Current native module status

- `packages/creative` includes the pure renderer contract and plan.
- `apps/mobile/src/features/creative/noor-studio.ts` detects an optional native module named `NoorStudio` with a `renderFilm(requestJson)` method. **The module is not present in this repository/build.**
- iOS (AVFoundation) and Android (Media3 Transformer) implementations were not ported, compiled, or device-tested in this environment. No claim of playable MP4 rendering is made.
- The app disables MP4 export when the module is absent, shows the reason and `requiredNativeModule`, and still supports timeline previews and JSON manifests.

## Device and quality limits

Device tiers (`low` 720p/90 s/40 scenes/4 clips; `mid` 1080p/240 s/80 scenes/8 clips; `high` 1080p/360 s/80 scenes/15 clips) are conservative planning defaults, not measured hardware guarantees. 4K is prepared for a future renderer and rejected now. Long-film and low-storage warnings are surfaced in the plan.

## Next implementation steps

Port a native module with `renderFilm(requestJson)` implementing the export plan using AVAssetWriter/AVComposition or Media3 Transformer, wire progress callbacks to the API, upload via the existing private media pipeline, and verify on physical iOS/Android devices. Until then, JSON manifests are the only film export.
