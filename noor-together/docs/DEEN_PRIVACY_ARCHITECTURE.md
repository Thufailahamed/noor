# Our Deen privacy architecture

## Model

Private by default, explicit opt-in sharing, server-enforced visibility. See `packages/deen/src/privacy.ts`.

| Data | Default | Who can read | Notes |
|---|---|---|---|
| `prayer_records` | private | owner only | Always stored `visibility='private'` by API; no spouse read endpoint exists |
| `fasting_records` | private | owner only unless row `visibility='shared'` | Shared entries visible only with `includeShared=1`; no realtime events |
| `quran_reading_positions`, `quran_bookmarks`, `quran_reading_log`, `deen_reading_plans` | private | owner only | Aggregate goal progress is separately explicit |
| `quran_reflections` | private | owner; spouse only when `visibility='shared'` and active couple | Revoking hides comments |
| `deen_duas` | private | owner; spouse only when shared | Revoking sharing scope hides all |
| `dhikr_sessions` | private | owner only | No couple endpoint |
| `quran_goals`, `quran_goal_progress` | shared goals (explicit acceptance) | active couple | Progress aggregated per user inside accepted goal only |
| `quran_listening_sessions` | shared activity | active couple | State only (surah/ayah/position/play), no private history |
| `deen_savings_contributions`, `charity_contributions` | private | owner + explicitly shared rows | Totals use shared rows only |
| `zakat_plans` | private (`shared=0`) | owner; `includeShared=1` shows only `shared=1` partner drafts |
| `deen_learning_progress` | private | owner; reflection only visible when `shared=1` | Collection endpoints never include spouse reflections |
| `meal_plan_entries`, `grocery_items`, `pilgrimage_goals`, `ramadan_plans`, `eid_plans`, shared calendar events | shared couple plan | active couple | No private prayer/fasting data |
| `user_deen_preferences` | private | owner only | Location / method / madhab never in `/users/me` spouse output |
| `deen_reminders` | private | owner only | Dispatcher reads schedule only, never worship records |

## Enforcement layers

1. **Session-derived membership:** routes call `requireUser` and either `requireCouple()` / `requireCouple(true)` or `membershipOf`. No client-supplied couple id is trusted. Unrelated accounts receive 404/403.
2. **Visibility SQL in queries:** partner data is joined only with `visibility='shared'` or via shared plan tables; private rows are excluded before response mapping.
3. **Realtime sanitization:** `publishDeen` passes data through `safeEventData`, which strips forbidden keys (`body`, `note`, `reflection`, `arabic`, `translation`, `text`, `title`, `amount`, `latitude`, `longitude`, `fastingStatus`, `prayerStatus`, `reason`, etc.). Events only carry ids, versions, states and flags.
4. **Notifications:** new categories (`salah`, `quran`, `quran_session`, `dua`, `dhikr`, `ramadan`, `learning`, `hijri`, `charity`, `pilgrimage`, `eid`) use neutral lock-screen copy and are in `neutralOnly`. `notify()` honours per-category `notification_preferences` and muted categories; quiet hours are applied for push delivery.
5. **Sharing scope revocation:** `PUT /deen/sharing` with `enabled:false` updates shared items in the matching scope back to private in one batch and emits `deen.sharing.revoked` with only the scope name. Couples cannot access partner private data after revocation.
6. **Unlinking:** existing `dissolve()` removes membership; all couple-scoped queries depend on active membership, so access ends immediately. `deen_sharing_permissions` rows remain user-owned; shared items are inaccessible without active membership.
7. **Administration:** `/admin/deen/*` endpoints return catalogue metadata and aggregate counters only. They never select private worship tables (`prayer_records`, `fasting_records`, `deen_duas`, `quran_reflections`, `dhikr_sessions`, `charity_contributions`, `zakat_plans`, etc.). Tests assert an admin cannot see private dua text through admin routes or `/admin/deen/content`.
8. **Analytics:** only aggregate product event names without content (`deen_quran_read`, `deen_reading_saved`, etc.). No prayer completion, fasting status, dua/reflection text, charity amount or religious score is sent.

## Encryption caveat

Transport uses HTTPS/WSS in production. Data at rest relies on Cloudflare D1/R2 platform encryption. There is **no verified end-to-end encryption**; do not claim E2EE. Private media is served through authorization-checked `/media/:id`, not public URLs.

## Tests

`services/api/test/deen.test.ts` includes paired spouses, unrelated third users and restricted admin scenarios covering prayer privacy, fasting opt-in, dua/reflection sharing and revocation, listening isolation, goals isolation, charity/savings/Zakat private amounts, admin boundaries and reminder dispatch idempotency.
