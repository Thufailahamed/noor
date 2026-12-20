# Theme architecture

## Model

A person's look is three personal preferences, stored per user in `user_preferences` and never shared:

| Field | Values | Default |
| --- | --- | --- |
| `appearance` | `system`, `light`, `dark` | `system` |
| `palette` | `auto`, `ocean`, `rose` | `auto` |
| `role` | `husband`, `wife`, `null` | `null` |

`season` (`default`, `ramadan`, `eid`) stays as before and only tints the reward colour.

`role` is chosen explicitly on the onboarding *Make it yours* screen or in Settings → Appearance. It is never inferred from a name, email or photo. "Prefer not to say" stores `null`.

`palette: 'auto'` resolves through `resolvePalette(palette, role)`: wife → Blossom Pink, anyone else → Azure Blue. Choosing a palette stores it explicitly, so either spouse may use either theme. "Use the theme for my role" sets it back to `auto`.

## Flow

1. `app/_layout.tsx` reads `me.preferences` and passes `appearance`, `season`, `palette`, `role`, `reduceMotion` and `haptics` to `ThemeProvider`.
2. `ThemeProvider` resolves the scheme (system appearance when `system`), the palette, and returns `{ colors, scheme, palette, reduceMotion, tap, feedback, spouseColor }`.
3. `usePreferences()` (in `src/lib/hooks.ts`) updates the cached `me` immediately and rolls back if the server refuses, so a theme change is instant.
4. The status bar and the native root background (`expo-system-ui`) follow the theme. Sheets, dialogs, toasts and the tab bar read the same context.

## Spouse colours

`husband` and `wife` colours are the same in both palettes, so a spouse's colour does not change when their partner switches theme. `spouseColor(role)` returns the colour, or the neutral primary when the role is `null`. Spouse colour is never the only signal: answers, moods and avatars always carry a name or initial.

The couple summary (`GET /users/me` → `couple.partner.role`) exposes the partner's role so their answers can be coloured. The partner's palette and appearance are never sent.

## Database

Migration `0008_personal_theme.sql` adds `role` and `palette` to `user_preferences` with check constraints. It is additive; existing rows read as `role = null`, `palette = 'auto'`.

## Tests

`services/api/test/isolation.test.ts` → "keeps role and theme personal to each spouse": defaults, update, the spouse's preferences unchanged, partner role visible without palette, invalid palette rejected, role reset to `null`.
