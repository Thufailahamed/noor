# Visual testing guide

## Current simulator set

[Open the four-theme gallery](screenshots/refinement/index.html). The five tabs also include before and after pairs. [Review scope and gaps](VISUAL_REFINEMENT.md).

A local development build accepts `noortogether:///journey?previewTheme=rose-dark`. Replace the route and use `ocean-light`, `ocean-dark`, `rose-light` or `rose-dark`. The override changes rendering only. Settings still reports the stored mode. Open `noortogether:///home` to clear the override. Wait for data, fonts, transitions and Metro refresh banners to settle. Confirm the route and status bar in each capture. Keep personal answers, contact details and invite codes out of shared evidence.

## Matrix

Every redesigned screen should be checked in four combinations: Ocean light, Ocean dark, Rose light, Rose dark. Add a small phone (iPhone SE, 375 pt), a large phone (Pro Max, 440 pt), a tablet (iPad, content capped at 640 pt) and the largest accessibility text size.

## How to switch

- In the app: Profile → Theme (Ocean/Rose) and Settings → Appearance → Mode.
- In the iOS simulator: Features → Toggle Appearance, or `xcrun simctl ui booted appearance dark`.
- In the component catalogue (`/dev/showcase`): palette and mode switches at the top override the theme for that screen only.

## Running locally

1. `pnpm --filter @noor/api exec wrangler d1 migrations apply DB --local` (includes `0008_personal_theme.sql`).
2. Start the API and Metro (`.claude/launch.json` or `pnpm dev:mobile`).
3. Open the development client on the simulator.

## What was checked in Phase 2.1

On an iPhone 17 Pro simulator (iOS 26.5), with the local API and a seeded paired account:

| Screen | Ocean light | Ocean dark | Rose light | Rose dark |
| --- | --- | --- | --- | --- |
| Home | ✓ | — | — | — |
| Connect | ✓ | — | — | — |
| Today's question (revealed) | ✓ | — | — | — |
| Play | ✓ | — | — | — |
| Journey | ✓ | — | — | — |
| Profile | ✓ | ✓ | ✓ | — |

Screenshots: `docs/screenshots/phase-2-1/`.

Found and fixed during the pass: segmented thumb invisible (RTL check inside an animation worklet), low-contrast dark thumb, overlong "Objects in this room" tool label, Deen pattern too strong behind text, duplicate Play subtitle, mid-word wrap on Send love tiles (now shrinks to fit; re-check).

Not checked: Rose dark, small phone, tablet, Android, largest text size, onboarding and pairing screens on a device, decoration editor after the redesign. These remain to do before release.

## Automated checks

No screenshot-diff tooling exists in the repo. Adding one (for example Maestro flows or Storybook with a device snapshot runner) is recommended for the next phase.
