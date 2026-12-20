# Ads (Google AdMob)

Goal: steady ad revenue without making a Quran app feel like an ad app. Reach comes from many gentle slots and
from ads the reader chooses to watch, not from interruptions.

## Hard rules

- No ad of any kind on: the reader (study and mushaf), audio player, adhan, prayer times, qibla, adhkar, onboarding.
- Full screen ads only after the reader finished something (end of a review, a saved reflection), never during it.
- Nothing in the first 24 hours or first 3 app opens.
- Ads are labelled "Sponsored". A failed or empty ad takes no space.
- General audience content rating (`MaxAdContentRating.G`); not child directed.
- Consent through Google's UMP form where required; "Ad privacy options" in Settings reopens it.

## Placements

| Format | Where | Why it earns |
| --- | --- | --- |
| Native, in feed (styled as an app card, "Sponsored") | bottom of Home, Learn, Journey | Looks like the app, so it is not skipped; seen on the three most visited tabs |
| Interstitial | end of a Hifz review, after saving a reflection | Highest eCPM per view; at a natural pause |
| Rewarded | Settings, "Quiet time": one video hides ads for 2 h (stacks to 6 h) | Highest eCPM; every view is a choice, and it adds views from the readers who dislike ads most |

Pacing lives in `apps/quran/mobile/src/ads/policy.ts` (tested in `apps/quran/mobile/test/policy.test.ts`):
a full screen ad follows every 2nd natural break, at least 5 minutes apart, at most 4 a day.

Not used, on purpose: app open ads (they land on a Quran at launch), interstitials on navigation, banners over text.

## Levers to tune, in order

1. Fill and eCPM: enable mediation (Meta, AppLovin, Unity) in the AdMob console; no app change needed.
2. Banner refresh: set 60 s in the AdMob console for the banner unit.
3. `POLICY` numbers: raise `maxFullscreenPerDay` or lower `everyNthBreak` only if day 7 retention holds.
4. More surfaces with natural breaks: Khatam day complete, Ramadan day complete (call `naturalBreak()`).
5. Add a second native slot lower on Home and Learn once retention is confirmed.

Watch: day 1 and day 7 retention, sessions per user, ad impressions per DAU, rewarded opt-in rate, uninstall rate
after the first ad. Roll back a change that moves retention down more than revenue moves up.

## Setup

1. Create the app (iOS, Android) and three units (native, interstitial, rewarded) per platform in AdMob.
2. In AdMob, Privacy & messaging: create the GDPR message, the US states message, and the iOS IDFA explainer
   (this triggers the ATT prompt).
3. Fill `apps/quran/mobile/.env` from `.env.example`. Set `EXPO_PUBLIC_ADMOB_LIVE=1` for release builds only.
4. Rebuild the native app (`expo run:ios` / `expo run:android`); AdMob does not run in Expo Go.
5. Host `app-ads.txt` on the developer website listed in the store pages.
6. Update the privacy policy and store data safety forms: advertising id and coarse usage data go to Google.
   `docs/SECURITY.md` and the in app text say data stays on the device; that no longer holds for ads.

Development and any build without `EXPO_PUBLIC_ADMOB_LIVE=1` serve Google's test ads.
