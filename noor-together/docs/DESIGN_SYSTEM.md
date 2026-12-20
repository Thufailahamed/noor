# Design system

[Visual review and implementation report](VISUAL_REFINEMENT.md) · [Simulator gallery](screenshots/refinement/index.html)

Tokens live in `packages/design-tokens`, components in `packages/ui`. In development builds, Profile → Design system (`/dev/showcase`) shows every component in either palette and either mode.

Related guides: [theme architecture](THEME_ARCHITECTURE.md), [typography](TYPOGRAPHY_GUIDE.md), [components](COMPONENT_LIBRARY.md), [motion](MOTION_DESIGN_GUIDE.md), [illustrations](ILLUSTRATION_GUIDE.md), [accessibility](ACCESSIBILITY_GUIDE.md), [screens](SCREEN_DESIGN_REGISTRY.md), [visual testing](VISUAL_TESTING_GUIDE.md).

## Colour

Two personal palettes, each with light and dark: **Azure Blue** and **Blossom Pink**. Stored keys remain `ocean` and `rose`. The mobile design tests verify contrast in all four combinations.

Components use semantic roles only:

| Role | Use |
| --- | --- |
| `feature` | Use memories, deen, future, learn, connect, play or calendar backgrounds with text and textMuted |
| `info`, `warning`, `premium`, `disabled`, `selected` | Feedback, subscription title and control states |
| `background`, `surface`, `surfaceMuted`, `surfaceRaised` | Page, cards, wells and inputs, raised thumbs |
| `text`, `textMuted`, `textSubtle`, `textOnPrimary` | Body, secondary, decorative only (never for required information), text on filled buttons |
| `primary`, `secondary`, `primarySoft` | Brand colour, icons and tints |
| `action`, `actionPressed` | Fills that carry text (primary buttons, FAB) |
| `primaryText` | Brand-coloured text and links |
| `accent`, `accentSoft` | Second emphasis, love and connection |
| `reward`, `rewardSoft` | Coins, Plus, in-development notes; seasons tint only these |
| `success`, `danger` and soft variants | Status |
| `border`, `borderStrong`, `overlay`, `shadow`, `stage` | Lines, scrims, elevation, the home stage |
| `husband`, `wife` and soft variants | Spouse identity, identical in both palettes |

Never use a raw hex in a screen. The exceptions are the home renderer's scene art and game cover gradients in `packages/content`, which are artwork, not UI.

## Space, shape, layout

- Space (4-point): 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Aliases `xxs` 4 … `xxl` 48, `gutter` 20.
- Radius: `xs` 8, `sm` 12, `md` 16, `lg` 20, `xl` 28, `pill`.
- Content width is capped at 640 so tablets get a centred column. Safe areas come from `react-native-safe-area-context` in `Screen`.
- Minimum touch target 44 pt; primary buttons are 52, medium 48.
- Elevation: `none`, `low`, `high`. One level of surface: do not nest cards.

## Icons

- One general library: Ionicons via `Icon`, always outline when unselected, filled when selected.
- Custom SVG for the brand: the five tab icons (`BrandIcon`: home, connect, play, journey, profile, 24 grid, 1.75 stroke, filled variant with a cutout) and the logo (`LogoMark`: arched doorway, two linked rings, a small light).
- No emoji in UI. The two emoji left in the Quran screen were replaced with icons and labels.
- Lucide or Phosphor were not added: Ionicons was already a dependency and covers every glyph used, so a second icon set would only add weight.

## Rules

- All copy comes from `packages/localization`. No product copy in components except the development showcase.
- Every animation and haptic respects reduce motion and the haptics preference.
- Use logical `start`/`end` so right-to-left layouts mirror.
- Unfinished features say so: `DevelopmentNote`, `ComingSoon`, "Soon" pills and disabled buttons with an accessibility hint. Nothing pretends to save.
- Use `Panorama` for the six editorial scenes and `GameCover` for the local game tiles. Retain theme-aware SVG art for utility states. Keep captions outside the image.
