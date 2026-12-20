# NOOR Release Completion Plan

**Goal:** Finish NOOR's missing Islamic habit-tracking feature end to end (local + sync + reminders + UI), add account data export, and complete release configuration for the App Store and Play Store.

**Architecture:** Pure habit engine and library live in `apps/mobile/src/habits/`, persisted in the existing zustand/SQLite store, and synchronised through the existing `/api/v1/progress` three-way merge by adding two progress record kinds (`habit`, `habitdays`). Screens reuse the `src/kit.tsx` primitives and are wired into Journey, Home's feature index, reminders, and both English and Arabic strings.

**Tech Stack:** Expo 58 / React Native 0.88, expo-router, zustand + expo-sqlite persistence, expo-notifications, vitest, Cloudflare Worker (Hono) + shared validation schemas.

**Constraints:** All habit library entries are title-only suggestions awaiting qualified scholar review. Never add virtue/reward claims. Keep habit data private and never gate worship behind paywalls. Preserve existing uncommitted work in the tree.

---

### Task 1: Pure habit engine and library

**Files:**
- Create: `apps/mobile/src/habits/engine.ts`
- Create: `apps/mobile/src/habits/library.ts`
- Test: `apps/mobile/test/habits.test.ts`

**Interfaces:**
- `Schedule = { kind: 'daily' } | { kind: 'weekdays'; days: number[] } | { kind: 'monthly'; date: number }`
- `Habit { id, libraryId?, title, category, schedule, target, reminder, createdDay, pauses: {from, to?}[], archived }`
- `HabitLog = Record<string, Record<string, number>>`
- `fromLibrary(item, title, id, today): Habit`
- `isPaused(h, day)`, `isDue(h, day)`, `countOn(log, id, day)`, `isDone(h, log, day)`
- `setCount(log, h, day, count): HabitLog`, `consistency(habits, log, until, days)`
- `habitStreak(h, log, until): { current, best }`, `dayCompletion(habits, log, day): { done, due }`
- `CATEGORIES`, `HABIT_LIBRARY` (150+ titles, en/ar, cadence daily/friday/weekly/monthly)

- [ ] Write failing tests for library uniqueness, cadence conversion, due/pause/archive rules, count clamping, consistency, streaks.
- [ ] Implement engine + library.
- [ ] Run `vitest` for habits tests.

### Task 2: Store persistence and actions

**Files:**
- Modify: `apps/mobile/src/store.ts`
- Test: `apps/mobile/test/habits-store.test.ts`

**Interfaces:**
- State: `habits: Habit[]`, `habitLog: HabitLog`
- Actions: `addLibraryHabit(item, title)`, `addCustomHabit(title)`, `editHabit(id, patch)`, `toggleHabitPause(id)`, `deleteHabit(id)`, `logHabit(id, day, count)`
- Merge hydration defaults so existing saved data upgrades cleanly.

- [ ] Test actions through a mocked `expo-sqlite/kv-store` and `expo-crypto` (same pattern as `tasbih.test.ts`).
- [ ] Implement store fields/actions and merge lines.
- [ ] Verify store test.

### Task 3: Progress sync for habits

**Files:**
- Modify: `packages/validation/src/index.ts` (add `'habit'`, `'habitdays'` to `PROGRESS_KINDS`)
- Modify: `apps/mobile/src/progress-sync.ts` (`Progress.habits`, `Progress.habitLog`, record mapping, validation, merge, apply)
- Modify: `apps/mobile/src/account.ts` (`progressOf`, `progressChanged`, doc comments)
- Test: `apps/mobile/test/progress-sync.test.ts` (update `empty`, add merge tests)

**Interfaces:**
- `'habit'` key = habit id, value = `Habit`; merge keeps local when both changed (last-writer-wins), changes beat deletions.
- `'habitdays'` key = `YYYY-MM-DD`, value = `Record<habitId, count>`; merge takes max per habit id.
- `applyRecords` writes `habits` (replace by id) and `habitLog` day maps.

- [ ] Write failing sync tests.
- [ ] Implement mapping/merge/apply and account wiring.
- [ ] Run mobile sync tests + workers API progress tests + shared validation typecheck.

### Task 4: Reminders and strings

**Files:**
- Create: `apps/mobile/src/i18n-habits.ts` (`habitsEn`, `habitsAr`)
- Modify: `apps/mobile/src/i18n.ts` (import/spread in both en/ar)
- Modify: `apps/mobile/src/reminders.ts` (habit reminder plan, `anyReminderOn`, `signature`)
- Test: extend `apps/mobile/test/habits.test.ts` or pure helper tests.

- [ ] Add English and Arabic strings for all habit UI and notification copy.
- [ ] Reminder loop: next 7 days, skip when due but done today, schedule at habit time, open `/habits/<id>`.
- [ ] Verify typecheck.

### Task 5: Habit screens and entry points

**Files:**
- Create: `apps/mobile/app/habits/index.tsx`
- Create: `apps/mobile/app/habits/[id].tsx`
- Modify: `apps/mobile/app/_layout.tsx` (Stack screens)
- Modify: `apps/mobile/app/(tabs)/journey.tsx` (today's habits card + FeatureGrid entry)
- Modify: `apps/mobile/app/(tabs)/home.tsx` (explore index entry)

- [ ] Habits hub: today's due checklist with tap-to-tick and counters, my habits list, custom habit input, library with category chips/search, scholar-review note, archived/paused states.
- [ ] Habit detail: repeat schedule (daily/chosen days/monthly day), target stepper, reminder toggle/time, 30-day history grid, consistency + streak, pause/resume, archive/restore, delete confirmation.
- [ ] Journey: "Today's habits" section summary with quick ticks and FeatureGrid "Habits" link.
- [ ] Home: add Habits to Your journey group.

### Task 6: Account data export

**Files:**
- Modify: `apps/mobile/src/account.ts` — add `exportAccountData(): Promise<unknown>` calling `authed('GET', '/auth/me/export')`.
- Modify: `apps/mobile/app/account.tsx` — add an "Export my data" action for signed-in users: write JSON to cache file, open system share sheet (`expo-sharing`); show failure message.
- Modify: `apps/mobile/src/i18n.ts` (or `i18n-habits.ts`? put in i18n.ts en/ar) — export strings.

- [ ] Implement export with graceful error handling and file share.
- [ ] Verify typecheck + manual/UI reachability.

### Task 7: Store release configuration

**Files:**
- Modify: `apps/mobile/app.json` — `ios.buildNumber` / `android.versionCode`, `ITSAppUsesNonExemptEncryption`, version aligned with native.
- Modify: `apps/mobile/ios/NOOR/Info.plist` — `ITSAppUsesNonExemptEncryption: false`.
- Modify: `apps/mobile/android/app/build.gradle` — release signing config reads upload keystore via `gradle.properties`/env, falls back to debug only when absent; versionName/versionCode aligned.
- Create: `docs/RELEASE_CHECKLIST.md` — store submission checklist, signing, environment keys, assets, privacy/legal URLs, what remains external (accounts, credentials, scholarly review).
- Modify: `docs/DEVELOPMENT_STATUS.md` — habit tracking + export + release readiness notes.

- [ ] Apply config edits.
- [ ] Validate `expo export` production bundles for ios + android.
- [ ] Attempt Android release build (`./gradlew assembleRelease` / `bundleRelease`) and verify artifact.
- [ ] Full workspace lint, typecheck, test.
- [ ] Simulator verification: reload Debug app via Metro, open habits via deep link, screenshot.

### Task 8: Final verification and report

- [ ] Run final checks and record exact results.
- [ ] Summarize completed work and remaining external blockers honestly.
