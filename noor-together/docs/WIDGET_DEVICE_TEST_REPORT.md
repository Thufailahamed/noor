# Widget device test report (Phase 9)

**Scope honestly stated:** one iOS **simulator** run. No physical iPhone, no Android emulator or
device, no iPad, no StandBy, no lock screen. Everything below was observed, not inferred.

## Environment

| Item | Value |
|---|---|
| Device | iPhone 17 Pro simulator, iOS 26.5 (Xcode simulator runtime) |
| Build | Release configuration, simulator SDK, bundled JS (no Metro) |
| API | Local Workers dev server (`wrangler dev`, port 8791), local D1 with migration 0027 applied |
| Accounts | Two local test accounts created by `scripts/seed-widget-demo.mjs` (`@example.test`, local only) |
| Android | `:app:assembleDebug` built (arm64-v8a, ~99 MB debug APK). **Not installed or run anywhere** (no AVD on this machine). |

## Results

| # | Check | Result |
|---|---|---|
| 1 | Extension embedded in app (`PlugIns/NoorWidgetExtension.appex`) | ✅ 3.7 MB on disk (Release, simulator) |
| 2 | System widget gallery lists NOOR Together | ✅ 19 pages (7 kinds × supported sizes) |
| 3 | Our Pet small/medium render real pet, pose, environment | ✅ ([ios-home-prayer-pet.png](widget-screenshots/ios-home-prayer-pet.png)) |
| 4 | Pet **Feed** button runs the App Intent in place | ✅ pose changed to eating; D1 `widget_action_receipts` row `pet.care` succeeded; credential `last_used_at` set; pending queue `[]` ([ios-pet-after-feed.png](widget-screenshots/ios-pet-after-feed.png)) |
| 5 | Love Notes shows "From Aisha" + excerpt when the viewer allowed it | ✅ ([ios-love-notes-medium.png](widget-screenshots/ios-love-notes-medium.png)) |
| 6 | Turning **Love notes** off in Privacy Center removes the excerpt from device storage | ✅ snapshot became `privacy: neutral`, `excerpt: null`, note text absent from `snapshots.json` |
| 7 | Love Canvas renders the spouse's stroke drawing | ✅ ([ios-love-canvas-small.png](widget-screenshots/ios-love-canvas-small.png)) |
| 8 | Together Since matches the app (7y 9m 5d / 2,837 days) | ✅ ([ios-together-since-small.png](widget-screenshots/ios-together-since-small.png)) |
| 9 | Thinking of You shows 4 gestures | ✅ render only — **tap not exercised** |
| 10 | Prayer Times: next prayer, countdown, full day, Dubai settings | ✅ Asr 15:17 + six times ([ios-home-prayer-pet.png](widget-screenshots/ios-home-prayer-pet.png)) |
| 11 | Our Tasks lists shared tasks with open count | ✅ gallery preview ([ios-our-tasks-medium.png](widget-screenshots/ios-our-tasks-medium.png)) — **tick from home screen not exercised** |
| 12 | Deep link `noortogether://w/widgets/gallery` opens Gallery | ✅ (after fix, below) |
| 13 | Crafted link `noortogether://w/settings/delete-account` | ✅ rejected, lands on Home |
| 14 | Sign-out wipes App Group (`snapshots.json`, `pending-actions.json`, credential) | ✅ directory empty after sign-out; D1 shows no live widget credential tied to a live session |
| 15 | Widgets after sign-out | ✅ neutral "NOOR Together — Open the app…" card, no names or content ([ios-signed-out.png](widget-screenshots/ios-signed-out.png)) |
| 16 | Sign back in restores widgets | ✅ pet + prayer repopulated from server truth |
| 17 | Privacy Center screen | ✅ ([ios-privacy-center.png](widget-screenshots/ios-privacy-center.png)) |

## Defects found on device and fixed in this pass

1. **"Misty" name capsule clipped at the rounded corner** (pet widget disables content margins).
   Fixed: overlay now carries its own 12 pt margin; backdrop no longer uses negative padding.
2. **Signed-out pet widget text ran off the edge** (same cause). Fixed: status view padded 16 pt.
3. **Widget deep link left an "Unmatched Route" screen under the target** — expo-router also
   resolved `noortogether://w/...`. Fixed: new route `app/w/[...path].tsx` re-parses the link through
   `routeFromWidgetLink` + `safeRoute` and redirects; the duplicate root-layout handler was removed.
4. **Gallery showed "Available with Plus"** — the `widgets` feature carried the `widgets.premium`
   entitlement, implying widgets are paid. Fixed: entitlement removed from the feature; premium
   applies only to premium themes in the Studio. Prayer Times stays free.

## Not tested (open)

- Any Android run; Glance rendering, `BoundaryWorker`, Keystore credential, configure activity.
- Physical iPhone: keychain path (simulator uses a file fallback), real WidgetKit budget, background refresh.
- Offline action queue on device (unit-tested server-side only).
- Two-device sync latency between spouses' home screens.
- Dark mode, Dynamic Type, VoiceOver/TalkBack, RTL, large sizes of every kind.
- Account switch, unlink, deletion and session expiry wipes (only sign-out was exercised on device; the others share the code path and are covered by API tests).
