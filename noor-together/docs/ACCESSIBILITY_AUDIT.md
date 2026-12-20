# Accessibility Audit (Phase 8.2)

Method: code audit (labels/roles/touch targets/contrast tokens) + existing tests.
**No VoiceOver/TalkBack, dynamic-type, or device pass was run in 8.2** — this report does
not claim WCAG compliance (§57).

## Verified in code/tests

- Contrast: token test enforces ≥4.5:1 for text/textMuted/action/primaryText/warning/
  premium/danger/success/reward across both palettes × both schemes
  (`apps/mobile/test/design.test.ts`, passing after 8.2 token alignment).
- Touch targets: `minTouch` 44 token; IconButton defaults and Shopping Mode large rows
  respect it in spot checks.
- Reduced motion: `ThemeProvider` combines user setting with system `useReducedMotion`;
  animations use shared motion tokens with interruptible springs.
- Haptics gated by user preference (ThemeProvider `haptics` flag).
- Custom controls carry `accessibilityRole`/`accessibilityLabel` widely (gallery tiles,
  editor layer selection, theme previews as radios, chips/buttons via primitives).
- Charts: finance screens pair charts with numeric summaries/lists (money amounts are
  text, not colour-only); status uses icons+text in most rows (spot-checked).
- Arabic/Quran text uses dedicated fonts (Noto Naskh/Sans Arabic) with generous line
  height (`type.quran` 26/48).

## Gaps / risks

- Canvas editors (Creative Studio) rely on drag gestures; numeric nudge/resize/rotate
  buttons exist as the non-drag alternative, but no screen-reader canvas pass was done.
  Layer list (`chip`/`IconButton` labels) is the accessible path — unverified with VoiceOver.
- Calendar month grids are custom views; keyboard/screen-reader navigation order unverified.
- Dynamic Type: fixed line-height tokens prevent clipping by design, but largest system
  sizes were not run (overflow in dense finance/tool rows is the known risk pattern).
- `fontSize:` literals (113) bypass the type scale — they don't scale with the app's
  text settings the same way token text does.
- Colour-only signals: spouse identity colours are always paired with names/avatars by
  convention (documented in Theme type) — spot-checked, not exhaustively audited.
- RTL: layout uses logical flex spacing in most primitives, but no Arabic-locale device
  run (§58) — mirroring, Arabic shaping in inputs, and editor RTL text are unverified.

## Required before any compliance claim

VoiceOver (iOS) + TalkBack (Android) passes per flagship flow, largest-text-size matrix,
reduced-motion on-device check, RTL Arabic run, canvas-editor alternative-controls pass.
Status: **Blocked (no device session in 8.2)**, critical *token-level* contrast is enforced.
