# UI and UX audit (Phase 2.1 baseline)

Audit of the mobile app as it stood before the Phase 2.1 redesign (commit state of `apps/mobile` and `packages/ui` on 2026-12-17). Every route was read in source. Each finding names the screen or component and what the redesign does about it. Status of each fix is in [SCREEN_DESIGN_REGISTRY.md](SCREEN_DESIGN_REGISTRY.md).

## Inventory reviewed

| Area | Routes / files |
| --- | --- |
| Launch | `app/index.tsx` (animated splash), `app/_layout.tsx` |
| Pre-auth | `welcome`, `intro` (4 steps), `register`, `login`, `forgot`, `join` (deep link) |
| Onboarding | `onboarding/verify`, `profile`, `relationship`, `invite`, `join`, `notifications`, `style`, `complete` |
| Tabs | `(tabs)/home`, `connect`, `play`, `journey`, `profile`, custom `BottomNav` |
| Module screens | `[module]/[screen]` renders 95 screens from `src/features/manifest.ts` (home, connect, play, deen, memories, future, widgets, learn, ai, rewards, notifications, store, settings) |
| Virtual home | `src/scene/SharedHome.tsx` (view + decoration editor), `SalonView.tsx` (isometric renderer) |
| Design system | `packages/design-tokens`, `packages/ui` (primitives, inputs, overlays, states, domain, calendar, screen) |
| Dev | `app/dev/showcase.tsx` |

## System-level findings

1. **One sage/forest palette for everyone.** Tokens had a single cream and forest-green theme plus Ramadan/Eid overrides. No personal theme, no relationship role, no way for each spouse to have their own interface. *Fix:* dual Ocean/Rose palettes × light/dark, chosen per user, stored in that user's own preferences.
2. **No role field anywhere.** `Preferences` and the database had no relationship role. *Fix:* additive, nullable `role` and `palette` columns (migration `0008`), never inferred.
3. **Typography too thin a scale.** Six sizes, one body family (Nunito), the serif used for every title including utility screens. Tab and form screens all opened with a 32 pt serif title. *Fix:* Plus Jakarta Sans for interface text, Cormorant Garamond reserved for emotional moments, an 11-token type scale, Noto Sans Arabic for Arabic interface text and Noto Naskh Arabic kept for Quranic text.
4. **Spacing scale skipped 20 and 40 and had no gutter token.** Screens used inline numbers (8, 12, 48, 32). *Fix:* 4-point scale with numeric keys and named aliases, one screen gutter.
5. **Radii inconsistent.** 10/16/22/30 plus inline 14, 16, 22, 30 in the home editor. *Fix:* five radii, all components read tokens.
6. **Surface used for everything.** Headings, notes, errors, prices and empty states all sat in tinted rounded boxes; tab screens were stacks of identical rows. *Fix:* hierarchy through type and whitespace, grouped native-style lists, cards only where content is a card.
7. **Emoji and text glyphs as interface.** The Quran goal segmented control used 📖 and 🎧; the account row used ✓; the home editor used "X −", "Y +". *Fix:* icons with labels.
8. **Generic icons.** Ionicons outline/filled pairs for the tab bar with a pill behind the active icon. *Fix:* original NOOR tab icons (SVG, 1.75 stroke, filled when selected), Ionicons kept as the single library for everything else.
9. **Haptics only for selection.** No success, impact or warning feedback. *Fix:* `feedback` helpers on the theme (selection, light, medium, success, warning), all honouring the haptics preference.
10. **Status bar and system UI did not follow the palette.** *Fix:* status bar style and root background follow the resolved theme; `expo-system-ui` sets the window background.

## Screen findings

| Screen | Problems found | Redesign direction |
| --- | --- | --- |
| Splash (`index`) | Forced 900 ms wait before routing; hardcoded forest background; PNG logo. | Routes as soon as session state is known; theme-aware background; SVG logo mark with a short fade that never delays routing. |
| Welcome | Good use of the real room art, but framed in a small grey card; two stacked buttons; serif title over-sized. | Full-bleed hero scene with wordmark, one primary action, quiet sign-in link. |
| Intro | Four steps with large single Ionicons as "illustrations"; back arrow on step one; dots not accessible. | Five swipeable pages from the brief, original illustrations, accessible progress, Skip on every page. |
| Register / Login / Forgot | Plain stacked fields under a 32 pt title; provider section says "Google and Apple sign-in appear once the server is configured" in the middle of the form; Forgot reveals fields with no step indication. | Shared auth scaffold with illustration band, inline validation, provider buttons styled to platform guidelines, two-step reset with a step indicator. |
| Verify | One plain text field; "Skip" competes with "Verify". | Six-cell code input, resend with feedback, skip demoted. |
| Profile setup | Long single column including reduce-motion and notification-preview toggles. | Photo, name, language, time zone, birthday; accessibility toggles stay in settings. |
| Role and theme | Did not exist. | New `onboarding/identity`: optional role, Ocean/Rose live preview, confirmation. |
| Relationship | Avatar with dashed placeholder, three stacked buttons of equal weight. | Two-path choice (create / join) with clear hierarchy, wedding date optional. |
| Invite | Code inside a tinted box, no avatars, no QR, no celebration on success. | Pairing stage with both avatars and a connecting thread, grouped code, QR, share, waiting pulse, accept/decline request, celebration. |
| Join | Plain text field; rejected and waiting states as generic empty states. | Code input with grouping; waiting and declined states with illustrations. |
| Notifications | `PermissionPrompt` box inside a titled screen, duplicating copy. | One illustrated screen, privacy promise, allow / not now. |
| Style | Segmented control labelled with hardcoded English "Cream/Sage/Rose". | Swatch picker with localized names, preview clearly labelled as not saved. |
| Complete | Empty state component reused as a celebration. | Welcome-home moment with the real room and both avatars. |
| Tab bar | Pill behind icon, Ionicons, label weight change only. | Custom icons, animated indicator, haptic selection, safe-area aware, labels always visible. |
| Home | Scene squeezed into screen padding; bell and avatars crowded beside greeting; "Explore" list of five rows duplicates editor panels; wedding date printed as a bare caption at the bottom. | Greeting header, near full-width stage, contextual control bar, today's question preview, partner presence and anniversary chips. Decoration opens full screen. |
| Home editor | Every control is a text chip in horizontal strips ("X −", "Pause motion", "A–Z"); hardcoded English; detail and store panels as loose text. | Editor toolbar with icons and labels, bottom drawer catalog with large previews, quantity badges, contextual placement controls, localized strings. |
| Connect | Daily question card followed by eleven identical list rows. | Editorial question hero with both spouses' status, mood strip, "send love" actions, compact secondary links. |
| Question | Answer field below card; partner answer and lock as a pill. | Focused layout, spouse-coloured answers side by side with names and avatars, locked state that never hints at content. |
| Check-in | Eight icon bubbles, history as list rows reading "You: Calm". | Nine illustrated mood orbs from the brief, sharing consent line tied to the privacy setting, history with names, supportive (non-diagnostic) suggestions. |
| Play | Search field and a 2-column grid of identical icon cards; subtitle says none are playable. | Featured game with cover art, mode filter, per-game cover art and palettes, duration and mode, unmistakable "In development" status. |
| Journey | Four tinted rectangles of different heights with a faded giant icon. | Editorial sections: memories feature, Deen arch card, future and calendar, learning row. |
| Module screens | Same 32 pt serif title; "Preview. This feature is not working yet." pill; disabled Save buttons with a "Coming" pill. | Compact header, honest in-development note with explanation, draft forms that say saving arrives later. |
| Profile | Avatars, then 5 rows, then 8 rows, then sign-out button. | Couple header with anniversary, theme switcher, grouped settings, account and danger rows easy to find. |
| Appearance | Segmented light/dark/system and season select only. | Theme cards (Ocean/Rose) with previews, mode control, optional role. |
| Store | Paragraph of features in a tinted box, prices on cards with a disabled button labelled "Purchases are not enabled". | Boutique paywall: real home art, value list, plan choices with billing period, clear not-yet-enabled notice, restore, manage, terms. |
| Empty / error / loading | One empty-state component with an icon in a halo; skeleton is three grey blocks regardless of layout. | Illustrated states per context, layout-matched skeletons, error states with retry and a reason. |

## Accessibility findings

- Rose and sage palettes were not checked; the brief's rose primary `#CE638E` gives 3.6:1 with white text, below AA for body-size labels. Resolved with an action tone (see [ACCESSIBILITY_GUIDE.md](ACCESSIBILITY_GUIDE.md)).
- Intro dots had no accessibility value; mood selector was a radiogroup (good) but icons only differed by shape.
- Editor coordinates were announced as "X −".
- Text scaling capped at 1.4× for titles (kept) and 1.8× for body (kept); fixed-height chips clipped at large sizes (replaced by min-height).
- Touch targets: chips were 44 pt (kept), calendar cells 36 pt inside 42 pt rows (raised to 44).

## Performance findings

- Splash delayed startup by 900 ms.
- `Appear` staggered every row on every render of a screen; kept for first mount only.
- Home stage refetches every 60 s (kept: needed for sync fallback) and pauses ambient motion when unfocused (kept).
