# Lulu · sheep reference build

## Scope and implementation plan

The December 15 build targets the existing Expo 58 and React Native 0.88 app in this directory. The single new character is Lulu. Existing light mode remains available. Choosing no character removes the scene while retaining the activity tools. New profiles start with Lulu in a jade scarf. Older profiles keep their chosen name, including the old default, because the old store never distinguished a custom name from the default.

The audit found Expo Router tabs, Nunito and Cormorant design tokens, Reanimated view art, local prayer windows and Hijri settings, a daily journey, habit and Salah logs, Expo notifications, bundled hash-checked Tanzil data, a shared recitation player, RevenueCat, and a SQLite-backed Zustand companion store. Account sync and AI Study use the existing Worker. Its explanation route is tied to tafsir, and its database configuration still contains placeholders. There was no general chat service, reviewed academy, character CMS or mobile speech module.

1. Retain the existing navigation, service and data boundaries. Replace the primary sheep view, retaining the previous native view as a low-cost fallback.
2. Build, inspect and revise an original rig in Blender. Ship the active stage as one offline bundle. Verify geometry, attachments, poses and gestures.
3. Connect the scene to speech, prayer times, reading, learning and opt-in preferences. Keep routine decisions local and use explicit actions to open existing tools.
4. Verify migration, interaction and native packaging. Record remaining release work below.

## Reproduce the assets

Run from the companion root with Blender 5.2, Node 24 and Chrome installed.

```sh
cd studio
npm ci --workspaces=false
/Applications/Blender.app/Contents/MacOS/Blender -b -t 4 --python-exit-code 1 -P lulu.py
node build.mjs
node check.mjs
node inspect.mjs
node demo-check.mjs
```

The Blender command **regenerates Lulu.blend**. Save hand edits separately first. To use a hand-edited rig, export it to studio/raw.glb with Y up and the active color attribute enabled, skip the Blender script and run the build. The working GLB and test harness are ignored. The builder emits assets/lulu/lulu.glb, assets/lulu/stage.txt and a portable interactive dist/Lulu.html. The app only needs stage.txt and the garden loading background. The full rig is never imported by Metro as executable app code. Raw preview frames land in /tmp. The selected thumbnail is assets/lulu/preview.png.

### Rig and rendering

Lulu uses a rigid transform hierarchy with procedural clips in studio/motion.js. Spine carries Neck, Tail and Scarf. Neck carries Forelock, Cap, Flower, ears, eyes, eyelids, brows and jaw. Each leg pivots separately at the root. The Blender file contains the original model, materials, vertex occlusion and joints. It does not include a skinned armature or baked action tracks. The mobile GLB uses meshopt compression. A procedural grain texture, contact shadow, hemisphere and directional lights complement the baked shading.

Three.js runs inside Expo's existing native DOM view with a self-contained document. There is no CDN dependency. The Expo modules JS bridge is left disabled. Only scene options, event names and speech boundary information cross the view boundary. No AI result supplies JavaScript. The stage unmounts on navigation blur or backgrounding. The renderer limits pixel density, falls back to 30 Hz and single device pixels when the initial frame sample is slow, and skips unchanged frames in reduced motion. World also offers 2D. A timeout or renderer failure selects the native fallback. Real device GPU, battery and thermal behavior need profiling.

Single tap greets, double tap hops, hold stretches, slow strokes relax, swipe runs and pinch zooms. In World and selection preview drag rotates. Tap the lantern and flowers. Enable the reflection journal in World to open a hinged book and follow the optional link. World changes save immediately. Trips use persisted deadlines and guaranteed unlocks. A completed trip stays claimable until collected. Levels count distinct trip gifts. Worship is never required to keep a character well.

### Provenance

Lulu, her rig, procedural materials, journal and motion logic were created here. The two background plates, garden.jpg and places.jpg, were generated for this project with OpenAI image generation and encoded as JPEG. They are 2D scenery, with the 3D lamb rendered independently. No third-party character art or voice recordings were imported. Three.js and meshoptimizer are MIT licensed. Notices accompany the bundle. Quran text remains in the existing shared package with the original attribution and integrity checks.

## Services and data

The SQLite store keeps the prior storage key. New settings, adventure state, review intervals and inventory are validated on hydration. Session turns are capped at 20 and stay in memory. Only the name and preferred duration in Memory are opt-in. Disabling memory stops use of those preferences. Forget deletes them. The system share dialog only opens at user request. Existing activity logs remain separate from companion memory.

Rebuild native apps after adding modules/lulu. Microphone access is requested on use. Recognition requires device support, an installed language and Android 12 or later on Android. Speech output uses system voices. Word boundaries animate the jaw when the speech engine provides them. There is no phoneme stream. Stop, navigation, backgrounding and recitation interrupt companion audio. Only local companion templates are spoken. Audio practice delegates to the existing reciter player.

The optional Worker entry is configuration/worker.mjs. It imports the existing API and registers the companion route before route mounting. Set real companion D1, KV and R2 bindings, existing auth and entitlement data, the server secret ANTHROPIC_API_KEY, server variable COMPANION_MODEL and mobile EXPO_PUBLIC_API_URL before enabling the classifier. The app does not include API keys. Manage feature settings with the existing Cloudflare KV dashboard under CACHE, key companion:features:v1. The JSON record defaults to the following values.

```json
{"stage":true,"voice":true,"classifier":false}
```

The app fetches flags once per process and uses offline defaults if unavailable. Setting stage false selects native fallback on the next successful launch. The optional signed-in classifier is only offered for unmatched questions after explicit consent and uses one existing AI question credit, refunded on failure. Only the current question is sent. Valid output consists of a topic and nullable second topic. All display text and actions come from local code. No tool call writes progress or completes worship. The existing AI Study flow handles tafsir separately.

### Content boundary

The shared adhkar source explicitly labels Sunnah entries as awaiting scholarly review. The companion's collection screens allow validated Quran ranges, omit draft commentary, use one reading per card and link to the original text. Source-only collections still awaiting approval are hidden from the list. This does not certify the inherited app's other religious material. The local revision schema checks authorship and sourcing fields. Review and publication still require qualified human review. The practice screen exercises names, order and recorded recitation, using existing verified metadata. It does not invent teachings.

## Release work

- Device QA for speech permissions, Arabic voices, interrupting speech, RTL, VoiceOver and TalkBack, background transitions, offline cold launch, older GPU behavior, sustained frame rate, memory, notifications and billing. No store submission or server deployment.
- Broader curriculum, scholar-reviewed explanations and hadith, and an editorial workflow. Free-form AI conversation, streaming, prerecorded voices, phoneme sync and account-based companion sync are outside this build.
- Additional movable furnishings, advanced room editing, live seasonal catalogs, shop products and full catalog administration are pending. The existing subscription code was left intact.
- Art direction and physical-device validation before calling this production-ready. The other five characters are deferred by request.

## Administration

There was no existing companion dashboard. A restricted panel at the end of World uses the existing session and private Worker configuration. Apply the shared migrations and then configuration/companion.sql on the **companion** database. Configure COMPANION_ADMINS and COMPANION_REVIEWERS as comma-separated lists of authorized account IDs on the Worker. Both roles default to empty. Admins can change feature switches with a confirmation and an audit entry. Only designated reviewers can accept or withdraw a queued revision. Populate the queue from trusted editorial tooling with an editor ID, version, category, source and a JSON object containing the original text, translation, grading and relevant scholarly notes. Changes to the source or text require a new revision. The panel handles up to 20 pending drafts at a time. An editorial decision does not publish material to mobile clients. No drafts were seeded. Run python3 scripts/check-review.py to exercise the schema in memory.

## Verification on December 15, 2026

- TypeScript and ESLint passed. Vitest passed 90 tests across 11 files. The SQLite migration check passed against the inherited schema. A local Wrangler smoke test read the default flags and confirmed sign-in was required for all four protected routes. Wrangler dry-run packaging succeeded. No live model call or remote deployment was made.
- Expo exported both production JS bundles. The ARM64 Android debug APK built with Gradle. No Android device was attached. The iOS Release simulator target built and was installed on iPhone 17, iOS 26.5. Home, Companion, World, Journey and Surah practice were inspected. The saved name and prior activity were retained. Initial loading showed the garden before the model appeared. The simulator clip is dist/Practice.mp4. Its 673 recorded frames in 11.7 seconds reflect the capture rate, not a physical device benchmark.
- The independent renderer harness checked priority interruption, speech-boundary mouth motion, single and double taps, long press, flowers, lantern, journal, rotating, outfit and environment changes. Reviewed rendered front, rear, side, night and accessory views. The second art pass removed an open scarf seam, exposed the brows, and removed eye shadows from the closed-eye pose.
- Running node benchmark.mjs in studio measured 60, 60, 56 and 60 FPS in Auto and 32, 30, 30 and 30 FPS in Low on Chrome using Apple M5 Metal, at 375 × 340 logical pixels and device scale 2. World has a local frame counter for further testing. No frame telemetry leaves the device.
- Rebuild dist/Lulu.html with the studio commands if an Expo export clears dist. The portable preview exercises the renderer only. The mobile app contains the journey, chat and learning tools.
