> The [Lulu implementation notes](LULU.md) supersede the companion status below. The following snapshot records the original baseline.

# Progress

Updated 2026-12-15. "Tested" means automated tests unless said otherwise.

| Feature | Status | Reused | New | Tests | Limits and remaining |
| --- | --- | --- | --- | --- | --- |
| Quran features | Carried over | All of NOOR | Links from Learn and Home | Inherited tests pass | Server features need this app's API deployed |
| Independent identity and data | Done | Worker source | IDs, scheme, API config | Dry-run deploy | No icon or splash art |
| Design palette | Partial | Shared tokens | `design.ts` | Contrast | Hard-coded colours remain |
| Character | Partial | reanimated | Lamb, light, moods | Dialogue, rules | Temporary art |
| Onboarding | Built | Location, notifications | 10 steps | None | Prayer method via settings screen; no routine times |
| Home, Companion, World | Built | Prayer, reading data | Screens | None | Companion is fixed questions, not AI |
| Salah record | Built | Prayer times | Statuses, voluntary prayers | Logic | No past-day editing or calendar view |
| Habits | Built | Notifications | 150+ candidates, schedules, pause, archive, reminders | Logic | No checklists, durations or prayer-relative times; no quiet hours |
| Daily journey | Built | Prayer, khatam, hifz | Fixed rules | Logic | Ignores work schedule and available time |
| Duas and tasbih | Carried over | NOOR | Links | Inherited | No audio or personal collections |
| Learning academy | Not built | | | | Needs reviewed lessons |
| AI chat, memory, voice | Not built | AI Study only | | | See AI_ARCHITECTURE.md |
| Inventory, adventures, seasons | Not built beyond three cosmetics and four places | | | | |
| Ramadan mode in companion, journal, widgets | Not built beyond inherited Ramadan and reflections | | | | |
| Subscriptions | Code carried over | RevenueCat | New entitlement name | Inherited | No products; paywall copy still describes NOOR's offer |
| Admin and content review | Not built | | | | |
| Android build | Not attempted | | | | |

## Checked by hand

iPhone 17 simulator, release build, 2026-12-15: onboarding, Home, ticking a prayer, Journey, Companion, Learn, World, Habits, Quran list and surah reader, and the Prayer screen.

Not checked: companion question chips, habit detail, Arabic and right-to-left layout, dark mode, audio playback, notifications, and Android.
