# Widget Design System

- 14 themes with light and dark palettes in `packages/widgets/src/themes.ts`; free: Azure Blue (`#4263EB` / `#E8EEFF` /
  `#F7F9FE` / `#18243D`), Blossom Pink (`#D45D8C` / `#FCE8F0` / `#FFF8FB` / `#392330`), Warm Ivory, Emerald Deen,
  Ramadan Nights. Text/background contrast ≥ 4.5:1 is asserted by unit tests for every palette.
- Appearance: `system` follows the device; iOS uses the environment colour scheme, Android uses day/night `ColorProvider`s.
- Typography: system fonts in widgets (custom fonts would add extension size). Arabic prayer names use the system Arabic face;
  no decorative Arabic lettering is drawn.
- Touch targets: interactive controls appear only on medium and larger sizes. They are **smaller than the 44 pt / 48 dp platform guidance**: on iOS pet care buttons are 72×28 pt and task rows are full-width × 28 pt; on Android task rows are 36 dp tall (gesture tiles 48 dp, iOS gesture tiles 44 pt meet the guidance). Home-screen widgets accept smaller targets than apps, but this is an open accessibility item, not a met target (see PHASE_9_REPORT.md).
- Premium affects designs only (themes, accents). Data — including all religious information — is never gated.
- Seasonal collections (10) are listed for the gallery; they reuse the same palette structure.
