# Creative Studio limitations and unverified areas

This file is the single honest status list for Phase 7.1. Read it alongside `PHASE_7_1_REPORT.md`.

## Not implemented or partial

1. **Playable MP4 film export**: native `NoorStudio` (AVFoundation/Media3) module is not ported/bundled in `noor-together/apps/mobile`. The Film Studio only exports JSON timeline manifests and previews storyboards; MP4 button is disabled with an explanation. The server-side MP4 job state machine and upload completion security are implemented and tested.
2. **Native device QA**: no iOS Simulator/Android emulator/physical device run was possible in this environment. Gesture editing, drag/snap, pickers, view-shot capture, audio/video playback, share sheet/download, accessibility (VoiceOver/TalkBack), Dynamic Type, RTL, tablets and reduced motion are unverified in-app.
3. **Artwork plates**: 92 new decorative assets and 635 templates have provenance and procedural preview data, but many share procedural motif/pattern renderers rather than unique hand-drawn illustrations. Original unique illustration batches remain outstanding.
4. **Raster PDFs only**: Print Studio PDFs embed device-rendered JPEG pages. Text is not selectable; no vector PDF, ICC colour management, auto crop-mark overlays or printer vendor proofing.
5. **No real-time co-editing**: collaboration is page-level locks + optimistic versions + comments, no CRDT/OT, presence or conflict merge UI.
6. **Offline sync**: local SecureStore drafts and restore dialog exist; no offline mutation queue replay, device media cache or resumable binary export uploads.
7. **Memory Room layout**: device-local only (no server persistence/sync) and 2D procedural rather than 3D/isometric integration with the existing home scene.
8. **Virtual Cinema**: synchronized storyboard/timeline preview with polled metadata, not co-played video (native MP4 absent); no dedicated Durable Object real-time session.
9. **Print export progress/limits**: page rendering on device can be slow for large books; UI waits between page captures; memory behavior on low-end devices is unmeasured.
10. **Admin UI**: implemented overview, template CRUD basics/versioning/rollback/preview, asset metadata and collections; no browser automation test and not interactively verified in a browser here. Advanced template fields are not all editable through the form.
11. **Films**: audio picker in mobile UI for narration/music/recitation is not built; film audio assets API exists. The Quran-recitation/music rule is enforced and tested server-side only (no device audio composition tested).
12. **4K export** is prepared but rejected explicitly as unsupported in this build.
13. **D1 scaling / cost**: no load testing at 1k–500k couples, no real Cloudflare billing/cost telemetry, no R2 lifecycle/backup verification in this phase.
14. **External security audit, malware scanning beyond magic bytes, E2EE** are not claimed.
15. **No external AI services, payments, voice cloning or face recognition** are implemented by design.

## Testing coverage summary

- `@noor-together/creative` 29 unit tests pass.
- API 14 files / 180 tests pass, including 6 Phase 7.1 integration tests covering templates/assets/projects/collaboration, privacy/versions, exports, print PDFs, gifts/delivery and films/cinema.
- Database 9 tests pass (migrations + seeds applied twice, 635 templates, 92 creative assets, constraints).
- Mobile 9 files / 48 tests pass (manifest/copy/navigation plus new Creative Studio registry test).
- TypeScript checks pass for creative package, types, localization, api-client, API, mobile, admin.
- Admin Next production build passes; mobile Expo export succeeds (iOS and Android Hermes bundles 9.4 MB each).
- Not covered: automated UI rendering tests (no React Native Testing Library harness for these screens), native captures/encoders, browser admin interactions.
