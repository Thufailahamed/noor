# Memory Room

Engine: `packages/creative/src/experiences.ts` (`MEMORY_ROOM_OBJECTS`, `defaultMemoryRoomConfig`, `buildMemoryRoomDisplay`); mobile: `features/creative/experiences.tsx` (`MemoryRoomScreen`).

## Concept

A lightweight, procedurally drawn miniature private museum containing 11 interactive objects: wedding photograph wall, anniversary display, travel souvenir shelf, scrapbook bookshelf, digital photo frame, memory chest, voice memory player, timeline display, film projector, postcard collection and keepsake cabinet. Each object maps to a content source and has placement/scale/theme metadata and an accessibility label.

## Privacy behaviour

`buildMemoryRoomDisplay` filters content defensively: frames must not be private, scrapbooks must be shared and not archived, films must be shared/non-archived, voice memories/postcards/keepsakes/timeline must be marked shared. The mobile room only passes already-authorized server responses (shared frames, shared scrapbooks, shared films, shared voice memories, sent/opened postcards, visible milestones); keepsakes are not passed because there is no explicit per-keepsake shared flag. Private memories never enter the room.

## Mobile experience

Four original themes (Ivory Museum, Midnight Gallery, Botanical Conservatory, Warm Library), each with wall/floor colours. Objects render as touchable cards with count badges; tapping shows item details (framed photos, books, films with Film Studio/Virtual Cinema actions, voice playback, postcards, milestones) and allows hiding/showing the object. Theme and layout are stored locally in encrypted SecureStore per user (`noor.creative.memory-room.<userId>`), not on the server.

## Limitations

- No server-side saved room layout and no cross-device sync; layout is device-local.
- No isometric 3D scene or imported models; the room is a stylized 2D procedural scene.
- Not device-tested for layout on small screens/tablets or accessibility traversal.
