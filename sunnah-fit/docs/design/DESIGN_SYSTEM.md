# Design system

Sunnah Fit's visual identity is **premium, athletic, calm, intelligent, modern, trustworthy, motivational, inclusive and respectful of Islamic values**. It takes product-quality inspiration from Apple Fitness/Health, Cal AI, Fitbod, Strava, Nike Training Club, Whoop and MyFitnessPal while remaining an original identity.

## Brand

- **Name:** Sunnah Fit · **Company:** SynapX
- **Temporary bundle identifier:** `com.synapx.sunnahfit` (overridable via `APP_BUNDLE_IDENTIFIER`)
- **Scheme:** `sunnahfit`
- **Mark:** original vector emblem — a geometric arch framing an upward athletic peak/chevron with a small emerald dot. Files: `assets/branding/logo-mark.svg`, `app-icon.svg`, `splash-mark.svg`, `wordmark.svg`, generated PNGs in `assets/branding`, `apps/mobile/assets/images`, `apps/{admin,website}/public`.
- **Illustrations:** original SVG compositions (`WelcomeHeroIllustration`, `WorkoutIllustration`, `NutritionIllustration`, `RamadanIllustration`, `ScannerIllustration`, `ExerciseGuidePlaceholder`, `CoachAvatar`, `AchievementBadgeArt`). No stock photos, no copied logos, no cartoon style, no generic placeholder screens.
- **Avoid:** generic dashboard layouts, excessive gradients/glass, oversized empty cards, random decorative shapes, overuse of green, emoji navigation icons, inconsistent radii, overcrowded screens, unnecessary religious decoration, low-contrast text, web-like mobile screens.

## Colour tokens

Source of truth: `packages/design-tokens/src/index.ts`. Mobile consumes via `useTheme()`; admin/website mirror values as CSS variables in `globals.css`.

### Light theme

| Token | Value |
| --- | --- |
| Background | `#F6F8F7` |
| Surface / Surface Elevated | `#FFFFFF` |
| Surface Secondary | `#EEF3F0` |
| Text Primary | `#102019` |
| Text Secondary | `#607069` |
| Text Muted | `#65726C` (darkened from spec `#74817B` to satisfy AA small-text contrast on light surfaces) |
| Border | `#E1E8E4` |
| Primary / Primary Dark / Primary Soft | `#10B981` / `#047857` / `#DDF7EB` |
| Accent | `#C3F36B` |
| Success / Warning / Error / Information | `#16A34A` / `#D97706` / `#DC2626` / `#2563EB` |
| Gold / Soft Gold | `#A87B2A` / `#F7E8BF` |

### Dark theme

| Token | Value |
| --- | --- |
| Background | `#080D0B` |
| Surface / Elevated / Secondary | `#121A16` / `#19241E` / `#1D2923` |
| Text Primary / Secondary / Muted | `#F5F8F6` / `#A1B4A9` / `#94A79C` |
| Border | `#26372E` |
| Primary / Primary Dark / Primary Soft | `#34D399` / `#10B981` / `#12352B` |
| Accent | `#C3F36B` |
| Success / Warning / Error / Information | `#4ADE80` / `#FBBF24` / `#F87171` / `#60A5FA` |
| Gold / Soft Gold | `#D4AF67` / `#F7E8BF` |

### Nutrition & semantic colours

Calories `#10B981`, Protein `#538BFF`, Carbohydrates `#F59E42`, Fat `#A78BFA`, Water `#38BDF8`, Fiber `#84CC16`.

### Ramadan theme

Deep background `#081A17`, surface `#0C231F`, secondary surface `#102D27`, elevated `#153A32`, gold `#D4AF67`, soft gold `#F7E8BF`, emerald `#12B886`, text primary `#F7F4EA`, secondary `#B9CEC4`, muted `#9AB2A7`, border `#1F3D35`. Enabling Ramadan mode applies this palette app-wide via `ThemeProvider` and adapts the dashboard/nutrition meal structure.

## Typography

- **Headings:** Manrope (500/600/700/800) — `@expo-google-fonts/manrope`.
- **Body:** Inter (400/500/600/700) — `@expo-google-fonts/inter`.
- **Hierarchy (mobile):** display 48/52, displayCompact 40/44, title 30/36, section 22/28, cardTitle 17/23, body 15/22, supporting 13/19, caption 12/16, label 13/18.
- Dynamic type enabled (`allowFontScaling`, `maxFontSizeMultiplier` ~1.35–1.45); RTL `writingDirection` and default alignment handled in `AppText`.
- Admin/website load the same TTFs locally (`public/fonts`) to avoid network font builds.

## Spacing, radius, elevation, motion

- **Spacing (4pt):** 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- **Radius:** xs 4, sm 8, md 12, lg 16, card 20, feature 24, pill 999.
- **Elevation:** subtle shadow (`shadowOpacity 0.06`, radius 10, y 3) and raised (`0.12`, radius 18, y 8); cards otherwise rely on border + surface separation.
- **Motion:** fast 140ms, base 220ms, slow 360ms; spring `{damping: 18, stiffness: 220, mass: 0.8}`. `PressableScale` uses timing on press-in and spring on release. All animated components respect reduced motion (in-app + OS).

## Component library

All components are typed and documented with JSDoc in `apps/mobile/src/components`. Exports are grouped in `components/{ui,forms,feedback,charts,cards,navigation,illustrations,brand,animations}/index.ts`.

### Foundation (`components/ui`)

`AppScreen` (safe areas, scroll/view modes, keyboard avoidance, tab-bar clearance, footer), `AppHeader` (back/eyebrow/title/subtitle/right), `AppText` (variants, weights, tones, RTL, dynamic type), `AppIcon` (Lucide wrapper), `AppImage` (expo-image wrapper), `AppButton` (primary/secondary/outline/ghost/accent/danger/gold; sm/md/lg; loading/disabled/icon), `IconButton` (44pt min, badge, variants), `FloatingActionButton`, `AppCard` (default/elevated/inset/feature/dark/ramadan/outline), `SectionHeader`, `Divider`, `AppAvatar` (initials/color/image/ring), `Badge`, `Chip` (selectable, disabled), `StatusPill` (dot/icon/tones), `PressableScale`.

### Forms (`components/forms`)

`TextInput` (label, hint, error, icons, suffix, focus border, dynamic type), `PasswordInput` (visibility toggle), `SearchInput` (clear), `NumberInput`, `SelectInput` (bottom-sheet options), `DatePicker` (day stepper + jump today), `TimePicker` (24h hour/minute steppers), `ToggleSwitch`, `Checkbox`, `RadioGroup`, `SegmentedControl`, `Slider`, `Stepper`, `UnitSelector`, `WeightRuler` (ticks + slider, metric/imperial), `HeightSelector` (metric/imperial).

### Feedback & overlays (`components/feedback`)

`BottomSheet` (Modal + Reanimated + Gesture Handler drag-to-dismiss + keyboard/safe-area), `ConfirmationModal`, `AlertDialog`, `Toast`, `Snackbar`, `LoadingSpinner`, `SkeletonLoader` (pulsing), `EmptyState`, `ErrorState`, `OfflineBanner`, `FullScreenLoader`, `PermissionRequestCard`, `PremiumGate`, `PhaseTwoPreview`.

Global toasts: `useToast().showToast(message, {variant, actionLabel, onAction, durationMs})` from `providers/ToastProvider`.

### Charts (`components/charts`)

`CircularProgressRing` (animated SVG), `AnimatedCalorieRing` (Skia Canvas + derived arc path), `MacroProgressBar`, `NutritionBreakdown`, `HydrationProgress`, `WeeklyBarChart`, `LineChart` (SVG with touch/pointer tooltip + accessible summary), `ActivityHeatmap`, `ProgressComparison`, `AnimatedNumber`, `GoalProgressCard`.

### Domain cards (`components/cards`)

`DateStrip` (week selector with swipe, completion dots, jump-to-today), `MealCard`, `FoodItem`, `WorkoutCard`, `ExerciseCard`, `PrayerTimeCard` (timestamp countdown + expandable sample schedule), `FastingCountdownCard` (emerald/gold + ring), `RamadanDayCard` (neutral rest day), `AICoachCard`, `DailySummaryCard`, `StreakCard`, `AchievementCard`, `SubscriptionCard`, `RecommendationCard`.

### Navigation (`components/navigation`)

`PremiumTabBar`: Home, Nutrition, raised center Scan (58px emerald circle, white scan icon, shadow, haptic, press spring, accessible label), Fitness, Progress. Active tab gets soft pill background + bold primary icon/label. Hidden on all full-screen/auth/onboarding routes outside `(tabs)`. `CoachQuickButton` in tab headers and dashboard coach card keeps the AI coach accessible without overlapping navigation.

### Development showcase

`apps/mobile/app/settings/design-system.tsx` (development-only guard → redirect in production) displays tokens, brand/illustrations, typography, all buttons/cards/badges/chips, every form control, feedback/overlays, all charts and every domain card with interactive states.

## Interaction & state requirements

- Buttons: pressed scale/opacity, loading spinner, disabled opacity, accessibility state.
- Inputs: default/focus/error/hint/disabled states.
- Cards: default/elevated/inset/feature/dark/ramadan/outline.
- Lists/charts: loading skeletons, empty states, error retry, accessible labels and text summaries.
- Touch targets ≥ 44pt; icons paired with labels in navigation and primary actions.
- No dead controls: every control performs an action, navigates, or explains that it is upcoming.

## Web design language

- **Admin:** professional SaaS dashboard, light/dark themes with class toggle persisted in localStorage, emerald accents, collapsible sidebar (mobile drawer), responsive tables, search/filter/pagination via TanStack Query, custom SVG charts with tooltips, consistent `admin-card` / `admin-input` classes and CSS variable tokens.
- **Website:** dark midnight/emerald consumer-tech aesthetic, cream and lime accents, Manrope display + Inter body, original HTML/CSS phone previews of real Phase 1 screens, status badges distinguishing working/demo/upcoming, honest copy with no fabricated social proof, reduced-motion support and skip link.
