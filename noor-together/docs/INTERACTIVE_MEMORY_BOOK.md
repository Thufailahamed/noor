# Interactive Memory Books

Engine: `packages/creative/src/interactive.ts`; reader screen: `apps/mobile/src/features/creative/book.tsx`.

## Reading model

- `createMemoryBookDocument` creates a cover and content pages with animated photo/text layers and interactive-capable pages.
- `buildBookReadingPlan(document, { currentPageId, reduceMotion, staticMode })` computes the current page, lazy mounted page window, page transition presets, layer animations (reduced-motion fallback `static`) and lists of interactive objects. Static mode returns zero-duration transitions and no layer animations.
- Six page transitions (gentle page turn, soft fade, cinematic dissolve, paper unfold, soft slide, instant) and eight animation presets (photo reveal, handwriting reveal, floral sway, paper float, envelope open, paper unfold, soft lighting, subtle particles) are defined. The mobile reader animates a restrained fade/slide of the page container; per-layer animation metadata influences the plan/export but the reader does not run a full compositor for every layer preset.
- Reader respects system/theme reduce-motion and offers a manual animated/static toggle, page chips with bookmarks, next/previous controls and an accessibility summary.

## Interactive objects

Nine object types: envelope, expandable photo, film frame, voice note, postcard, memory ticket, decorative flower, timeline marker and sealed capsule. Each has a static fallback description and accessibility label. Tapping opens a sheet that reveals user-authored text, authorized private media, voice/video playback or memory links. `sealed_capsule` never stores reveal text, title, media or opening date in document metadata; the reader only navigates to the capsule screen, where the server enforces opening-date authorization.

## Creation and editing

Books are ordinary Creative Studio projects (`kind: memory_book` or other paged kinds). Users can create a starter book from the reader or dashboard and edit pages/layers in the main editor (including inserting interactive objects with authorized references).

## Tests and limits

- Engine tests cover normalized documents, interactive object validation, access resolution, persistence sanitization (sealed capsules strip content), reading plan static/animated modes and book creation.
- Not verified on real devices (animation smoothness, haptics, screen reader flow, very large books). Page images are loaded on demand; full offline page caching is not implemented. See `CREATIVE_STUDIO_LIMITATIONS.md`.
