# Design System v3 (Phase 8.2)

Source of truth: `packages/design-tokens/src/index.ts` (tokens) + `packages/ui/src/*`
(primitives). This note records the 8.2 alignment; it does not introduce a second system.

## Personal themes (§8)

| Token | Azure Blue (ocean) | Blossom Pink (rose) |
| --- | --- | --- |
| primary | `#4263EB` | `#D45D8C` |
| dark primary (light-mode pressed/action) | `#304BC4` | `#B74472` |
| secondary | `#7796ED` | `#E8A0BB` |
| background | `#F7F9FE` | `#FFF8FB` |
| surface | `#FFFFFF` | `#FFFFFF` |
| elevated surface (`surfaceMuted`) | `#F0F4FF` | `#FFF0F6` |
| soft accent (`primarySoft`) | `#E8EEFF` | `#FCE8F0` |
| primary text | `#18243D` | `#392330` |
| secondary text (`textSubtle`) | `#64748B` | `#886879` |
| border | `#E2E8F4` | `#F1DCE6` |

Intentional deviations (contrast-driven, test-enforced ≥4.5:1 in `apps/mobile/test/design.test.ts`):
- Readable secondary text (`textMuted`) stays darker than the spec hex (`#475874` / `#704F60`); the spec secondary-text hex is used for `textSubtle` (never content that must be read). Blossom spec `#886879` on `#FFF0F6` is ≈3.9:1 and would fail AA as body text.
- Blossom action fill uses dark primary `#B74472` (spec primary + white text fails AA); `primaryText` stays `#9C3A63`.
- Dark schemes keep intentionally lightened primaries (`#9DB5FF` / `#F4A6C5`) — dark mode is designed, not inverted. Spec “dark primary” is applied as light-mode pressed/action.

Theme selection: manual only. `resolvePalette('auto', role)` now returns neutral Azure Blue
for everyone — preference is never inferred from role/gender. Existing `auto` users who
previously saw Blossom Pink will switch to Azure Blue on upgrade and can re-pick manually
(Onboarding → identity/theme, Settings → Appearance, Profile tab). Shared virtual-home
decorations are unaffected (season/shared palettes, independent of personal palette).

## Tokens inventory (unchanged structure)

- Spacing: 4pt scale (`space`), gutter 20, `maxContentWidth` 640.
- Radius: xs 8 → xl 28, pill. Elevation: none/low/high. Touch target: `minTouch` 44.
- Type: Plus Jakarta Sans (UI), Cormorant Garamond (display/editorial, OFL), Noto Naskh
  Arabic (Quran), Noto Sans Arabic (Arabic UI). Fixed line heights; `numeric` variant exists
  but finance displays should use tabular figures via `formatMinor` (see FINANCIAL report).
- Motion: micro 130 / standard 210 / large 340 / celebrate 900 ms; reduced-motion respected
  via `useReducedMotion` in ThemeProvider; haptics gated by user preference.
- Module palettes (shared, palette-independent): `deenPalette`, `ramadanPalette`,
  `memoriesPalette` + 10 `memoriesCollections`, `ourLifePalette` +
  `ourLifeModulePalettes`. These have no dark variants (known gap, P2/P3).

## Drift measured in 8.2 (platform audit)

702 hex literals in non-art mobile screens (worst: `deen/shared.tsx` 92, `memories/celebrations.tsx` 56),
113 `fontSize:` literals bypassing the type scale. Many are legitimate user-content palettes
(paper/template colours). Core tabs and `packages/ui` primitives are token-clean. Removing
drift is incremental work; new code must use tokens.

## Verification

`design.test.ts` asserts: explicit choice independent of role, auto = ocean, and ≥4.5:1
contrast for text/textMuted on background/surface/surfaceMuted/primarySoft/all feature
backgrounds, textOnPrimary on action/actionPressed, primaryText, warning/premium/danger/
success/reward pairs — for both palettes × both schemes. Passes after 8.2 token alignment.
Not verified: on-device rendering in all four palette×scheme combinations, increased text
sizes, tablets (no simulator/device run in 8.2 — see VISUAL_REGRESSION_REPORT.md).
