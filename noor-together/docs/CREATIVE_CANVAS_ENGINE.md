# Creative canvas engine

Package: `@noor-together/creative` (`packages/creative/src/document.ts`, `layout.ts`, `typography.ts`, `image.ts`, `rendering.ts`).

## Coordinates and structure

- Every page uses normalized element transforms `{ x, y, width, height, rotation, flipX, flipY }` relative to the page, independent of screen size. Export multiplies by output width.
- Canvas presets cover scrapbook (360×480), portrait, square, landscape, story, A4 and Letter; custom sizes are clamped to 64–20,000 logical units.
- Limits: 200 pages, 250 layers per page (flattened), group depth 4, text length 6,000 characters.
- Layers support visibility, locking, opacity, blend mode and nested groups. Hit-testing follows z-order, visibility, lock state and rotation.
- History (`createHistory`, `commitHistory`, `undoHistory`, `redoHistory`) keeps up to 50 in-memory snapshots with labels.

## Editing operations

Document helpers provide add/remove/duplicate/reorder layers, visibility/lock toggles, transforms, snapping guides (`snapTransform`), alignment, distribution, grouping/ungrouping, layer clipboard serialization, page add/duplicate/delete/reorder, canvas resize with preserved content warnings and aspect changes (`previewAspectChange`, `changeExportAspect`).

## Images and typography

- Photo elements store crop, focal point, editable adjustment parameters (exposure, brightness, contrast, saturation, warmth, tint, highlights, shadows, sharpness, vignette, blur, opacity) and named filter presets. Adjustments are parameter overlays in the RN renderer; original files are never overwritten.
- Masks and frames are shared definitions; stickers/tape are procedural original NOOR artwork.
- Text supports font family, size, weight, style, alignment, vertical align, letter spacing, line height, transform, RTL direction, curved text metadata, background, padding, corner radius, stroke and shadow.
- Interactive objects allow only authorized references; sealed capsule objects strip all fields except `capsuleId` during normalization.

## Render plan

`renderPlanForPage(document, page, { targetWidthPx, variant })` returns ordered layers with resolved opacity/geometry/text styling, image adjustments/overlays, mask paths and interactive accessibility labels. Preview (`targetWidthPx` = screen width) and capture/print (`targetWidthPx` = output width) call the same function. `visualRegressionFixture` produces a deterministic structural fixture used in tests; there is no pixel-diff screenshot baseline yet.

## Offline drafts

The editor keeps an encrypted SecureStore draft (`noor.creative.project.<userId>.<projectId>`) and detects server/local fingerprint differences on load. Local drafts are deleted after successful saves or logout (draft registry in `apps/mobile/src/lib/local-drafts.ts`).
