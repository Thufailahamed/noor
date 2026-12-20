# Motion

Reanimated 4 for all component motion. Tokens in `motion`:

| Token | ms | Use |
| --- | --- | --- |
| `micro` | 140 | Press, toggle, thumb fade, pill |
| `standard` | 240 | Page dots, reveals, sheet scrim |
| `large` | 400 | Answer reveal, celebration lift |
| `celebrate` | 900 | Reserved for longer celebrations |
| `spring` | damping 18, stiffness 240, mass 0.8 | Press, tab and thumb feedback |
| `springGentle` | damping 22, stiffness 160 | Pairing celebration lift |

Screen transitions: stack `slide_from_right` 280 ms, tabs fade.

## Where motion is used

- Press: `PressableScale` springs to 0.97; tabs spring the icon and grow the pill.
- Entrance: `Appear` fades up list sections, stagger capped at six so long lists do not wait.
- Daily question: the partner's answer fades up after both have answered.
- Pairing: the empty seat pulses while waiting; a heart and celebration lift play once when linked.
- Segmented control: spring thumb.
- Home: ambient light and weather in the room, pausable from the home toolbar.

## Reduce motion

When the system setting or the in-app *Reduce motion* preference is on, `useTheme().reduceMotion` is true and components skip springs, pulses and entrances; the home scene stops ambient animation. Nothing depends on motion to convey state.

## Haptics

`useTheme().feedback`: `select` (tabs, chips, moods), `light` (taps), `medium` (placing furniture), `success` (answer sent, home saved, paired), `warning` (error toast, invalid move). All respect the *Haptics* preference.

## Sound

No sounds ship. There are no approved sound assets, and the brief asks that nothing autoplays. A sound preference can be added when assets exist.
