# Living Earth verification • 20 December 2026

[Renderer guide](PHASE_2_RENDERER.md) · [Asset sources and permissions](../../apps/quran/mobile/assets/wave/CREDITS.md)

## Delivered

The existing Wave tab now owns a native GPU globe with real solar time, separate cloud and city imagery, atmospheric limb shading, seven parameterized themes, camera gestures, full-screen viewing, city search, region details and a still mode. The settings and gallery reuse the existing Wave store and subscription checks. No new location request or production worship activity was added. The renderer consumes geographic inputs separately from the local prayer engine.

[Wave home](screenshots/home.png) · [Immersive](screenshots/immersive.png) · [Zoomed](screenshots/zoom.png) · [Region sheet](screenshots/region.png)

The screenshots are iPhone 17 Pro simulator captures from development runs. The lighting depends on UTC. The optional preview scenes use development data only.

## Changes

* At root, pnpm-lock.yaml records Expo GL, Battery and Device for apps/quran/mobile/package.json. iOS pods were refreshed in the existing native workspace. Android uses Expo autolinking.
* Under apps/quran/mobile, src/wave/globe/{earth,scene,layers,geo,sun,camera,places,quality,gestures,assets}.ts and {surface,storage}.tsx implement the renderer. The host and data contracts are in index.tsx and contract.ts. The existing clip is no longer imported by the active renderer.
* src/wave/{flags,store,types}.ts, src/i18n-wave.ts, app/(tabs)/wave.tsx, app/wave/settings/index.tsx, and app/wave/themes.tsx connect the controls and existing data. src/wave/dev/inspector.tsx provides development inspection.
* scripts/wave-textures.py, assets/wave/maps.json, nine map JPEGs and CREDITS.md cover the 8,048,595 bytes of bundled map imagery. test/earth.test.ts verifies the numerical and layer contracts. docs/wave contains the integration, design and verification notes.

## Build and regression evidence

* iOS simulator Debug compiled with Xcode and CocoaPods. Android arm64-v8a Debug assembled with Gradle. Both platforms exported Hermes production bundles. The release checker found Wave present and the development fixture sentinel absent on both platforms.
* All eight workspace build scripts ran, including three mobile exports and local worker dry runs. There was no deployment.
* The workspace test pass covered 1,064 tests across 15 Vitest runs. Subsequent expansion to all 115 city points plus additional solar and camera cases brought the mobile suite to 266 passing tests in 14 files. Mobile typecheck and ESLint passed.
* Root lint reported 912 errors in noor-together. Recursive typecheck stopped in @noor-together/content on missing crypto and TextEncoder declarations from creative and memories. These other projects were left untouched.
* Regression evidence includes simulator startup, tab navigation and the existing automated Quran content, lifestyle, progress, policy, subscription rules, reminders, social, API and Wave tests. Manual playback, offline reader use, account sign-in, bookmark workflows, scheduled delivery, real purchases and user-data upgrades on an installed production build remain unverified.

## Measurements

An isolated Chrome WebGL2 run used SwiftShader, a 600 × 600 buffer, the same scene code and a synchronous single-pixel readback. Each row used 40 rotating base frames and 40 overlay frames. The overlay input combined 5,000 aggregate records into four regional markers, three arcs and one sample band. First-frame timings include decoding from in-memory JPEG data and program setup. All times are milliseconds. This is a development workload comparison. It cannot establish native phone frame rates.

| Tier | Decode | Setup | First frame | Base mean | Base p95 | Overlay mean | Overlay p95 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Low | 8.4 | 48.4 | 210.2 | 7.6 | 8.5 | 11.7 | 12.3 |
| Balanced | 27.0 | 39.3 | 249.9 | 15.7 | 19.9 | 20.9 | 21.5 |
| High | 109.1 | 137.2 | 488.9 | 27.6 | 39.4 | 30.7 | 38.5 |

Readback time varied with competing builds. Reusing a context across tiers uncovered stale vertex attribute state. The release path now disables the used attributes. The subsequent three-tier run succeeded. Real-device CPU, GPU, process memory, thermal and battery traces have not been collected. No Android target was connected. Long sessions, physical pinch, landscape rotation, lock and resume, OS memory warnings, failed network downloads, and real GPU context loss need dedicated hardware checks.

## Phase 3 handoff

Phase 3 can integrate and test calculated overlays now. Validate geographic cells, time windows and religious review before enabling them. No inferred prayer boundaries, simulated worship counts or test Dua delivery are enabled in production. Release sign-off still needs physical-device validation. Remaining limitations include a fixed-light fallback, selected city anchors instead of worldwide administrative polygons, scalar-map compaction instead of ASTC/ETC blocks, synchronous native texture upload, and no thermal sensor input.

## Simulator observations

The test device was an iPhone 17 Pro simulator on iOS 26.5. Using the Wave tab, the checks covered GPU readiness, full-screen entry, horizontal drag, selection, choosing Colombo, local time and next solar events, focus, recenter, exit and opening layers. Captures were taken at different stages of the run. The app was returned to the Wave tab with its normal startup route preserved.

The direct noor:///wave URL produced an unmatched route. Use the tab for review. One simulator run during concurrent builds entered Still without an identified trigger. A subsequent app launch restored the GPU scene. Some UI automation attempts required retries, including a tap immediately after the full-screen transition and finding Recenter by accessibility label after closing the sheet. Coordinate taps worked and the final recentered screen was checked. The UI now resets readiness on entry. Verify these timings and screen-reader navigation on hardware.
