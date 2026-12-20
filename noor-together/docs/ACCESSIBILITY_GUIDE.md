# Accessibility guide

Target: WCAG 2.2 AA.

## Contrast

Measured with the WCAG relative-luminance formula against the values returned by `themeColors()`.

| Theme | text / bg | muted / bg | muted / well | on-action | brand text / bg | brand text / soft | reward / soft | danger / bg |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ocean light | 13.33 | 5.19 | 4.88 | 5.23 | 6.02 | 5.01 | 4.74 | 6.36 |
| Ocean dark | 16.28 | 8.76 | 6.45 | 7.70 | 7.77 | 5.34 | 7.64 | 10.46 |
| Rose light | 10.12 | 4.86 | 4.55 | 4.81 | 6.00 | 4.86 | 4.74 | 6.33 |
| Rose dark | 16.00 | 8.72 | 6.39 | 8.48 | 8.50 | 5.76 | 7.64 | 10.39 |

Deviations from the brief, all to reach 4.5:1:

- Rose light primary `#CE638E` with white text is 3.62:1. Text-bearing fills (`action`) use the brief's pressed tone `#B84D77` (4.81:1); pressed becomes `#A3426A`. `#CE638E` is still used for icons, rings and tints.
- Rose light muted text `#987287` is 3.99:1 on the background; `#8A6479` is used (4.86:1).
- Ocean light muted text `#63748E`: `#5B6C87` is used so it also passes on `surfaceMuted` (4.88:1).
- Brand-coloured text (`primaryText`) is darker than `primary` in light mode (`#3A5DB3`, `#9E4068`) so eyebrows on tinted cards pass.

`textSubtle` is decorative only and is not used for required information.

## Touch and layout

- Minimum target 44 × 44 pt; buttons 48–56 pt; calendar cells 48 pt.
- Logical `start`/`end` throughout; back chevrons and the segmented thumb mirror in RTL. RTL has not been tested with a translated language (none exists yet).
- Content width capped at 640 pt on tablets.

## Screen readers

- Every icon button has a label; decorative icons and illustrations are hidden.
- Roles: tabs (`tablist`/`tab` with selected state), radios for theme, role and plan, `progressbar` for progress, header role on titles.
- Combined labels on cards (game: title, meta, status; couple avatars: "A and B"; question state is announced politely).
- Disabled features carry an accessibility hint saying why (e.g. purchases not enabled).

## Text size

System text size is honoured: titles cap at 1.3×, other text at 1.8×. Short tile labels may shrink to 75 % rather than break inside a word.

## Motion and haptics

Reduce motion (system or in-app) removes springs, pulses, entrances and ambient home animation. Haptics can be turned off. No information depends on motion, sound or colour alone: spouse colours always come with a name or initial.

## Not yet verified

- VoiceOver and TalkBack walkthroughs on device.
- Largest accessibility text sizes on the home and decoration screens.
- Automated accessibility linting.
