# Memory Film Studio

Vertical slice 3: anniversary/wedding/travel/Ramadan/Eid/annual film composition → storyboard preview → timeline edit → JSON manifest (works now) or MP4 (requires native module not yet bundled).

## Film engine (`packages/creative/src/film.ts`)

- **25 original templates** across wedding, nikah, anniversary, travel, Ramadan, Eid, annual, everyday, story and seasonal categories. Each defines theme, palette, transition, camera default, per-item duration, chapters, overlays, optional premium/future label, provenance and licence.
- **14 film scene types**, 15 transitions, 11 camera movements, Living Memories decorative effect definitions, and deterministic particle/light/weather seeds.
- **Automatic composition**: `composeFilm` accepts explicitly selected media (photos, videos, voices, quotes/letters), applies chapter assignment, reading-time aware captions, duration rules, target duration preferences and optional narration/licensed/Quran audio inputs. Builders exist for anniversary, wedding, travel, Ramadan/Eid and annual recap films.
- **Audio policy**: `validateFilmAudio` rejects background music under Quran recitation; selected music/recitation/narration must be explicit. Silent is valid (`allowSilent: true`).
- **Timeline engine**: `scrubTimeline(timeline, ms)` is deterministic at every millisecond and returns scene, progress, camera, transition and audio mix. Editing helpers include `updateScene`, `reorderScenes`, `setSceneDuration`, `trimSceneMedia`, undo/redo history helpers.
- **Export planning**: `planFilmExport` computes dimensions, bitrate/size estimate, audio plan, device limits and support reason. 4K is explicitly unsupported in this build; MP4 requires an iOS/Android native renderer.

## Mobile Film Studio (`features/creative/film.tsx`)

- List film projects, browse/filter 25 templates, create blank film, compose from selected memories with timeline saved to `POST /creative/films` or `PUT /creative/films/:id/timeline`.
- Storyboard/timeline preview: play/pause, seek scrubber, ±1 s, prev/next scene; shows photo via authorized headers, text, chapter, camera, transition, overlays and scene list.
- Scene inspector: rename, caption, duration ±0.5 s; move scenes up/down (persisted via save endpoint); re-compose from different memories.
- Export sheet: JSON manifest works and downloads a private file; MP4 button is disabled with an explicit notice unless `NoorStudio` native module is present (not in this build). Shows resolution choices and what an MP4 export would need (size estimate, limits).

## Server (`lib/creative-films.ts`, `routes/creative-films.ts`)

Schema tables store normalized timelines, scenes, tracks, items, audio assets, render jobs and viewing sessions. Endpoints support CRUD, timeline save with optimistic versions, scene patch/reorder, audio metadata, render-job creation and a guarded job state machine (start/progress/phase/cancel/fail/retry/recover/complete), including MP4 completion only after uploading a real `video/mp4` artifact owned by the user. JSON manifests are generated server-side and stored as private/shared export artifacts. Tests cover timeline save/conflict, media authorization, scene edit/reorder, Quran/music rule, privacy revoke/re-share, JSON manifest, honest MP4 planning, cancel/retry/complete security.

## Limitation

No native `NoorStudio` module has been ported into NOOR Together. `apps/mobile/src/features/creative/noor-studio.ts` only checks for an optional Expo native module and the UI does not fake MP4 output. Therefore **playable MP4 export is not available in this build**; JSON timeline manifests and deterministic previews are.
