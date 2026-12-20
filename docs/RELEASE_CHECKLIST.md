# Release checklist (App Store & Play Store)

NOOR `apps/quran/mobile` (`app.alnoor.mobile` / `app.noor.muslim`) is prepared for a 1.0.0 release from this repository.
This checklist separates the engineering work that is complete in the repository from the items that need the
owner's accounts, credentials and human review.

## Included in this release build

- Quran reader (study and mushaf), translations, tafsir, hadith and Q&A, recitation, hifz, khatam, Ramadan,
  reflections, search, share cards, circles, prayer times/adhan/qibla, duas/adhkar, tasbih, 99 names, fasting,
  analytics, accounts and sync.
- **Islamic habit tracking** (new): 150+ title-only habit suggestions across 16 categories, custom habits,
  daily/weekly/monthly schedules, target counts, gentle local reminders, 30-day history, consistency and streaks,
  persisted on device and merged through the existing three-way account progress sync (`habit` and `habitdays`
  progress records).
- **Account data export**: signed-in readers can share a JSON copy of their account data from Account → Export my
  data (uses `GET /api/v1/auth/me/export`).
- Release configuration: version `1.0.0`, iOS build number `1`, Android version code `1`, iOS
  `ITSAppUsesNonExemptEncryption=false`, conditional Android upload-keystore signing, and
  `SYSTEM_ALERT_WINDOW` removed from the release manifest.

## 1. Build and test before every store submission

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm --filter @noor/mobile build   # production JS bundles for iOS and Android
```

If the global `pnpm` shim is broken on the build machine, use `corepack pnpm` or run `corepack enable`.

## 2. Environment for a store build

Store binaries must be built with production values, not the local simulator `.env` (`localhost:8788`, RevenueCat
`test_` keys, AdMob test ads). Set these in the build environment or a release `.env`:

| Variable | Release value |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | `https://noor-api-production.thufailahamed627.workers.dev` (or the final production Worker origin) |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | RevenueCat **production** public SDK keys (release builds refuse `test_` keys) |
| `EXPO_PUBLIC_ADMOB_LIVE` | `1` (after the AdMob app and ad units exist) |
| `EXPO_PUBLIC_ADMOB_*` | Real iOS and Android AdMob app IDs and unit IDs |
| `EXPO_PUBLIC_PRIVACY_URL` | Public HTTPS privacy policy |
| `EXPO_PUBLIC_BILLING_TERMS_URL` | Public HTTPS terms of use |
| `EXPO_PUBLIC_SITE_URL` | `https://alnoor.dev` |
| `EXPO_PUBLIC_IOS_STORE_URL` / `EXPO_PUBLIC_ANDROID_STORE_URL` | Published store listings for share links |

The Worker must have the migrations applied (including analytics and progress), Quran Foundation production
credentials, and the RevenueCat webhook configured. **Redeploy the Worker from this tree before shipping the app:**
the shared validation package now accepts the `habit` and `habitdays` progress kinds, and the currently deployed
Worker will reject them until it is redeployed. See [Deployment](DEPLOYMENT.md) and [Subscriptions](SUBSCRIPTIONS.md).

## 3. iOS archive

1. Open `apps/quran/mobile/ios/NOOR.xcworkspace` in Xcode and select the `NOOR` scheme.
2. Set the team and a distribution provisioning profile for bundle ID `app.alnoor.mobile` (or use
   `expo run:ios --configuration Release` after `pod install` with `LANG=en_US.UTF-8`).
3. Archive (Product → Archive), validate, and upload to App Store Connect.
4. In App Store Connect:
   - Create the app record for `app.alnoor.mobile`, version 1.0.0, build 1.
   - Complete the App Privacy questionnaire (account data, reading activity, purchases, advertising).
   - Provide the public privacy policy and terms URLs.
   - Add screenshots for the required iPhone/iPad sizes and the store description/keywords.
   - Declare uses of non-exempt encryption as **No** (matches `ITSAppUsesNonExemptEncryption=false`; the app
     only uses standard OS/HTTPS cryptography).
   - Complete age rating and in-app purchase product setup (`app.alnoor.mobile.premium.monthly` / `.yearly`).

## 4. Android App Bundle

Generate an upload keystore once (keep it outside the repository and backed up):

```bash
keytool -genkeypair -v -keystore noor-upload.jks -alias noor-upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

Build the signed bundle:

```bash
cd apps/quran/mobile/android
NOOR_RELEASE_STORE_FILE=/absolute/path/noor-upload.jks \
NOOR_RELEASE_STORE_PASSWORD='…' \
NOOR_RELEASE_KEY_ALIAS=noor-upload \
NOOR_RELEASE_KEY_PASSWORD='…' \
./gradlew bundleRelease
```

The bundle is written to `apps/quran/mobile/android/app/build/outputs/bundle/release/app-release.aab`. Without the
`NOOR_RELEASE_*` values the release build falls back to the debug key; a debug-signed bundle must not be uploaded
to Play. In Play Console:

- Create the app for package `app.noor.muslim`, upload the AAB to internal testing first.
- Enroll in Play App Signing and confirm the upload key SHA-256 matches the RevenueCat/AdMob/Firebase entries.
- Fill the Data safety form (account data, app activity, purchases), privacy policy URL, content rating and
  target audience.
- Complete the subscriptions setup (`noor_premium` monthly/yearly base plans) and link it to RevenueCat.

## 5. Owner inputs still required before submission

These cannot be completed from code alone:

- Apple Developer Program and Google Play Console accounts, store listings, screenshots and signing keys.
- Production RevenueCat keys/products/webhook, live AdMob IDs, and production Worker secrets.
- Public privacy policy and terms hosting (the marketing site under `apps/quran/site` is ready to deploy).
- Written confirmation of commercial/redistribution rights for the bundled translations and recitations, per
  `docs/IMPLEMENTATION_PLAN.md`.
- Qualified scholarly review of the Quran rendering (Amiri Quran / Indo-Pak pages), adhkar wording, and the
  habit-library titles. The habit titles intentionally carry no virtues, rulings or hadith claims and are labelled
  in-app as awaiting review until approved.
- Device QA on physical iPhone and Android hardware: notifications (including habit reminders), adhan audio,
  background audio, compass, RTL Arabic layout, VoiceOver/TalkBack, purchases and offline cold launch.
- **Optional follow-ups not part of this build:** email verification/password reset (needs a transactional email
  provider; the API returns `501` until configured), crash/error monitoring service, and push notifications.
  AI Study was removed from the working tree before this release; the remaining screens rely only on verified
  tafsir/hadith content.

## 6. Post-submission smoke test

After installing the store build: complete onboarding, open a surah, create a habit from the library and tick it
on Journey, set a habit reminder, open Account and use Export my data, sign in and run Sync now, then confirm the
habit and its log survive on a second device.
