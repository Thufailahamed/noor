# NOOR Immersive

The Quran tab, Surah reader and recitation bar open Immersive inside the existing Expo app. The player uses the same chapter audio instance as the reader and mini player. Hifz hands off audio focus before playing its separate, provider-issued ayah recordings.

## Playback and content

- Arabic is read verbatim from the bundled Tanzil text. Translation packs use the existing verified QuranEnc download and attribution path. An untimed recording plays with the chapter name and an unavailable-timings message. Bounded passages require verified ayah timings.
- Provider word segments are usable only when their ranges fit the corresponding ayah and the provider's written word sequence aligns exactly with the canonical on-screen text. Otherwise the player uses ayah-level synchronization. Repeated word positions remain in playback order.
- The player offers Full Surah, Discover, Reflection, Focus, and Sleep. Discover follows Quran order and plays a complete ayah at a time. The reflection sheet opens the existing Tafsir and notes screens and shows context or related passages where available from reviewed mappings. Sleep dims the screen while focused and restores system brightness on exit.
- Journeys play complete user-selected passages. Optional duration is estimated from the selected recording's verified timings at the current speed. An over-target first passage still plays in full. Saved journeys retain a local checkpoint, with the exact seek position used only for the same reciter.
- Listening positions remain on the device. The reader can clear them in Listening history. The appearance and presets screen can explicitly save or load appearance, favorites and presets to the signed-in account. History, notes and search text are excluded from that payload.
- Offline recitation uses the app's shared private audio downloads and Content Sync. New downloads verify the HTTP transfer length when it is available and compute a local SHA-256 digest. Resume is available for paused transfers while the app process is alive. Interrupted temporary files are removed at the next launch. Wi-Fi-only applies to scheduled download starts and resumes. A configured storage cap covers saved chapter audio and downloaded visual themes.

## D1, R2 and editorial release

Apply the Immersive D1 migrations before deploying the Worker. The migrations are additive. The app keeps its bundled catalogue if the network catalogue is unavailable.

Set `API_URL` in the Next admin environment to the Worker origin. Add the admin site origin to the Worker's existing `ALLOWED_ORIGINS` setting. Assign existing active NOOR account IDs through `IMMERSIVE_EDITOR_IDS` and `IMMERSIVE_REVIEWER_IDS`. Both are comma-separated Worker variables. Reviewers can record license evidence, approve content, and publish or archive after approval. Keep reviewer access limited to authorized personnel with access to qualified scholarly review. State transitions are audited. Staff can publish from the dashboard without a new app build.

1. Verify commercial and redistribution rights before registering a license. Keep a source link or grant reference, creator, acquisition date and required attribution. A Studio grant requires evidence specific to end-user social video.
2. Upload a poster and optional MP4 loops to the private R2 `MEDIA` binding in the `immersive/<theme>/<file>` namespace. Use immutable object keys. Strip every audio stream from MP4 files and check the result with `ffprobe`. Set R2 custom metadata `sha256` to the checksum of the uploaded bytes and `silent=true` for inspected silent video. Enter the exact size and checksum in the theme draft. The Worker checks both on serving.
3. Create drafts, submit them for review, record approval, and publish. A theme requires a poster and verified rights for every published asset. Free posters and loops support byte ranges and edge caching. A premium loop always checks the account against a live premium subscription. The mobile app falls back to a static poster and releases video surfaces when blurred.
4. Optionally load `database/seeds/immersive-review.sql` into a staging D1 database to create the initial topic drafts. Each passage still needs contextual and scholarly review. The Worker only exposes topics in the published state with recorded review evidence. The topic editor accepts an ID, title, `en` or `ar` language, and ordered `{ surah, from, to }` references.

The gated endpoints live under `/api/v1/immersive`. The editor links to the Worker under `/editor`. No reviewed topic, recitation export grant, translation export grant, or external visual asset is seeded by the migrations.

## Discovery and AI

Literal lookup searches the downloaded Quran and selected translation locally. For opted-in Premium discovery, the Worker sends the entered request and the names of published topics to the existing model provider. The model can return only IDs from that set. The Worker discards unrecognized IDs, and the app reads the approved references and verified verses locally. Existing Tafsir and AI Study screens provide commentary and source attribution. Update the deployed privacy notice to describe this optional input and processor before enabling it.

## Studio

Studio renders on-device with AVFoundation on iOS and AndroidX Media3 Transformer on Android. It captures Arabic text directly from the existing native rendering stack at each verified verse boundary and composes it with the approved, original recitation. It produces an MP4 with H.264 video and the recitation audio, supports 9:16, 1:1 and 16:9 at 720p, and offers 1080p to Premium readers. The system share sheet handles installed social and messaging apps. Each export is capped to 30 ayahs and three minutes for memory and device encoder limits.

Provision Studio permissions in the editor after rights review. A recitation grant records `kind: "recitation"`, `reciter`, `surah`, `bytes`, `sha256`, and `licenseId`. A translation grant records `kind: "translation"`, `translationKey`, exact pack `sha256`, and `licenseId`. A different recording or updated translation fails closed. The reciter, Tanzil, Quran Foundation, and any additional required credits are rendered into the clip. Check that the permission covers the chosen recording, translations, and backgrounds before approving.

The Quran Foundation developer terms allow credited end-user social-media videos subject to applicable content rights. Pack or recording downloads and secondary distribution have separate terms. Do not seed grants based solely on a stream being playable. [Quran Foundation Developer Terms](https://api-docs.quran.foundation/legal/developer-terms/#22-quran-foundation-content-license)

## Validation

Run workspace type checking, lint, unit tests, and `pnpm db:check`. Build a fresh native binary for each platform because Studio, video, device connectivity and screen dimming use native modules. In a staged build verify a chapter transition, reciter switch, pause/resume from lock screen, interruption and offline mode, long Arabic verses with a translation, depth of theme catalogue scrolling, and a licensed Studio export and cancellation on each device class.

The AVFoundation renderer has a portable host smoke test that creates an MP4 from synthetic audio and colored images, checks its tracks, duration and dimensions, and cancels a second job:

```sh
xcrun swiftc -swift-version 5 \
  apps/quran/mobile/modules/noor-studio/ios/StudioExport.swift \
  apps/quran/mobile/scripts/verify-studio-ios.swift -o /tmp/noor-studio-native-test
/tmp/noor-studio-native-test
```

Bundled scenery and exact ImageGen prompts are in `apps/quran/mobile/assets/immersive/licenses.json`. The Noto Naskh Arabic font is bundled under SIL OFL 1.1 and checked against every code point in the verified Tanzil dataset. [Noto Arabic upstream](https://notofonts.github.io/arabic/)

## Verification in this workspace

- Android ARM64 debug built and ran on an Android emulator. The shared player continued the exact same cached chapter session across Immersive and the reader. A two-ayah queue stopped at its verified boundary, and the verified translation rendered with its credit.
- The native Android renderer produced an H.264/AAC MP4 whose decoded frames had the expected portrait dimensions and changes at the intended timestamps. Cancelling a second export removed its partial output. The host AVFoundation renderer smoke test verified equivalent tracks, dimensions, timing, and cancellation.
- The emulator lacked outside DNS for the recitation CDN. The playback test used the provider's original chapter audio and matching Content Sync data in private app storage. This also exposed a mismatch between provider-reported audio size and CDN bytes. Download integrity uses transfer length and a local digest. Studio grants still require the exact approved source hash.
- Production release requires qualified review of the initial topic drafts, verified rights for each enabled Studio source, and a device acceptance pass for paid purchases, interruptions, and sustained rendering.
