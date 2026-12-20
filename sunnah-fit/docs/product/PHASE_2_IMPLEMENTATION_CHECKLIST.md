# Phase 2 — Premium UI/UX redesign checklist

> Working implementation checklist for the Phase 2 redesign. It is updated as work lands so a future session can resume from any unchecked item. Status definitions: `done`, `in progress`, `queued`, `not applicable`.

## 1. Baseline audit (completed)

### What existed

- Expo SDK 58 / React Native 0.88 mobile app with 84 route files, Expo Router, Zustand + SQLite persistence, TanStack Query, Reanimated, Skia, SVG and Expo Image.
- Semantic theme provider (`light` / `dark` / `ramadan`) backed by `@sunnahfit/design-tokens`.
- 60+ reusable components, custom five-destination tab bar with raised Scan action.
- Working local flows: demo/email auth, 25-step onboarding, dashboard, nutrition logging, scanner sample flow, fitness + active workout, Ramadan/fasting, coach demonstration, progress, challenges, profile/settings, subscription preview.
- Phase 1 verification: 132 tests, 14 typechecks, 0 lint issues, iOS simulator build + Maestro smoke flow.

### Gaps identified against the Phase 2 reference direction

| Area | Baseline issue | Phase 2 direction |
| --- | --- | --- |
| Colour tokens | Primary brand was `#10B981`; surfaces `#F6F8F7`; muted text failed small-text contrast; Ramadan palette lighter than target | Adopt the Phase 2 emerald/lime semantic palette, accessible muted text, deep Ramadan palette and shared nutrition colours |
| Typography | Scale lacked display XL, screen title, body large and data label variants; numbers were not tabular | Manrope headings + Inter body with complete scale, tighter tracking, `tabular-nums` support |
| Spacing/radii | Missing 28/56 spacing and input/sheet/image radii; screen padding fixed at 20 | Add tokens; responsive 16px padding under 360px width |
| Brand mark | Dark tile mark used inside light headers; wordmark included an extra company line in headers | Single refined standalone mark for headers, tile for app icon/splash, compact wordmark |
| Photography | No food or fitness photography; all imagery was vector placeholder art | Original asset structure + locally bundled Pexels-licensed WebP photography with manifest and fallbacks |
| Home | Dashboard-style stack of white cards; ring centered alone; no photo workout card; no hydration glasses | Reference-led composition: brand header, greeting + streak, calendar, dark emerald nutrition card, compact prayer row, hydration row with glasses, panoramic workout photo card, secondary insights |
| Navigation | Pill background around active icon, 58px scan button, flat surface | Cleaner white/dark bar, subtle divider, 64px deep-emerald scan button, animated active state, safe-area handling |
| Nutrition | Large white summary card + stacked meal cards + tools grid | Editorial overview: segmented macro bar, large calories/target + lime remaining badge, flat meal list with food thumbnails + quantity steppers, add-food sheet, swipe/undo |
| Scanner result | Multiple stacked cards after illustration placeholder | Full-bleed meal photograph, overlapping rounded sheet, review heading, portion stepper, macro row, edit ingredients, Save meal CTA |
| Fitness | Weekly card + generic recommended card + illustration rows + filter card | Cinematic photo hero with lime CTA, horizontal category chips, compact photo rows, program/quick/equipment/Ramadan sections, advanced filters in sheet |
| Active workout | Placeholder illustration dominated the fold; rest timer was an inline inset card; fabricated calorie burn shown at completion | Distraction-free player, photo/guide area, thumb-reach controls, large rest timer with ring/+15s/skip/pause, completion celebration without fabricated calorie burn |
| Ramadan | Stacked white/emerald cards, no dedicated dashboard composition | Deep emerald dashboard with original arch/crescent/mountain hero, lime countdown, Suhoor/Iftar photo cards, hydration bar, secondary Ramadan sections |
| Progress | White cards with simple line chart and multiple goal cards | Reference analytics: period pills, weight card with lime change badge + interactive area chart, weekly workout bars, recent records, additional polished visualizations |
| Coach | Generic chat + text-heavy cards | Coach identity header, polished bubbles/typing state, photo-rich structured cards, refined composer |
| Onboarding/auth | Functional but inherited old tokens/illustration hero | Photo-led welcome, focused single-question onboarding, animated progress bar, refreshed controls and summary |
| Paywall | Preview card + benefit grid + plan cards | Photo-led emerald/lime premium hero, concise benefits, plan selector, clear truthful purchase copy |
| States | Skeleton/empty/error primitives existed but screens used inconsistent gaps/tones | Unified skeleton, empty, error, offline and permission states using Phase 2 tokens |
| Accessibility | Many labels existed; some tabular values and new photo cards needed explicit accessible summaries | Preserve labels, add accessible photo/chart summaries, ≥44pt targets, reduced-motion support |
| Performance | No image caching strategy; JS timer in `AnimatedNumber` | Expo Image caching/transitions, memory-conscious assets, Reanimated/native-thread animations where practical |

### Baseline screenshots

Saved under `docs/design/screenshots/baseline/`:

- `01-home-light.png`
- `02-nutrition-light.png`
- `03-fitness-light.png`
- `04-progress-light.png`
- `05-ramadan-home.png`
- `06-ramadan-hub.png`
- `07-scanner-result.png`

## 2. Foundation

- [ ] Update `@sunnahfit/design-tokens` — light/dark/Ramadan semantic colours, nutrition colours, spacing, radii, typography, motion
- [ ] Update `ThemeProvider` to expose `nutrition` colours and motion tokens
- [ ] Refine brand symbol, wordmark, app icon, adaptive icon and splash assets
- [ ] Add mobile asset registry + `Photo`/`FoodImage`/`WorkoutPhoto` components with caching, transitions and fallbacks
- [ ] Add `ASSET_MANIFEST.json` and `PHOTO_CREDITS.md`
- [ ] Refine `AppText` (new variants, `tabular` prop) and typography docs
- [ ] Refine buttons, cards, inputs, badges, chips, segmented control, stepper, bottom sheet
- [ ] Redesign bottom navigation (`PremiumTabBar`)
- [ ] Add shared motion helpers and celebration animation
- [ ] Add `+15s` rest timer action to workout store

## 3. Screen-by-screen status

| Screen / flow | Route | Status | Notes |
| --- | --- | --- | --- |
| Splash | `app/index.tsx` | queued | Photo/brand splash with refined mark |
| Welcome | `(auth)/welcome.tsx` | queued | Full-bleed athletic photography + dark overlay |
| Intro | `(auth)/intro.tsx` | queued | Refined slides using new brand/photos |
| Sign in / Sign up / Forgot / Reset / Verify | `(auth)/*` | queued | Token refresh, auth hero, inline validation |
| Onboarding (25 steps) | `(onboarding)/step/[step].tsx` | queued | Animated progress, refreshed cards/controls, summary |
| Home dashboard | `(tabs)/home.tsx` | queued | Reference-led redesign; Ramadan mode variant |
| Nutrition | `(tabs)/nutrition.tsx` | queued | Editorial overview, photo meal rows, steppers, add sheet |
| Scanner camera | `scanner/index.tsx` | queued | Immersive camera, modes, sample path |
| Scanner result | `scanner/result.tsx` | queued | Photo-led review sheet, portion, macros, save CTA |
| Food search / food detail | `nutrition/food-search.tsx`, `nutrition/food/[id].tsx` | queued | Food thumbnails, refined layout |
| Nutrition secondary | `nutrition/*` | queued | Recent, favourites, history, report, custom food, previews |
| Fitness | `(tabs)/fitness.tsx` | queued | Photo hero, category chips, photo rows, sections |
| Workout detail / programs / exercises | `fitness/*` | queued | Photo heroes, refreshed cards |
| Active workout | `fitness/active/[workoutId].tsx` | queued | Distraction-free player, rest timer overlay, +15s |
| Workout complete | `fitness/complete.tsx` | queued | Celebration, stats, no fabricated calorie burn |
| Ramadan dashboard | `ramadan/index.tsx` + home variant | queued | Dedicated deep-emerald cinematic experience |
| Ramadan secondary | `ramadan/*`, `fasting/*` | queued | Suhoor/Iftar logging, planner, calendar, preferences |
| Progress | `(tabs)/progress.tsx` | queued | Weight chart, workout bars, records, analytics |
| Progress secondary | `progress/*` | queued | Weight log, reports, achievements, previews |
| AI Coach | `coach/index.tsx` + `StructuredCoachCard` | queued | Coach header, rich cards, composer |
| Challenges | `challenges/index.tsx` | queued | Token refresh + polished cards |
| Profile | `profile/index.tsx`, `profile/edit.tsx` | queued | Refined avatar, stats, upgrade card |
| Settings | `settings/index.tsx` + nested settings | queued | Grouped rows, switches, consistent icons |
| Subscription paywall | `subscription/index.tsx` | queued | Photo-led premium hero, plans, truthful copy |
| Notifications / Prayer / Legal | `notifications/*`, `prayer/*`, `legal/*` | queued | Token/component refresh |
| Dashboard customize | `dashboard/customize.tsx` | queued | Refreshed controls |
| Design system showcase | `settings/design-system.tsx` | queued | Light/dark/Ramadan + all states |

## 4. Quality, animation, accessibility and performance

- [ ] Motion tokens centralised and applied to rings, bars, numbers, tabs, calendar, sheets, completion
- [ ] Hydration glasses fill animation + undo
- [ ] Haptics on date selection, water logging, portion changes, set completion, meal confirmation, onboarding completion
- [ ] Reduced-motion respected for all new animations
- [ ] Skeleton, empty, error states refreshed on primary screens
- [ ] Light and dark mode verified on primary screens; Ramadan mode verified
- [ ] Accessibility labels/roles/states on new components; chart summaries
- [ ] Responsive check across 320–430 logical widths (layout logic + simulator spot checks)
- [ ] Expo Image caching/transition/placeholder; asset budget checked
- [ ] Design system docs updated (`DESIGN_SYSTEM`, `COLOR_SYSTEM`, `TYPOGRAPHY`, `COMPONENTS`, `MOTION`, `ASSETS`, `ACCESSIBILITY`)
- [ ] `PHASE_2_STATUS.md` written with honest evidence and limitations

## 5. Verification

- [ ] `pnpm typecheck`
- [ ] `pnpm lint`
- [ ] `pnpm test --force`
- [ ] `pnpm build`
- [ ] Native iOS simulator Release build
- [ ] Maestro smoke flow updated + passing
- [ ] Phase 2 screenshots captured and reviewed (`docs/design/screenshots/phase-2/`)
- [ ] Regression walkthrough: auth demo, onboarding, food logging, portion adjust, hydration, weight, workout + rest timer, scanner, Ramadan mode, date selection, theme switch, persistence, subscription preview, profile prefs
