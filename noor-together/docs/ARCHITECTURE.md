# Architecture

## Layout

```
noor-together/
  apps/mobile        Expo (React Native) app, Expo Router
  apps/admin         Next.js dashboard
  services/api       Cloudflare Worker (Hono). The only deployed service
  services/realtime  CoupleChannel Durable Object (library)
  services/notifications     in-app notifications and push delivery (library)
  services/background-jobs   daily housekeeping (library)
  database           D1 migrations, seed, migration tests
  packages           types, validation, api-client, design-tokens, ui, localization, content, shared-utils
  scripts            documentation generator
  docs
```

The three libraries under `services/` run inside the API Worker: one deployment, separate code.

## Relationship to the rest of the repository

NOOR Together is part of the same pnpm workspace and follows the same stack and auth scheme as NOOR Quran. It has its own Worker, D1 database, R2 bucket, queue, app identifiers (`app.noor.together`) and configuration. It reads and writes nothing belonging to other apps. Auth code was copied, not imported, so the two deploy independently.

## Request flow

Mobile or admin → typed client → Worker: request id and log → security headers and CORS → size limit → rate limit → session → couple membership (derived from the session) → entitlement → validation (zod, shared with the client) → D1 / R2 / Durable Object / Queue.

## Mobile

- **Routing:** Expo Router. `Stack.Protected` guards signed-out, signed-in, onboarded and development-only routes. Module screens share one dynamic route, `app/[module]/[screen].tsx`, driven by `src/features/manifest.ts` (feature, couple requirement, live or preview).
- **State:** TanStack Query for server data, Zustand for session, presence and pending invitation code.
- **Tokens:** SecureStore. The client refreshes once even when requests fail together.
- **Scene:** `SceneModel` and `SceneRenderer` in `packages/types` separate state from drawing. The living room uses native sprite crops with SVG overlays. See [shared home](VIRTUAL_HOME_ARCHITECTURE.md).
- **Deep links:** `noortogether://join?code=…`. Notification routes pass through an allow list.

## Phase 4 connection platform

Daily connection modules live in `services/api/src/routes/{connect,question-library,moods,letters,interactions,journeys,rituals,preferences,messaging,history,admin-content}.ts` with shared helpers in `lib/connection.ts` and `lib/recommend.ts`. Mobile screens live in `apps/mobile/src/features/connect/` registered through the same dynamic route and manifest. Original SVG artwork lives in `packages/ui/src/connection-art.tsx`. See [DAILY_CONNECTION_ARCHITECTURE.md](DAILY_CONNECTION_ARCHITECTURE.md).

## Decisions

| Decision | Reason |
|---|---|
| Raw SQL migrations, no ORM | Constraints and triggers are explicit; no extra dependency |
| Opaque sessions, not JWT | Immediate revocation on unlink, deletion and theft |
| Realtime events carry no content | Authorization always happens on the REST read |
| Unbuilt routes return 501 | Contracts exist without pretending to work |
| Skia, Rive, Lottie, KV not added | Nothing uses them yet |
