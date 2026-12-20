# NOOR Wave

NOOR Wave is a quiet place in the NOOR app for worship that others are also doing, without showing who. Phase 1 is the
foundation: the globe, the waves, private sessions, the Quran reader link, seasons, a private journey and settings. It
works on the device alone. Nothing is shared with anyone yet, and the interface says so.

| Read | For |
| --- | --- |
| This page | Architecture, integration, navigation, modules, flags, testing, performance, remaining phases |
| [DESIGN.md](DESIGN.md) | Colours, type, components, motion, accessibility |
| [PRIVACY.md](PRIVACY.md) | What is kept, what may ever be sent, what never is |
| [RELIGIOUS_REVIEW.md](RELIGIOUS_REVIEW.md) | How wording and times are reviewed, and what is waiting |
| [PHASE_2_RENDERER.md](PHASE_2_RENDERER.md) | Living Earth renderer, integration and testing |
| [PHASE_3_PRAYER_INTELLIGENCE.md](PHASE_3_PRAYER_INTELLIGENCE.md) | Global prayer intelligence: engine, field, boundaries, rendering, time, reminders |
| [PRAYER_METHODS.md](PRAYER_METHODS.md) · [PRAYER_VALIDATION.md](PRAYER_VALIDATION.md) | Methods with sources; validation results |
| [PHASE_3_REPORT.md](PHASE_3_REPORT.md) | Phase 3 delivery report |

## Architecture

All Wave code is in `apps/quran/mobile`: logic and components in `src/wave`, screens in `app/wave` and
`app/(tabs)/wave.tsx`, artwork in `assets/wave`.

```text
screens (app/wave)
   |  ui.tsx, parts.tsx, field.tsx, season-parts.tsx     interface pieces
   |  hooks.ts, actions.ts, circles.ts                    React bindings
   v
store.ts ---- storage.ts        saved on the device, under its own key (noor-wave-v1)
session.ts  schedule.ts  catalog.ts  seasons.ts  period.ts  regions.ts  duas.ts  themes.ts    pure logic
services/contracts.ts           what may be asked; local.ts answers, remote.ts says "unavailable"
globe/contract.ts               scene, camera and regional layer contracts
```

- **Time is calculated, never counted.** A session is a few timestamps. `viewSession` works out where it stands, so
  locking the phone, switching apps or a restart neither loses nor adds time. An open ended session closes after four hours.
- **Wave has its own stored entry.** It can be cleared alone, never reaches account sync, and never makes the Quran
  screens render again. Each saved part is validated separately, so damage to one does not cost the others.
- **Saves are put in order.** `expo-sqlite` runs its asynchronous writes on a concurrent queue on iOS, so two saves made
  together can land in either order. `storage.ts` writes one at a time and keeps the newest. Do not bypass it.
- **Services never throw and never invent data.** Every call returns a `Result`. Without a server the answer is
  `unavailable`, and the screens explain it in words.

## What Wave reuses

| Existing part | Used for |
| --- | --- |
| `@noor/lifestyle` prayer times and Hijri dates | When each wave and season opens. There is no second calculation |
| Surah and mushaf readers, adhkar, duas, tasbih | What a wave opens. Reading position stays where the reader keeps it |
| `src/reminders.ts` | The one scheduler. Wave reminders use only the places left after every existing reminder |
| `src/billing.ts` (`premiumActive`) | Whether a premium theme can be used |
| Language, palette, text scaling, error boundaries | As elsewhere in the app |

Existing files changed: `src/i18n.ts`, `src/billing.ts`, `src/reminders.ts`, `src/mini-player.tsx`,
`src/ads/app-open.tsx`, `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/surah/[number].tsx`,
`app/mushaf/[page].tsx`, `.env.example`. No package, database migration or native module was added.

No advertisement shows on any Wave screen. The banner is hidden on the Wave tab, and the app-open advertisement stays
quiet on `/wave`.

## Navigation

Wave is a sixth tab between Quran and Journey. The other five are unchanged.

| Route | Screen |
| --- | --- |
| `/wave` | The Living Globe: the wave that matters now, the next prayer, ways to everything else |
| `/wave/waves`, `/wave/waves/[id]` | All 25 waves; one wave with its time, length, privacy and reminder |
| `/wave/session` | The open session, screen-free mode, and the completion page |
| `/wave/circles`, `new`, `[id]`, `[id]/members`, `[id]/invite`, `[id]/preferences` | Lantern Circles (preview) |
| `/wave/duas` | Dua Ripples (preview) |
| `/wave/seasons`, `/wave/seasons/[id]` | Seasons |
| `/wave/journey`, `history`, `journal`, `period` | Private history, reflections and intentions, looking back |
| `/wave/themes` | Seven globe themes |
| `/wave/prayer` | Global prayer explorer: layers, legend, explored time, local card |
| `/wave/prayer/cities`, `/wave/prayer/city?id=` | City explorer: search 2,264 places offline, favourites, recents, one city's times |
| `/wave/prayer/tahajjud` | Tahajjud sanctuary: the night here, the last third across the Earth |
| `/wave/prayer/about`, `/wave/prayer/settings` | How it works; the globe's method, layers and worship reminders |
| `/wave/settings`, `notifications`, `location`, `privacy` | Settings |

`waveScreen` wraps each screen: with Wave off it leads to `/home`, and a failure inside shows a message without
taking the rest of the app down.

In the readers, an open session shows one thin line with its time and a way to leave. From Maghrib on Thursday to
Maghrib on Friday, Surah Al-Kahf offers the Friday wave once; dismissing it hides it until the next Friday.

## Services and models

Types are in `src/wave/types.ts`. Service contracts, with what each may send and how it may retry, are in
`src/wave/services/contracts.ts`.

| Domain | Contract | Phase 1 |
| --- | --- | --- |
| Waves, sessions, prayer timing, seasons, history, themes, entitlements, privacy, notifications | `LocalServices` | Works on the device |
| Presence, snapshots, regions | `PresenceService`, `SnapshotService`, `RegionService` | `unavailable` (Phase 4) |
| Dua Ripples | `DuaService` | `unavailable` (Phase 7) |
| Circles, invitations | `CircleService`, `InvitationService` | Drafts on the device; server calls `unavailable` (Phase 8) |

## Feature flags

`src/wave/flags.ts`, fixed when the app is bundled. `preview` screens open and say plainly what does not work yet.

| State | Flags |
| --- | --- |
| on | `wave`, `advancedGlobe`, `worshipWaves`, `quranIntegration`, `seasons`, `journey`, `globalPrayer` |
| preview | `duaRipples`, `lanternCircles`, `premiumThemes` |
| off | `realtimePresence`, `liveActivities`, `ongoingNotifications`, `subscription`, `rewardedAds` |

`EXPO_PUBLIC_WAVE=0` turns everything off: no tab, routes, reminders or reader line.

## Sample data

`src/wave/dev/fixtures.ts` holds made-up presence, duas and circles for working on the interface. It loads only in a
development build with `EXPO_PUBLIC_WAVE_FIXTURES=1`, and every screen using it shows a "Sample data" banner. A
production bundle drops it, even with the variable set. Check an export with:

```bash
node scripts/check-wave-bundle.mjs <export directory>
```

## Testing

`test/prayer-intel.test.ts` covers the prayer picture, explored time, places, worship reminders, settings and strings;
`packages/lifestyle/test/intel.test.ts` the engine against an independent calculator. `test/wave.test.ts` covers flags, catalogue, both languages, schedules, reminders, sessions, storage, circles, privacy,
services, duas, seasons, contrast and the globe's arithmetic. From `apps/quran/mobile`:

```bash
npx vitest run
```

```bash
npx tsc -p tsconfig.json
```

Results of the Phase 1 checks are in [../DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md#noor-wave-phase-1-2026-12-20).

## Performance

- Living Earth owns one native GL surface while visible. It releases resources on blur or background. Reduced motion stops drift and auto-turn. Still mode and repeated failures use the bundled illustration.
- See [the renderer notes](PHASE_2_RENDERER.md) for texture budgets and the device test matrix.
- The readers subscribe to one yes-or-no value unless a session is open.

## Remaining phases

~~3 prayer bands around the Earth~~ (done: [Phase 3](PHASE_3_PRAYER_INTELLIGENCE.md)) · 4 anonymous presence · 5 deeper Quran link · 6 session polish ·
7 Dua Ripples · 8 Lantern Circles · 9 Live Activities and ongoing notifications · 10 seasons · 11 premium themes ·
12 subscriptions · 13 hardening · 14 release. The flags and contracts above mark where each one connects.
