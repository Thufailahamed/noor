# Academy Design System (Phase 10.3)

Single source of truth: `packages/academy/src/design.ts` (`ACADEMY_DESIGN_TOKENS`,
`ACADEMY_PALETTE`, `ACADEMY_PATH_THEMES`, `academyPathTheme`, `PERSONAL_THEMES`,
`academyContrastRatio`). Mobile consumes via `apps/mobile/src/features/academy/theme.ts`,
`art.tsx`, `components.tsx`, `screens.tsx`, `immersive-screens.tsx`, `workshop-screens.tsx`.

## Visual direction

A warm editorial learning journal layered inside the user's personal theme (Azure Blue or
Blossom Pink). Academy surfaces use paper/ink tokens and per-path palettes; primary buttons,
inputs, sheets, status pills and personal hero backgrounds use the active personal app theme
(via shared `@noor-together/ui`), so both app themes remain visible inside the Academy. Dark
mode is a designed warm-charcoal surface, never an inversion.

## Palette & semantic tokens

Editorial palette: deepEmerald `#25463C`, forestGreen `#327A62`, sage `#80AC91`,
champagneGold `#C5A46D`, warmIvory `#FAF7EF`, softSand `#E8DDCD`, midnightNavy `#26334D`,
dustyRose `#B77D79`, mutedLavender `#A6A4C8`, terracotta `#C78D73`.
Semantic light/dark tokens define background, paper, paperMuted, border, borderStrong, text,
textMuted, accentText, emerald, forest, gold, selected, selectedBorder, overlay.

### Verified WCAG 2.1 contrast pairs (domain test, ≥4.5:1)

| Pair | Ratio |
| --- | --- |
| lightBody `#26334D` on `#FAF7EF` | 11.79 |
| lightMuted `#4D5A70` on `#FAF7EF` | 6.51 |
| lightAccent `#72551C` on `#FAF7EF` | 6.47 |
| lightEmerald `#25463C` on `#FAF7EF` | 9.71 |
| lightOnEmerald `#FAF7EF` on `#25463C` | 9.71 |
| darkBody `#F5F1E8` on `#192228` | 14.32 |
| darkMuted `#BDC9C4` on `#192228` | 9.47 |
| darkAccent `#E7CC93` on `#192228` | 10.34 |
| darkEmerald `#8FC8AA` on `#192228` | 8.46 |
| darkOnEmerald `#11171C` on `#8FC8AA` | 9.47 |

**Path themes:** all 20 paths have distinct light/dark `soft`, `softAlt`, `accent`, `secondary`,
`ink` + motif label (foundations arch, preparing compass, newlywed home, communication
conversation, emotional-intelligence bloom, conflict bridge, appreciation bloom, rights lantern,
financial-harmony coins, peaceful-home home, family-inlaws hearth, intimacy-wellbeing bloom,
parenthood-prep sprout, islamic-parenting sprout, long-distance horizon, difficult-times sunrise,
faith-together lantern, career-marriage mountain, lifelong sunrise, safety shield). Domain test
asserts every path accent meets ≥4.5:1 on light/dark paper and soft.

## Typography

- UI: Plus Jakarta Sans (existing licensed font). Editorial headings: Cormorant Garamond via
  `Text variant="editorial"`/`display` (large editorial page titles, course titles, lesson
  headings, section headers); body/reading Plus Jakarta Sans.
- Arabic token Noto Naskh Arabic for future verified Arabic; no fabricated Arabic religious text.
- Scale: caption 12, small 14, body 16, reading 17 (1.55–1.62 line-height), card title 20,
  headline 28, display 34. Lesson player also offers standard/large text toggle (16/19 base).

## Structure, motion, elevation

- Spacing 4/8/12/16/24/32/48; gutter 20; reading width 680. Radii: control 12, card 16,
  editorial 22–26, pill 999. Motion: 0 reduced, 120 fast, 220 base, 360 slow ms; local Reanimated
  presses (`PressableScale`) and character animation honour reduced motion.

## Components (`apps/mobile/src/features/academy/components.tsx`)

- `AcademyHero`: editorial hero with ornament (`MemoriesSprig`), serif title, path/personal soft
  background, optional themed cover thumbnail; used on dashboard, paths, path, catalog, course,
  lesson, scenarios, programs, daily, library, search, journal, worksheets, my learning,
  certificates, preferences, safety, story/workshop headers.
- `EditorialSection`: serif section heading + small rule + subtitle/action.
- `StatStrip`: quiet pill stats.
- `CourseCard`: featured (cover 162, serif title 29), standard (cover 118), compact horizontal
  carousel card (238 wide); path-theme labels, meta pills, optional progress, audience line.
- `PathCard`: cover header, path theme label/status pill, serif title, topics, progress/availability
  and authored-in-review honesty.
- `FeatureTile`: illustrated practice tile with motif cover + icon.
- `EditorialNotice`, `ThemeMotifBadge`.
- **Original artwork (`art.tsx`):** `AcademyCover` now supports **19 motifs** and all 20 path
  palettes in light/dark, `compact` (96×64) and full-width variants, plus accessibility labels;
  no stock images, no sacred calligraphy, no Allah/Prophet depiction.

## Motion & accessibility rules

Tap-only interactions (no drag-only), radio/checkbox roles, `accessibilityLiveRegion` feedback,
text switch, transcript-first media labels, reduced-motion character/scene freeze, dynamic type
support via shared Text limiting multipliers, and all screen copy keys present in localization.
Device screen-reader/RTL/large-text visual QA remains Blocked.
