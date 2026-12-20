> The [Lulu implementation notes](LULU.md) supersede the companion status below. The following snapshot records the original baseline.

# NOOR Companion: repository audit and implementation plan

## Repository audit (2026-12-15)

The repository is a pnpm monorepo.

| Part | What it is |
| --- | --- |
| `apps/quran/mobile` | Expo 58 / React Native 0.88, expo-router, zustand persisted in SQLite, react-query, reanimated |
| `workers/api` | Hono on Cloudflare Workers, D1 (Drizzle), KV, R2, rate limiters, daily cron |
| `packages/quran-content` | Verified Tanzil text, provider adapter, translations, tafsir, hifz, khatam, search |
| `packages/lifestyle` | Prayer times, qibla, Hijri calendar, fasting, adhkar, alerts, 99 names |
| `packages/design-system` | Colour, type and spacing tokens |
| `packages/validation` | Request schemas shared by app and API |
| `apps/quran/admin` | Status page only |
| `apps/quran/site` | Marketing site |

### Existing functionality, all carried over

Quran reader (study and mushaf), surah/juz/hizb/manzil/page navigation, search, 18 downloadable translations,
tafsir, hadith and Q&A under an ayah, recitation with downloads and background playback, bookmarks,
collections, history, reflections, hifz with spaced review, khatam planner, Ramadan programme, milestones,
progress screen, prayer times, adhan alerts, qibla, Hijri calendar, fasting log, duas and adhkar, tasbih,
99 names, circles, accounts and sync, subscriptions (RevenueCat), ads (AdMob), share cards, anonymous
analytics, AI Study (explains one ayah from one tafsir), English and Arabic with RTL.

### Reusable as is

All shared packages, the Worker source, and every mobile screen and module.

### Missing

Companion character, virtual world, inventory, Salah tracker, habit engine, daily journey, learning academy,
free-form AI chat, memory, voice, journal, widgets, admin modules, religious review workflow, data export
screen.

## Decisions

1. `apps/companion/` is itself the Expo app (package `@noor/companion`), so existing paths keep working.
   New code lives in `src/companion`, `src/habits`, `src/salah` and new routes in `app/`.
2. Shared packages are used through the workspace, not copied, so verified Quran data exists once.
   The only change outside this folder is one entry in `pnpm-workspace.yaml` (and the lockfile).
3. Data isolation: separate bundle ID and scheme give a separate device sandbox. The backend reuses the
   Worker source with its own D1, KV and R2 (`configuration/wrangler.jsonc`), so accounts and progress are
   never shared with NOOR.
4. Ads stay in the code but are off unless `EXPO_PUBLIC_ADS=1`.
5. The character is drawn in code with React Native views and reanimated. No new native dependency. It is
   temporary art; a Rive rig needs `.riv` files from an artist.

## Sequence

| Phase | Content |
| --- | --- |
| 1 | Copy, rebrand, isolate, build, design tokens |
| 2 | Character engine, onboarding, home, world basics, local dialogue |
| 3 | Salah tracker, habits, daily journey, Sunnah habits, progress |
| 4 | AI chat, retrieval, memory, tools, voice (needs server work, an API key and scholar-reviewed sources) |
| 5 | Academy (needs reviewed lesson content) |
| 6 | Inventory, adventures, seasonal collections |
| 7 | Ramadan mode in the companion, journal, widgets, analytics |
| 8 | Store products, admin, security and religious review, device testing |

Status of each feature is in [PROGRESS.md](PROGRESS.md).
