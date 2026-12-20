# Development status

Last updated 2026-12-17. A feature counts as complete only with UI, backend where needed, persistence,
permissions, error states and passing tests. Store submission steps and owner inputs are in
[RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).

## December 17, 2026 changes

- **Islamic habit tracking** is built in `apps/quran/mobile`: 150+ title-only suggestions across 16 categories, custom
  habits, daily/weekly/monthly schedules, target counts, local reminders, 30-day history, consistency and
  streaks. Stored on device in the existing SQLite-backed store, synced through the account progress endpoint
  (`habit` and `habitdays` record kinds; tested merge/validation), reachable from Journey, Home and the Habits
  screens. Library titles await qualified scholar review and are labelled in-app.
- **Account data export** screen action: signed-in users share a JSON copy of their server data from Account.
- **Release configuration**: version 1.0.0, iOS build 1 / Android version code 1, iOS encryption exemption flag,
  conditional Android upload-keystore signing, and `SYSTEM_ALERT_WINDOW` removed from the release manifest.
- Habits tests raise the mobile suite to 83 tests (12 files); workspace typecheck, lint and tests pass.

## Verified

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck` | pass |
| `pnpm test` | 161 pass (8 contrast, 96 content including journey, 25 lifestyle, 32 API in the Workers runtime). The 18 built-pack checks run only after `pnpm translations:build`. |
| `pnpm build` | API dry run, admin build, iOS and Android JavaScript bundles |
| Migration and seed on a local D1 | pass |
| iOS Release build with `xcodebuild`, run on iPhone 17 Pro simulator | onboarding, surah list, reader, bookmark, position restore after restart work |

The app's network calls are the translation list and downloads, the reciter list, recitation addresses and
sync, the audio files, tafsir, and, when signed in, the account, bookmarks and reading position.

Translations, checked by hand in the same simulator against a local API:

- Online: list, download, use, footnotes, delete, download again, update to a newer catalog version.
- API stopped: a saved translation loads after an app restart, switching editions works, and a new download
  shows an error.
- A saved file altered by one byte is hidden with a message.
- Rendered by eye: English, Urdu (right to left) and Tamil. The other editions were served with matching
  checksums but not opened in the app.

Offline was tested by stopping the API. Aeroplane mode on a physical device has not been tested.

Recitation, checked in the same simulator against a **temporary local stand-in** for Quran Foundation that
served generated tones. The stand-in was removed afterwards.

- Choose a reciter, stream, ayah highlight and scroll, next, previous, repeat one ayah, speed.
- A failed load shows a message, and retrying works.
- Download, play with both servers stopped, delete.
- A sync with no change keeps the file; a replaced recording removes it.
- Without credentials the reciter screen says recitation is not available.

Then against Quran Foundation **pre-live** (2026-12-08): reciter list, addresses and timings, Content Sync with
and without changes (reciters 6 and 7), byte-range streaming, and in the simulator streaming surah 1, ayah
highlight, download and playback with our API stopped. Chapter reciter IDs work as Content Sync resource IDs.

- Pre-live lists four reciters and serves online addresses only for surahs 1 and 2 (108 answers `404`).
- Reciter 173 has no ayah timings; it plays without ayah controls.

Then against the deployed **production** API (2026-12-08), first by HTTP.

- 114 surahs and 21 reciters. Every reciter returns an address for surah 1.
- Reciter 7: addresses and timings for surahs 1, 2, 108 and 114; a repeat sync reports no change; the audio
  host serves byte ranges.
- Sync returns all 114 surahs for 20 reciters. Reciter 173 has timings for 113 (not surah 1).
- Reciter 168 sync answered `502`. Cause: Content Sync sends `verse_number: null` (6029 of 6185 rows). The
  ayah is now read from `verse_key`. Deployed: 111 of 114 surahs have timings; 33, 36 and 101 do not.
- Reciter 168 surah 101 also answered `502` when streamed. Fixed and deployed: it plays without timings.
- Reciters 7 and 173 have the same name and style, so the app's list shows two identical entries.

Then in the simulator, a Release build pointed at production (2026-12-08), with reciter 168:

- Reciter list (21), streaming surah 1 with ayah highlight, download, and playback of the saved file after an
  app restart with highlight. The saved sync copy has timings for 111 surahs.
- Surah 101 plays and says ayah controls are not available.
- Offline playback was not repeated against production.
- The player's credit line was cut off for long reciter names. Fixed: it wraps.

Tafsir, checked in the same simulator against a local API on Quran Foundation pre-live (2026-12-09): the list
of six works, English, Arabic and Bengali commentary, a work covering two ayahs, an empty entry, an ayah the
data lacks, next ayah, and the message with the API stopped.

Tafsir was deployed to production on 2026-12-09 with `content.tafsirs.read` added to `QF_SCOPE`. Production lists
24 works and all of them answered for 1:1 (one with no text); translations and recitation still responded. In a
simulator build against production, a Bengali paragraph of 78,000 characters rendered and scrolled. Urdu words
broke apart in the Quran font; paragraphs with Urdu or Kurdish letters now use the system font, checked with one
work in each language, and Arabic commentary keeps the Quran font. Some works arrive as one very long paragraph
and are shown as sent.

Hifz, checked in the same simulator in a Release build (2026-12-09): add Al-Faatiha, review all seven ayahs, hide
and show, a forgotten ayah returning hidden at the end, the finished screen, the plan surviving a restart, and
removing the surah. Starting repeat listening showed the playing state; the sound itself and the loop were not
checked by ear. A review on a later day was checked only by the scheduling tests, and long ayahs were not tried.

Accounts and sync, checked in the same simulator in a Release build against a local API (2026-12-09):

- Create an account, sign in, stay signed in after a restart, sign out, delete the account with the password.
- The first sync uploaded the bookmark and position already on the device.
- A bookmark added and removed, and a newer position, set by a script acting as a second device, arrived.
- A bookmark added and removed in the app, and a position saved by scrolling, reached the server.
- With access tokens expired in the database, the app refreshed and retried.
- A wrong password and a stopped API each show their own message.
- Pressing Return right after typing the password submitted old text. Fixed.

Not checked: production, two real devices, Android, a physical device, and the Arabic account screen.

AI Study, checked in the same simulator against a local API (2026-12-09): signed out, signed in, the answered
card with a **temporary local stand-in** for Anthropic (removed afterwards), the message without a key, and the
Arabic card before a request. No call has reached Claude, so answer quality is untested.

Journey and lifestyle, checked in the same simulator in a Release build (2026-12-09), with the device in UTC+5:30
and London chosen as the place:

- Home: Hijri date for London's day, next prayer with countdown, today's khatam portion, the Adhkar shortcut.
- Reader pen, reflection editor with the bundled ayah text, save, the reflections list.
- Journey hub, khatam plan of 30 days (20.1 pages a day; portions match the Madani pages), milestones.
- Prayer times for London's day while the device was already on the next day; qibla with location refused
  (bearing and distance, no-compass note); Hijri calendar with events; Ramadan 1448 timetable starting 8 February
  2027; morning adhkar from the bundled text, counter, reset; fasting log and clear.
- Reminders: the notification permission prompt, then the reading reminder settings.
- Bugs found and fixed: the Gregorian date beside the place's Hijri date, years shown as "1,448", a cut-off
  shortcut label, old milestones announced as new, tapping a finished dhikr reset it, the calendar's today, city
  search capitalising, the time picker wrapping, and the two Ramadan screens counting days from different days.

Not checked: a notification firing, reflection sync against an API, the compass on a physical device, Android, and
the Arabic layout of these screens.

## Feature state

| Area | State |
| --- | --- |
| API: auth, sessions, export, deletion | Built and tested. No email verification or reset. |
| Accounts and sync | Mobile sign up, sign in, sign out and deletion. Syncs bookmarks, the last reading position, reflections (as notes) and progress: Hifz, khatam plans, daily activity (so streaks survive a new phone), ayahs read, fasts, milestones and goals; tokens are in the Keychain or Keystore. Progress sync is a three-way merge in `apps/quran/mobile/src/progress-sync.ts` (a change beats a deletion, khatam marks are combined, a day's counts take the larger of each device's, so two devices reading on the same day count the higher, not the sum) over `GET`/`POST /api/v1/progress`, which refuses stale writes. Merge logic and API tested; deployed to production 2026-12-09 (routes answer and require sign-in). The app's network side has not been run in the simulator or with a signed-in account against production. Downloads, reader and prayer settings are not synced. No data export screen. Checked against a local API only; reflection sync is covered by planner tests, not yet run against an API. |
| API: bookmarks, collections, notes, position, history | Built and tested. Mobile syncs bookmarks, position and notes (reflections). |
| API: entitlements and quotas | Built and tested. AI explanations consume quota. |
| API: purchases | Not built (`501`). |
| Quran content | Adapter tested against fixtures and, in part, against pre-live and production. |
| Mobile: onboarding, guest bookmarks and last position | Built, checked by hand in the simulator. No automated tests. |
| Mobile: Quran reader (Module A) | Two modes, chosen in the Quran tab, the reader or Settings, and remembered. **Study mode**: verse by verse with Arabic, translation, word by word and transliteration (online), inline explanation from the chosen tafsir (online), audio, and an ayah action sheet (play, repeat, bookmark, collections, note, tafsir, share, open in mushaf). **Mushaf mode**: 604 Madani pages swiped right to left, surah headings, basmalah line, ۞ at hizb quarters, sajdah tag, juz and hizb in the header, page bookmark, jump to page, surah or juz, recited ayah highlighted with automatic page turns; two-page spread on wide landscape screens. Page lines are justified by the platform, so line breaks differ from a printed mushaf. Scripts: Madani (bundled, offline) and Indo-Pak (Quran Foundation, online, falls back to Madani). Themes: auto, light, sepia, dark, night. Separate Arabic sizes for each mode and a translation size. Library with bookmarks, collections (on the device, not synced), notes (reflections) and reading history. Quran tab: surahs, juz and 604 pages, continue card, two columns on wide screens. Search also jumps to "page 42" or "juz 3". Audio repeats an ayah or a passage 1–10 times or until stopped. Logic and API covered by tests; screens checked by typecheck and bundling only — see Not checked. |
| Search | Offline: Arabic in ordinary spelling, the saved translation, surah names and references. Checked in the simulator with Arabic and Tamil. Words are matched as substrings, with no root or fuzzy matching and no highlighting. |
| Tafsir | Built and deployed; checked in the simulator against pre-live and production. Online only. |
| Recitation | Built; works in the app against pre-live and production. Stops when the reader screen is closed. No background or lock screen playback, word highlighting, range repeat or whole-Quran download. |
| Translations | 18 editions in 17 languages from QuranEnc.com, downloaded on demand and read offline. One shown at a time. Published to production. Commercial use needs QuranEnc.com's confirmation. |
| Offline reading | Arabic text and downloaded translations work. Bookmark and position changes sync when the app is next online and open. |
| Arabic interface | Strings and RTL switch present, needs a native speaker review. Not verified on device. |
| Hifz | On the device, synced with the account (see Accounts and sync). Add a range of ayahs, review with hide and show, three ratings, intervals of 1, 3, 7, 14, 30 and 60 days, repeat listening. No goals, reminders, statistics or recitation checking. |
| AI Study | "Explain with AI" on the tafsir screen, from that commentary only, with quotes checked against it; sign-in and monthly quota. Tested with a stand-in model only, never with Claude. Needs `ANTHROPIC_API_KEY`; not deployed. No free-form questions. Needs scholar review before release. |
| Progress | Reading, Hifz, streak, activity and milestones; links to the journey. The streak card hides when streaks are off. |
| Arabic lessons | Not built; the Learn tab says so. |
| Navigation | Five labelled tabs (Home, Quran, Journey, Prayer, Learn), a grid of tools at the top of each, "Everything in NOOR" on Home, and a Settings screen where the language can now be changed after onboarding. Checked in the simulator in English; not in Arabic. |
| Admin | Status page only. Not opened in a browser. |
| Personal Quran journey | Daily reading and listening goals, khatam planner (7 days to a year, whole pages a day, ahead/behind, extend, history), Ramadan programme (finish by the 20th, 27th night, 29th or the end), weekly progress, 22 milestones, reflections per ayah (pen in the reader, search, edit, delete, sync), optional streaks. On the device; logic tested. |
| Reminders | Local notifications only: daily reading (time, second time, days, skip when the goal is met, today's khatam portion), each prayer, suhoor and iftar in Ramadan, morning and evening adhkar, sunnah fasting days. Tapping one opens the screen it is about. No push. |
| Adhan and prayer alerts | Settings at Prayer › Adhan alerts (`/life/alerts`). For each of the five prayers you choose Off, Silent, Sound or Adhan, plus an optional reminder 5 to 60 minutes before. Other options: an adhan sound and a separate Fajr sound, with preview; a sunrise alert; a Jumu'ah reminder 30 to 120 minutes before, which opens Surat al-Kahf; and a "Remind me in 10 min" snooze button. A bell on each prayer-times row switches the style quickly. The settings also offer a test alert, a list of upcoming alerts, and an adhan screen (`/life/adhan`) with the du'a after the adhan. If a prayer comes in while the app is open, the adhan screen opens and plays the sound. Alerts are planned in `@noor/lifestyle` `planPrayerAlerts` (tested) and scheduled locally for 4 days; they refresh whenever the app opens. Sounds: a recorded adhan ("Azan" by Andrewler, Wikimedia Commons, CC BY-SA 4.0; credit shown in the app and in `assets/sounds/CREDITS.md`), the default, as a 30 s notification clip plus the full recording for the adhan screen; and two synthesized tones (`scripts/synth-sounds.py`). Bundled sounds need a native rebuild (`expo prebuild`). iOS plays at most 30 s of a notification sound. |
| Automatic location | When "Follow my location" is on (Prayer › Settings, the default unless a city was chosen), the app checks the device's position when it opens, when it comes back to the front (at most every 10 minutes), and after a move of about 3 km while open. A move of at least 3 km (`hasMoved`, tested) updates the place with its reverse-geocoded name, country and time zone, and the method if that is automatic. Prayer times, alerts (rescheduled through the reminder watcher), the qibla and the day all follow. Picking a city turns following off. If location access is off, the app links to Settings. The first time prayer times need a place, the app asks for location itself. The Hijri date on Home, the Prayer tab and the prayer screen changes at Maghrib at the place (`hijriDayAt`, tested); fasting and events still follow the civil day. Fixed: places just east of the date line (e.g. Suva, Fiji) got the next day's times from `adhan`, because it picks the day by UTC. `prayerTimes` now checks Dhuhr's day in the place's zone and recomputes (tested for Suva, Apia, Kiritimati, Taveuni, Honolulu). |
| Footnotes | QuranEnc translations already include footnotes. The reader now shows each `[n]` marker as a small number you can tap; tapping it opens that ayah's notes with the matching note highlighted (`parseFootnotes`/`meaningParts`, tested). The translation text itself is never changed. |
| Surah introductions | Reader header › info button opens `/surah-info?surah=n`, showing the Quran Foundation chapter info (`/chapters/{n}/info`) as plain blocks with its source. Arabic falls back to English when no Arabic version exists. API route: `GET /api/v1/quran/surahs/:n/info?language=`. |
| Hizb and manzil index | The Quran tab has five views: Surahs, Juz, Hizb (240 quarters labelled ¼ ½ ¾), Manzil (7) and Pages. All are built from the verified Tanzil metadata on the device and work offline. |
| Ayah-by-ayah audio for memorisation | The hifz session plays one file per ayah from a Quran Foundation ayah recitation (`/recitations/{id}/by_chapter/{n}`; files on `verses.quran.foundation`, which was checked live). It repeats ×1/3/5/7/10/∞ with a progress dot per play and has a voice picker (`hifzVoice`, `hifzRepeat` in the store). It falls back to the surah recitation and its timings if ayah files are unavailable. Files are streamed and never saved. API routes: `GET /recitations`, `GET /recitations/:id/:surah`. |
| Hadith and Q&A under an ayah | The study screen (`/tafsir`) has tabs: Tafsir, Hadith and Q&A. Hadith come from `/hadith_references/by_ayah/{key}/hadiths`, with grades. Q&A shows only published answers to questions about that ayah (`/answers/by_ayah/{key}`). Both use their own scope tokens (`content.hadith.read`, `content.answers.read`), so credentials without those scopes lose only these tabs. They then show "Not available on this server yet" (API `503 content_forbidden`). On prelive, Q&A returns data (e.g. 2:2), but hadith links are empty for every ayah tried. API routes: `GET /ayah/:s/:a/hadiths`, `GET /ayah/:s/:a/questions`. |
| Islamic lifestyle | Prayer times (12 methods, Asr, high latitude, minute adjustments, GPS or 115 cities, a chosen city's own time zone), qibla with compass, Hijri calendar with events, fasting days and a ±3 day moon sighting offset, Ramadan timetable with imsak, 13 categories of duas and adhkar with counters (Quranic ones from the bundled text), fasting tracker with make-up days owed, verified learning resources. Has its own Prayer tab. Adhkar wording pending scholar review. |
| Circles (social) | Journey › Circles. **Khatam circles**: a family or friends share a khatam; the 30 juz are split, each person takes a portion (or the owner gives one), and everyone sees who has which juz and what is read. Invite by an 8-character code or a `noor://circles/join?code=` link; owner can rename, remove members, reset the code, delete, and start another khatam when all 30 are read. **Ramadan group challenge**: the same, over Ramadan's dates, with a daily check-in; the circle sees who checked in today and a month grid of how many did, never what they ticked. No rankings, no public listing, names visible only inside the circle; members see opaque IDs, not accounts. Signed in only. API, auth export and account deletion (ownership hand-over) tested in the Workers runtime (13 tests) and by HTTP against a local worker; circle logic tested in the app (7 tests). Screens checked by typecheck and bundling only — not opened in the simulator. |
| Ramadan daily check-in | Ramadan programme (Journey › Ramadan) and each Ramadan circle: four ticks a day (Quran portion, fast, night prayer, dua and dhikr), on the device; the fast tick is the fasting log's own entry. Month grid, days checked in, run of days. When signed in, checking in marks you "checked in" in every Ramadan circle under way, and catches up after ticks made offline. Logic tested; screen not opened in the simulator. |
| Share cards | Sharing an ayah (reader, mushaf, home, collections) or a reflection (reflection editor) opens a card composer: four looks (Emerald, Parchment, Midnight, Dawn), square, portrait or story size, translation on or off. Image captured at 1080 px wide with `react-native-view-shot` and sent with `expo-sharing`; a long ayah gets smaller type and then a taller card, never cut. The Arabic is the Tanzil text in Amiri Quran; the translation is shown unchanged with its title, version and QuranEnc.com, and Tanzil is credited. "Share as text" remains. **Needs a native rebuild** (`pod install`, new build) for the two native modules; an older build shows a message and offers text. Layout logic tested; card not yet rendered on a device. |
| Vocabulary, family | Vocabulary not built. Family sharing is through circles (above). |
| Analytics | First party and anonymous ([ANALYTICS.md](ANALYTICS.md)): 20 allow-listed events, queued on the device and sent to `POST /api/v1/events`, stored in D1 for 400 days, off switch in Settings. `pnpm analytics:report` prints retention and feature use. API and queue logic tested. Deployed to production 2026-12-09 (migration `0001_analytics` applied, daily prune cron live); a test event was accepted, deduplicated and removed. Not yet run in the simulator. |
| Error monitoring | Not built. |
| Android native build | Not attempted. |
| CI workflows | Written, never run (no remote repository). |
| Cloudflare deployment | Production API deployed 2026-12-08: <https://noor-api-production.thufailahamed627.workers.dev>. D1 migrated and seeded, 18 translations in R2 with matching checksums. Quran Foundation credentials set; content and recitation answer. Staging not created. |

## Module A reader (2026-12-09)

Added: `/api/v1/quran/surahs/:n/words` and `/surahs/:n/script?script=indopak`, cached a day like other content
and held in memory only on the device. Mushaf page, hizb, sajdah and basmalah helpers are tested against the
Tanzil files (every ayah on exactly one page; the basmalah split rebuilds every first ayah byte for byte).

Not checked: the word-by-word and Indo-Pak routes against Quran Foundation (field names follow the v4 spec:
`words=true`, `word_fields=text_uthmani`, `fields=text_indopak`), Indo-Pak rendering in Amiri Quran, the mushaf
on Android, tablets and landscape on a device, and Arabic layout of the new screens. A qualified reviewer must
check the mushaf pages and the Indo-Pak text with the rest of the Quran rendering below.

## NOOR Wave, Phase 1 (2026-12-20)

Added: a sixth tab, Wave, with the preview globe, 25 waves, private sessions, the reader link, seasons, a private journey,
settings and seven globe themes. Dua Ripples, Lantern Circles and premium themes are previews that say what does not work
yet. Everything stays on the device; there is no Wave server. See [wave/README.md](wave/README.md).

| Check | Result |
| --- | --- |
| Typecheck and lint | Pass |
| Unit tests | 136 pass in 13 files (83 existed before, all still pass) |
| Production JavaScript export, iOS and Android | Pass. Sample data absent, also with its switch left on |
| Bundle size | iOS 9.32 to 9.56 MB, Android 9.32 to 9.56 MB (+2.6%); assets 27.4 to 31.1 MB, mostly the 3.1 MB globe clip |
| iPhone 17 Pro simulator, development build | Opened the five earlier tabs, both readers and the Wave screens listed in wave/README.md, except circle pages of a saved circle. Session start, pause, restore after the app was killed, screen-free and end; globe drag, centre and full view; parts of it in Arabic and at a large accessibility text size |

Not checked: Android in any form, a physical device, native release builds, VoiceOver and TalkBack by ear, delivery of Wave
notifications, reduced motion on screen, the app running with Wave switched off (only its logic and its export), the
Friday Al-Kahf invitation on screen, frame rate, battery and startup time.

Found during the check: `expo-sqlite` saves can land out of order on iOS, which lost a session that had just begun.
Wave now orders its saves (`src/wave/storage.ts`). The older stores that use the same storage directly do not.

Before release: the review in [wave/RELIGIOUS_REVIEW.md](wave/RELIGIOUS_REVIEW.md). No Wave wording has been reviewed.

## Release blocker

Quran rendering is not yet reviewed. The reader uses Amiri Quran 1.003, which fixed the misplaced marks
seen with the system font (checked by eye only in 2:1 to 2:9, on iOS). Pause marks sit high above the line.
A qualified reviewer must check the pages, on iOS and Android, before any release.

## Notes

- Native iOS build: run `pod install` with `LANG=en_US.UTF-8` (CocoaPods fails under an ASCII locale).
- `@react-native/codegen` is a direct dev dependency of the mobile app so that pnpm exposes it to Xcode.
- `.claude/launch.json` runs the API on port 8788 because 8787 was taken on the development machine.

## Next

- Confirm commercial use of the translations with QuranEnc.com, and have a qualified reviewer check them.
