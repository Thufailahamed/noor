# Creative Studio on-device export

## Image/design capture

- Uses `react-native-view-shot` `captureRef` via `captureJpeg` in `features/creative/shared.tsx` (JPEG quality ~0.94, optional target width/height).
- Collage captures the rendered preview at 1080 px width; editor page export captures at 2160 px width; print pages capture at print pixel width (capped 6000 px) per page sequentially.
- The captured JPEG is uploaded through the secure private media pipeline (`/memories/media/upload-sessions` → content PUT → finalize with metadata removal flags), then attached to a `creative_export_jobs` job via `POST /creative/exports/:id/complete`. Server validates owner and media availability; print PDF export validates JPEG MIME.
- Share/download uses existing `downloadAndShareMedia` (authorized fetch to cache file then OS share sheet).

## PDF pages

- Device renders each page from the same `CreativePageView` used in preview (print preview sheet); pages switch with a 260 ms wait to allow render before capture. The PDF is assembled server-side from the uploaded JPEGs; it is not generated on device.
- Print resolution target is derived from spec DPI and geometry; captured pixels may be limited by device GPU/memory and view-shot capabilities. Actual print sharpness was not device-tested.

## Film/MP4

- `noor-studio.ts` checks for an optional Expo native module `NoorStudio`; the module is absent. No MP4 capture/encoding code exists in this repository yet. JSON timeline manifests are generated server-side and downloadable.
- Exported files are private artifacts; once shared externally they cannot be recalled. UI states this.

## Not verified

Real pickers, file-system permissions, share sheets, view-shot capture fidelity/limits, Android/iOS differences and background/offline handling were not executed on a device/simulator here.
