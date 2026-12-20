# Home verification

From noor-together run the following with Node 24 and installed workspace dependencies.

    node scripts/check-assets.mjs
    node --test database/test/*.mjs
    (cd services/api && node_modules/.bin/vitest run)
    (cd apps/mobile && node_modules/.bin/vitest run)
    (cd apps/mobile && node_modules/.bin/expo export --platform ios --platform android --output-dir dist)
    (cd apps/admin && node_modules/.bin/next build --webpack)

The Worker pool needs loopback sockets. Apply migrations to local D1 and launch the Worker and mobile client as in DEVELOPMENT_SETUP.md. Pair test accounts and keep a third account separate. Verify a first read, simultaneous saves, identical retry, changed retry, socket reconnect, stale draft, offline save, return to inventory and unpair. Confirm the outsider sees only their own space. For admin use a local content editor to draft, inspect, publish and retire an image. Check that ownership does not change.

Manual release checks still needed include two concurrently active native editors, VoiceOver and TalkBack, large text, real Android rendering, gesture cancellation, disconnect during save, dark mode, avatar privacy and memory pressure. Compare against the simulator captures in screenshots/ using the same clock override and layout.
