# Widget visual regression report (Phase 9)

**There is no automated visual regression for widgets.** No snapshot tests exist for SwiftUI
widget views or Glance layouts. What exists is a manual simulator pass with saved screenshots
in [`widget-screenshots/`](widget-screenshots/). Treat them as a baseline for the next manual pass,
not as a gate.

| Screenshot | Shows |
|---|---|
| `ios-home-prayer-pet.png` | Prayer Times medium + Our Pet medium on the home screen (after margin fix) |
| `ios-pet-after-feed.png` | Pet medium after the Feed intent (taken before the margin fix: name capsule clipped) |
| `ios-love-notes-medium.png` | Love Notes medium with excerpt allowed |
| `ios-love-canvas-small.png` | Love Canvas small |
| `ios-together-since-small.png` | Together Since small |
| `ios-thinking-of-you-small.png` | Thinking of You small |
| `ios-our-tasks-medium.png` | Our Tasks medium (system gallery preview) |
| `ios-signed-out.png` | Both placed widgets in the neutral signed-out state |
| `ios-privacy-center.png` | In-app Privacy Center |

## Known visual issues (open)

- **Love Notes large** leaves most of the card empty; needs a stationery-led layout.
- Pet action buttons are 28 pt tall (below 44 pt guidance) — see WIDGET_DESIGN_SYSTEM.md.
- Not checked: dark mode, tinted/clear home-screen styles (iOS 18+), Dynamic Type, Android at all.

## Recommendation

Add SwiftUI snapshot tests (render `NoorWidgetView` per kind × family × light/dark with fixture
snapshots) and Glance screenshot tests via Robolectric/Paparazzi before calling widgets
visually stable.
