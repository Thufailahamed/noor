# Building the native widgets with Expo

Widgets need a development or store build. Expo Go cannot load them; the JS bridge then reports `supported: false`.

```bash
pnpm --filter @noor-together/mobile exec expo prebuild --platform ios --no-install
cd apps/mobile/ios && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 pod install
```

```bash
cd apps/mobile/android && ./gradlew :app:assembleDebug
```

Requirements: Xcode 26+, an Apple team with the App Group `group.app.noor.together` registered for both
`app.noor.together` and `app.noor.together.widgets`; JDK 17 and the Android SDK (set `ANDROID_HOME`).

Signing: EAS Build must know about the extension. Add it under `extra.eas.build.experimental.ios.appExtensions`
(target `NoorWidgetExtension`, bundle id `app.noor.together.widgets`, entitlements from the generated file).
This was not exercised in this phase.

Regenerating art: `python3 scripts/build-widget-art.py` (in-house sprite sheets only; no generative images).
