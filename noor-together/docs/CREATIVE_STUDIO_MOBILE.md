# Creative Studio mobile

Location: `apps/mobile/src/features/creative/`.

## Screens

| Route (`/memories/...`) | Component | Purpose |
|---|---|---|
| `/creative` | `CreativeStudioDashboardScreen` | Editorial dashboard: continuing projects, quick create actions, featured/saved templates, film/print/room/cinema/globe links, recent exports |
| `/creative-editor` | `CreativeEditorScreen` | Canvas editor: pages, layers, drag/snap, transform controls, text/photo/shape/interactive inspectors, history, comments, exports |
| `/collage-studio` | `CollageStudioScreen` | Magic Layouts, 100-layout engine, photo picking/upload, preview alternatives, JPEG export |
| `/print-studio` | `PrintStudioScreen` | Print specs, validation, linked design or uploaded page JPEGs → multi-page PDF |
| `/film-studio` | `FilmStudioScreen` | 25 templates, auto-compose from memories, storyboard preview, scene edits/reorder, JSON/MP4 export view |
| `/memory-book` | `MemoryBookScreen` | Interactive reader with transitions, reduced motion, static mode, interactive reveal sheets |
| `/love-cards` | `LoveCardsScreen` | Animated card composer with 50 designs and pressure-free validation |
| `/invitations` | `InvitationsScreen` | 30 invitation designs, private details, text share, JPEG export |
| `/digital-gifts` | `DigitalGiftsScreen` | 8 gift archetypes, assembly from memories/notes, scheduling, send/cancel/open |
| `/memory-room` | `MemoryRoomScreen` | 11 shared-only room objects, 4 themes, device-local arrangement |
| `/virtual-cinema` | `VirtualCinemaScreen` | Polled session controls, storyboard preview, reactions, save cinema memory |
| `/memory-globe` | `MemoryGlobeScreen` | SVG 2.5D globe of approximate labels, year filters, accessible place list |

## Shared primitives

- `shared.tsx`: studio color palette, `StudioHero`, `StudioSection`, `Notice`, `PrivacyNote`, `TemplateCard`, `ProjectCard`, `captureJpeg`, `uploadRenderedArtifact`, `downloadAndShareMedia`.
- `renderer.tsx`: `CreativePageView` renders schema-v2 pages with authorized `MemoryImage`, SVG shapes/vectors, motifs, frames, masks, text styling, interactive objects and accessibility labels. It uses `renderPlanForPage`-compatible layout arithmetic and shows a simple selection border in the editor (not captured in exports).
- `noor-studio.ts`: optional native module bridge (`requireOptionalNativeModule('NoorStudio')`) and honest device profile helpers.

## Navigation and copy

All screens are registered in `features/manifest.ts` with feature IDs, `features/modules/journey.tsx` components and `packages/localization/src/en.ts` `screens.memories.*` keys. Navigation test verifies copy, feature registration, component presence and valid literal links. The editor is linked from the memories dashboard along with Creative Studio, Memory Room, Digital Gifts and Memory Globe.

## Drafts, offline and privacy

- Editor/collage drafts are stored in SecureStore via `lib/local-drafts.ts` and cleared on token logout.
- Offline edits remain local; server conflicts surface a dialog to load latest or keep drafting. Full offline mutation queue for creative documents is not implemented.
- All media loads use authorized headers through the existing `MemoryImage` helper; images are never fetched from public URLs.

## Device testing status

TypeScript passes and the Expo export bundles, but **no simulator/device run was performed** in this environment; gesture behavior, capture resolution, picker flows, VoiceOver/Dynamic Type/RTL, performance and memory remain unverified. See `CREATIVE_STUDIO_LIMITATIONS.md`.
