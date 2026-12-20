# Illustration guide

## Inventory

The registry in `packages/ui/src/artwork.tsx` pairs original generated WebP illustrations with the existing theme-aware SVG set in `illustrations.tsx`. Use the static imports so Metro includes only local assets. The large scenes use 760 × 332 crops, game tiles use 304 × 304. Set the height to undefined when sizing React Native Image by width and aspect ratio, or the intrinsic raster height can stretch the layout.

Two original atlases were generated with ImageGen, then split and encoded with cwebp at quality 86. The first has four rows of four square miniature still lifes. The second has three rows of two panoramic scenes. For additions, keep a warm side light, softly textured ceramic forms and a centered subject. Exclude text and religious inscriptions. Inspect seams, encode with a small inset, register the file, then inspect light and dark crops in the showcase. Keep shop previews tied to real inventory.

### Vector library

| Name | Shows | Used on |
| --- | --- | --- |
| `together` | Arched doorway with two overlapping circles in the spouse colours | Welcome, login, intro page 1 |
| `discover` | Two speech bubbles, one with a heart | Intro page 3, question empty states |
| `play` | Two tilted cards (heart, sparkle) | Intro page 4, game empty states |
| `grow` | Seedling in a pot under a crescent | Intro page 5 |
| `pairing` | Two people joined by a dotted arc and a heart | Invite |
| `waiting` | Hanging lantern | Join, waiting states |
| `celebrate` | Two linked rings with hearts and confetti | Pairing complete, onboarding complete |
| `memories` | Stacked photographs | Journey, memories |
| `goals` | Hill with a path and flag | Journey, future |
| `deen` | Arched doorway with an eight-point star and crescent | Journey, Our Deen |
| `learn` | Open book | Journey, learning |
| `premium` | Arch with a gift box | Paywall |
| `mail`, `notifications`, `secure`, `calendar`, `pets` | Envelope, bell, shield, calendar, small cat | Verify email, permission prompts, privacy, calendar, pets |
| `offline`, `error`, `empty` | Cloud, cloud with a mark, open box | State screens |

Also: `MoodFace` (nine moods), `GameCover` (original cover with a vector fallback for new IDs), `GeometricBand` (a quiet eight-point star band for faith screens, decoration only), `LogoMark`.

The virtual home uses the existing raster scene (`assets/salon-v1.png`, `assets/hearth-v1.png`) and the layered renderer from Phase 2. It was not changed.

## Rules

- Draw with theme tokens; never hard-code UI colours in a drawing.
- Decorative drawings are hidden from screen readers; meaningful ones take a `label`.
- No calligraphy, Quran text or religious phrases are generated as art.
- Keep private photos private: no user media is sent to design or AI services.

## Missing artwork (honest list)

- Room illustrations for bedroom, reading room, kitchen, garden and courtyard: shown as locked tiles with icons.
- Pet artwork, memory recap art, seasonal (Ramadan, Eid) scene variants.
- App icon and native splash refresh to match `LogoMark`.
