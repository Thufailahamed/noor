# Typography

## Faces

| Use | Face | Why |
| --- | --- | --- |
| Display, question cards, editorial | Cormorant Garamond SemiBold | Warm, literary, distinct from UI text |
| UI and body | Plus Jakarta Sans 400–800 | Rounded, legible at small sizes, wide weight range |
| Arabic UI | Noto Sans Arabic 400/700 | Matches Plus Jakarta's weight and x-height |
| Quran text | Noto Naskh Arabic | Reserved for verified Quran text only; no Quran text ships yet |

Fonts load with `expo-font` in `app/_layout.tsx`. A font error does not block launch; the system font is used.

`Text` switches to the Arabic UI face automatically when the locale is right-to-left.

## Scale (`type` tokens)

| Variant | Size / line | Weight |
| --- | --- | --- |
| `display` | 38 / 44 | Cormorant 600 |
| `title` | 30 / 38 | Jakarta 700 |
| `headline` | 22 / 28 | Jakarta 700 |
| `heading` | 20 / 27 | Jakarta 600 |
| `cardTitle` | 17 / 24 | Jakarta 600 |
| `body` | 16 / 24 | Jakarta 400 |
| `small` | 14 / 20 | Jakarta 400 |
| `caption` | 12 / 16 | Jakarta 500 |
| `label` | 12 / 16, uppercase, tracked | Jakarta 700 |
| `button` | 16 / 20 | Jakarta 600 |
| `numeric` | 34 / 40 | Jakarta 800 |

## Dynamic type

Text scales with the system setting. Sizes of 28 and up cap at 1.3×, smaller text at 1.8×, so large titles do not push content off screen. Short tile labels may also shrink to 75 % instead of breaking inside a word.

## Rules

- `textMuted` for secondary text; `textSubtle` only for decoration.
- Never set a font family in a screen; use a variant and `weight`.
- No Arabic or religious text is generated. Arabic shown in the showcase is a type specimen.
