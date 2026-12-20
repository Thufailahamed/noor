# Virtual Cinema

Engine helpers: `packages/creative/src/experiences.ts` (`createCinemaSession`, `cinemaExpectedPosition`, `cinemaSyncDecision`, `transitionCinemaSession`, `cinemaHostTimedOut`); server: `lib/creative-films.ts` (`createCinemaSession`, `updateCinemaSession`, `reactToCinemaSession`, `saveCinemaExperienceMemory`); mobile: `features/creative/experiences.tsx` (`VirtualCinemaScreen`).

## How it works

- A host selects an accessible film and creates a cinema session (`POST /creative/films/:id/cinema-sessions`). Sessions are tied to the couple and film; privacy checks ensure a spouse cannot open a session for a private film, and unrelated accounts cannot access the couple.
- Playback actions (`join`, `ready`, `play`, `pause`, `seek`, `heartbeat`, `disconnect`, `reconnect`, `end`) update session metadata. `PATCH` route stores status, position, playing flag, rate, host heartbeat and ended state; it publishes a realtime ID/status event.
- The mobile screen polls the session every 1.5 s while active, derives the live position from the server anchor (`positionMs + elapsed × rate`) and seeks/pauses through the API. The storyboard visual is rendered locally from the film timeline at the derived position, so no video bytes travel through REST/realtime.
- Voluntary reactions (heart, smile, tear, surprise at a timestamp) are stored in session metadata and shown gently; they are not read receipts and never required.
- Users can link an existing memory to the session as the “cinema night” memory (`POST .../save-memory` after server-side memory authorization).
- Unlinking a couple ends active sessions and cancels future access (`dissolveCreativeStatements`).

## Tests

API tests cover session creation, spy-proof privacy for unrelated couples/private films, playback transitions, reaction insertion, saving an accessible memory and rejections for inaccessible memories. Pure engine helpers are tested in the creative package.

## Limitations and honesty

- **No synchronized video playback**: because native MP4 film rendering is unavailable, the shared experience is a synchronized storyboard/timeline preview, not a streamed or co-played video file.
- Transport is polling + realtime events rather than a dedicated Durable Object session; latency depends on polling interval/network. Host-timeout recovery helpers exist in the engine but a full reconnect UI flow is not device-tested.
- No voice/video call, chat or live cursor is part of Virtual Cinema.
