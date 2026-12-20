# Photo Collage Studio

Vertical slice 1: photos → deterministic Magic Layout → editable/savable project → device-rendered high-resolution image export.

## What works

- **Magic Layouts**: `generateMagicLayouts` produces 3 deterministic alternatives from selected photos; styles include editorial, gallery grid, masonry, polaroid scatter, film strip, wedding elegance, anniversary luxury, travel postcard, Ramadan lantern and Eid festive. Layouts vary structure (slot count, orientation, aspect, focal balance, text placement) rather than being colour-swapped copies.
- **100 collage layouts**: `COLLAGE_LAYOUTS` defines 100 named layouts across families (grid, masonry, editorial, polaroid, film_strip, heart, wedding, timeline, travel, freeform) exposed through `collageLayoutToDocument`/`applyCollageLayout`.
- **Format options**: aspect ratios 4:5, 1:1, 16:9, 4:3, 9:16; paper backgrounds; frames; crop masks (rectangle, rounded, arch, oval, heart, polaroid); optional title/subtitle/date; visibility private/shared.
- **Mobile flow** (`apps/mobile/src/features/creative/collage-studio.tsx`): select from memory photos or upload from device, choose style/aspect, generate alternatives, switch preview, adjust, save to Creative Studio, export JPEG.
- **Export**: the preview view is captured with `react-native-view-shot` (`captureJpeg`, target 1080 px width), uploaded as a private JPEG image via the secure upload pipeline, finalized through `POST /creative/exports` (kind `collage`, format `jpeg`) with `POST /creative/exports/:id/complete`, then downloaded/shared. Server enforces owner-only finalization and private/shared export visibility.
- **Offline**: draft fields and generated layout persist in encrypted SecureStore (`noor.creative.collage.<userId>`); a restored-draft notice appears on screen.

## Verified vs unverified

- Engine tests cover deterministic Magic Layouts, distinct structural layouts, conversion to layers/documents.
- API tests cover creative project creation/save/export finalization security; no dedicated API test for collage specifically because it uses the shared project/export endpoints.
- Not verified on a device/simulator: picker, view-shot capture quality, memory usage for large photos, gesture fine-tuning. No AI/face detection is used or claimed.
