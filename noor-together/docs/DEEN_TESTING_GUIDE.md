# Our Deen testing guide

## Automated suites

| Suite | Command (from repo root) | Coverage |
|---|---|---|
| Deen domain package (20 tests, Phase 6.1) | `cd noor-together/packages/deen && ../../../node_modules/.bin/vitest run` | Prayer fixtures (Makkah UmmAlQura Ramadan, New York ISNA Hanafi DST), Asr madhab, adjustments, high latitude, next prayer, qibla bearings, Hijri conversions and offsets, Ramadan/Eid dates, last ten nights, reading plan recalculation, publication gate matrix, dua catalogue provenance |
| Database (7 tests, includes 0022 + v2 seed invariants) | `node --test noor-together/database/test/migrations.test.mjs` | All 21 Phase 1–5 migrations + seed twice, Phase 6 seed invariants (114 surahs, 6236 ayahs, 2×6236 translations, 113 sourced duas, 10 collections/20 lessons, activity gating), D1 triggers blocking editorial/source-only publication of sensitive and Quran content |
| API (160 tests, includes 44 Our Deen incl. 19 Phase 6.1) | `cd noor-together/services/api && ../../../node_modules/.bin/vitest run` | Dashboard/privacy, Quran reader/search/pages/juz/translations, goals lifecycle and no-reward check, synchronized listening version conflicts/reconnect, reflection sharing, Salah settings/times/Qibla/prayer journal privacy/reminders, duas/spouse/journal/revocation, Dhikr, Ramadan dashboard/calendar/last ten/Eid, fasting privacy, meals/groceries, calendar, learning/activities, pilgrimage/savings/charity/Zakat privacy, content admin workflow/versioning/rollback/report, reminder idempotency |
| Mobile (39 tests) | `cd noor-together/apps/mobile && ../../../node_modules/.bin/vitest run` | Navigation/copy/registry for all Our Deen screens, existing phase tests |

Typechecks: API (`tsc -p services/api`), deen package, mobile (`tsc -p apps/mobile`), admin (`tsc -p apps/admin`), api-client, validation, types. Builds: API dry-run (`wrangler deploy --dry-run`), admin `next build`, mobile Expo export.

## Manual/functional coverage list

Run on device/simulator with two accounts across two devices:
1. Quran text integrity spot checks, Arabic rendering in Noto Naskh Arabic, translation selection, bookmark/position/read log.
2. Shared goal invite/accept/decline/pause/resume/complete/adjust and progress visibility.
3. Synchronized listening: accept, no auto-play, play/pause/seek, drift correction after 5s, interruption/reconnect, leave/complete; unrelated account denial.
4. Salah calculation methods, Hanafi Asr, high latitude, time-zone change/DST, manual adjustments, location privacy.
5. Qibla bearing, calibration guidance, static dial.
6. Prayer journal privacy, edit, clear; shared reminder send/dedupe/mute; no notifications for missed records.
7. Dua catalogue, favourites, personal/spouse dua create/share/unshare, card, voice recording, export; Dhikr counter/haptics/reset/save.
8. Ramadan dashboard, offset shift, calendar, suhoor/iftar, fasting private/shared, meal planner/groceries, last ten, Eid card/plan.
9. Calendar, learning progress, activities suggest/accept/complete, pilgrimage checklist privacy, savings/charity private/shared totals, Zakat draft private.
10. Sharing scope revocation, admin review workflow, restricted admin permissions.
11. Both personal themes (Azure Blue/Rose) in light/dark, RTL, large text, screen reader labels, reduced motion.

## Human/religious review remains separate

Automated tests prove behaviour and calculation consistency against checked sources/fixtures; they do **not** prove religious accuracy or scholarly approval. Only a qualified human reviewer can advance `scholarly` approval.


## Phase 6.1 testing coverage (Our Deen V2)

Automated commands (run from `noor-together/` with repo-root binaries):

```bash
(cd packages/deen && ../../../node_modules/.bin/vitest run)       # 20 tests
node --test database/test/migrations.test.mjs                      # 7 tests (incl. v2 seed/gates)
(cd services/api && ../../../node_modules/.bin/vitest run)         # 160 tests
(cd apps/mobile && ../../../node_modules/.bin/vitest run)          # 39 tests
```

New coverage in `packages/deen/test/v2.test.ts`: environment key counts (10 journey / 12 immersion), 9 garden categories, 8 Tasbih styles + normalization, 29/30 Ramadan length & clamping, day segments with and without prayer times, Monday-start week ranges, deterministic personalization filtering, scheduled letter eligibility, repeat-cycle and sleep-timer helpers.

New coverage in `services/api/test/deen-v2.test.ts` (19 tests):
- Ramadan Journey actual 29/30 length, verified Tanzil verse text + licensed translation, editorial attribution, day outside length 404, invalid 400, local offset starts, private journal CRUD/isolation.
- Dua Letters 24 stationery/9 collections, private draft + scheduled invisibility, schedule/cancel/deliver via `sendDeenReminders` at future time, recipient-only open, keepsake, sender edits blocked after sending, unsupported stationery/dua rejection, solo draft cannot send.
- Dua Garden private/shared markers, immediate revocation, partner cannot edit/delete, solo cannot share.
- Spiritual Journey private/shared entries, unrelated couple isolation, export contents, revocation, cross-couple media rejection.
- Quran Immersion 12 environments, env/static preference persistence, audio progress privacy; reflection cards exact DB Uthmani text, translation key, editorial note separation, save/search visibility, share with spouse + outsider isolation; shared reading session lifecycle, versions, private positions vs explicit share/revocation, history isolation, no reading log created; listening environment action & validation.
- Discovery 28 cards/categories/kinds/source notes, private progress/saved filter; personalization sections/topic disabling/no prayer records read; countdown preference; tasbih rose_quartz/amber/wood persistence; kitchen recipes 16+/collections/regions/favourites per user/user recipes isolation+CRUD/leftovers/prep tasks/linking; advanced Ramadan calendar month/day/week views with prayer times and shared-only agenda (no private event, private fasting note absent, no cross-couple meal); Eid 8 cards, prep suggestions, plan, open greeting recipient-only, private couple photo memories (audio rejected, cross-couple rejected); seasonal home 4 themes/items, apply/disable item/switch/remove with cross-theme rejection, home-actions new routes no private data; curated session templates 8 + start/accept/leave; relative suhoor reminder persisted; 60 concurrent local requests.
- Content studio: admin privacy sweep (journal, Dua Letters, Dua Garden, Spiritual Journey, prayer note, fasting note never in registries/overview), permission boundaries (content_editor vs content_reviewer), Journey/Discovery publish gates/versions/rollback, invalid Quran ref 400, immutable Quran fields on reflection cards, stationery/environment/session toggles, audit logs present.

New mobile tests (`apps/mobile/test/deen-v2.test.ts`): exact approved Azure Blue/Blossom Pink tokens (light), Our Deen/Ramadan shared palette constants, every new screen registered live with feature + English title/intro, existing Phase 6 screens preserved, seed guardrails (no scholarly_approved claim, no guaranteed acceptance wording), no competitor branding in new source.

### Manual/device checks still required

1. Two-device Quran Immersion: choose each environment, static toggle, reduce motion, full-screen modal, translation/size, ayah highlight when timings exist, sleep timer, repeat, continue-listening resume, background/lock-screen controls, Bluetooth/interruption, audio unavailable state. (Live audio needs Quran Foundation credentials.)
2. Two-device synchronized listening + shared reading: invitation lobby, environment sync, independent translation/font/volume, pause/resume/leave, stale-version conflict, reconnect, position share/revoke, complete/history; verify one spouse's reading never marks the other.
3. Ramadan Journey/29-day vs 30-day local adjustment, day navigation, private journal, countdown disable, day-segment changes at Fajr/Maghrib/Isha, offline/loading/error states.
4. Dua Letters: compose on all 24 stationery designs, voice record permission/upload/playback, save draft, send now, schedule then cancel, hourly delivery via cron, open animation with reduced motion, keepsake, recipient cannot see drafts; record any iOS/Android picker/audio permission issues.
5. Dua Garden, Discovery knowledge checks, Spiritual Journey photos/export, Reflection cards, Ramadan Kitchen (weekly strip, recipes, favourites, household recipe, prep tasks, grocery), Eid greetings/memories, seasonal home overlay on actual `SharedHome` stage (blur/background suspend), Hajj/Umrah travel mode large text.
6. Accessibility: VoiceOver/TalkBack labels for new screens, dynamic type on long Arabic + cards, RTL/Arabic locale (new strings currently English-only fallback), high contrast, reduced motion on all Animated loops, small/large device layouts, both personal themes light/dark.
7. Privacy manual: third account cannot read journals/letters/garden/timeline/reading sessions; unlink hides partner shared entries and scheduled letters cancel; admin studio never displays private content; notifications lock-screen copy neutral.
8. Performance/battery device profiling; persistent offline download verification is not implemented (see `OFFLINE_DEEN_ARCHITECTURE.md`).
