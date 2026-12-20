# NOOR Wave: design

Wave is a night sky. It is always dark, whatever the app's theme, because it is made for Fajr, Tahajjud and quiet rooms.
In the Quran readers it does the opposite and takes the reader's own colours, so the page stays the page.

## Foundations

- **Tokens** are in `src/wave/tokens.ts`: colours, type styles, and one sky for each kind of wave (`IDENTITY`). Screens
  use tokens, not literal colours.
- **Type** uses the app's fonts. The serif is for names of waves and titles only. Arabic titles use the system Arabic face.
- **Shape**: small corner radii, thin lines and open space. Lists are lines on the sky, not stacks of cards. Gold is for
  the one main action.
- **No** blurred glass, dashboards, confetti, emoji, invented numbers or congratulation for worship.

## Components

`ui.tsx` holds the pieces: `WavePage`, `W` (text), `Row`, `WaveButton`, `WaveIconButton`, `NavRow`, `SettingRow`,
`Choices`, `Notice`, `Empty`, `Skeleton`, `RemoteView`, `Confirm`, `IdentityMark`, `Lantern`, `Glyph`. `parts.tsx` holds
wave rows, the featured wave and the session strip. `field.tsx` draws the sky behind a wave.

`RemoteView` shows every state of something that comes from a service: loading, empty, offline, unavailable and failed.
Use it for anything remote, so no screen is left blank.

## Motion

Only the globe moves by itself. It is still under the phone's reduced motion setting, Wave's own setting, or the "Still"
quality. The host applies system reduced motion and low power in `globe/index.tsx`.

## Accessibility and language

- Text meets WCAG AA contrast on its background; a test checks every token pair.
- Reading text grows without limit. Titles, the timer and the one-line reader status have a limit, so that they are not cut.
- Touch targets are at least 44 points. The dial is read as one value, and decorative icons are hidden from screen readers.
- Arabic is complete, and a test keeps both languages at the same keys. `useWaveDirection` decides direction for every
  row. Do not combine it with `useDirection`: the layout would turn twice.
