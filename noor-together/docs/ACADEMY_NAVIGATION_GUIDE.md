# Academy Navigation Guide (Phase 10.2)

The Academy lives in the existing `learn` module (`/learn/*`), reachable from the Journey tab.
No extra main bottom-tab was added. Every manifest screen is registered in
`apps/mobile/src/features/manifest.ts` and `src/features/modules/more.tsx`; `navigation.test.ts`
verifies copy keys, component registration and that every literal route resolves.

## Destinations (grouped in-product)

| Destination group | Routes | Purpose |
| --- | --- | --- |
| Discover | `/learn/dashboard`, `/learn/paths`, `/learn/path`, `/learn/catalog`, `/learn/search` | Editorial home, path/course discovery, search |
| Learn | `/learn/course`, `/learn/lesson`, `/learn/programs`, `/learn/program`, `/learn/daily`, `/learn/onboarding`, `/learn/preferences`, `/learn/my-learning`, `/learn/certificates` | Courses, lesson player, guided programs, daily lesson, optional setup, preferences, progress/certificates |
| Stories | `/learn/stories`, `/learn/story`, `/learn/simulations`, `/learn/simulation` | Published visual-novel stories and Conversation Simulator |
| Workshops | `/learn/workshops`, `/learn/workshop` (`?key=` detail, `?id=` run) | Guided couples workshops with private prep and explicit sharing |
| Practice | `/learn/skills`, `/learn/skill`, `/learn/labs`, `/learn/scenarios`, `/learn/scenario` | Skills Lab, deterministic labs, branching scenarios |
| Library | `/learn/library`, `/learn/journal`, `/learn/worksheets` | Marriage Library, private journal, worksheets and shared worksheet responses |
| Shared | `/learn/shared` (`?id=` optional) | Learn Together session from dashboard/intro or lesson |
| Support | `/learn/safety-resources` | Discreet, untracked safety and support information |

## Dashboard disclosure

The dashboard shows context-dependent sections (new learner onboarding CTA, continue learning,
today’s lesson, featured story, featured course, recommendations, current program, Learn Together
including honest unpaired state, practice row and personal space). All remaining destinations
are grouped behind “Explore all Academy destinations” so no single screen dumps 18 links.

## State and recovery rules

- Loading uses shared skeleton cards; errors show message + retry; search/filters show empty
  state with a way back.
- Lesson player never marks complete on open; completion requires explicit action at the final
  block. Progress resumes from stored `position`.
- Shared sessions: invited guest can Accept/Decline; host sees honest waiting state. Expired
  session shows 410-derived `expired` banner and a route to restart from the lesson. Leave ends
  the session for both without pressure.
- Workshops: list shows Continue when an open run exists; detail shows steps/privacy before
  invite; run shows private prep, explicit share actions, waiting/completion states and Leave.
- Story player fetches only the route’s kind (story vs simulation), shows retryable checkpoint
  save problem banner, resume from server checkpoint, and offers Replay from start.
- Modal dialog confirmations exist for opening an external/related tool (lesson action) and
  deleting a journal entry.
- Deep links validated by literal-route test; runtime route params are IDs/keys looked up
  server-side with 404 on unpublished/restricted content.

## Not verified / gaps

- Native Android back-button and iOS interactive-pop + scroll-position preservation were not
  run on devices/emulators (Blocked).
- Knowledge map/audio/workbook full navigation surfaces are not built (not advertised in the
  manifest).
