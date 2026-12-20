# Creative Studio accessibility notes

## Implemented in code

- Screens use shared UI primitives (`Button`, `IconButton`, `Chip`, `Segmented`, `Stack`, `Surface`, `Text`) with accessible labels where controls are icon-only or custom.
- Collage alternatives, template cards, photo tiles, film scene rows, profile buttons, gift rows, interactive book objects and globe points have explicit `accessibilityRole` / `accessibilityLabel` / selected-state hints where relevant.
- Memory Book offers static reading mode and automatic reduce-motion handling; every interactive object exposes a static labelled button and accessible reveal sheet.
- Film preview includes a labelled scrubber; controls have clear labels for play/pause/seek/scene navigation.
- Cards/invitations/gifts/film notices describe privacy and honest limits in text, not colour alone (gold/muted colours paired with text labels).
- Form fields use labels; errors are shown as text notices.

## Not verified / gaps

- No VoiceOver/TalkBack device walkthrough, Dynamic Type/responsive layout audit, keyboard/focus testing for web/admin, RTL layout test, or contrast audit on device.
- Some custom hit targets (SVG globe points, tiny gesture elements) are small; alternate lists/buttons are provided but still need accessibility QA.
- Motion reductions rely on theme `reduceMotion`/system setting; no per-animation opt-out beyond the book reader's static mode.
- Admin console accessibility is consistent with existing admin patterns but not separately tested.
