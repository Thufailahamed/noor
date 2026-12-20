# Navigation Audit (Phase 8.2)

## Structure (verified)

- Tabs: Home, Connect, Play, Journey, Profile — single source array drives both the custom
  `BottomNav` and `Tabs.Screen` registration (`app/(tabs)/_layout.tsx`), so they cannot drift.
- Journey tab hub links to `/memories/overview`, `/deen/overview`, `/future/overview`,
  `/learn/dashboard`. Modules are secondary navigation — no new primary tabs in 8.2 (§11).
- Single dynamic route `app/[module]/[screen].tsx` resolves manifest + registry (305 screens,
  verified exactly consistent by test). Unknown routes render not-found; non-live screens
  render `DevelopmentNote` + placeholder components.
- Root guards: signed-out → welcome/intro/register/login/forgot; signed-in → onboarding;
  onboarded → tabs + module route (`Stack.Protected`). Dev routes `__DEV__`-only; dev theme
  override never writes preferences.

## Fixed in 8.2

- `safeRoute` (`apps/mobile/src/lib/routes.ts`) rejected every query-string route, breaking
  notification navigation for letters/capsules/journeys/postcards (`?id=`, `?note=`, `?key=`…).
  Now validates path against the allow-list and query against a restricted charset
  (no whitespace/`#`/backslashes/scheme separators); external and traversal routes still rejected.
  Existing tests (`https://evil.example`, `/../secret` → null) still pass; query routes added.

## Open (P2/P3)

- **Paired gate unimplemented client-side:** manifest type supports `'paired'` but no screen
  declares it and `[screen].tsx` only checks space membership. Solo users can open paired-only
  screens and see server errors. Server `requireCouple(true)` (42 routes) still protects data;
  this is UX/defence-in-depth, not a bypass. Fix: declare paired screens in manifest + gate UI.
- Entitlement banner is advisory only (content still renders). Impact nil today: only
  `ai.assistant` declares an entitlement and its API is a 501 planned route behind
  `requireEntitlement`.
- Life inbox pushes `item.route` unsanitized (inconsistent with `safeRoute` elsewhere) —
  routes are server-generated today; route both paths through `safeRoute` when touched.
- Dead duplicate legacy `deen` registry export in `modules/journey.tsx` (shadowed by the real
  one; navigation test only maps the live file) — delete when next editing that file.
- Deep links: push taps handled only via `useLastNotificationResponse`; no foreground handler
  or `addNotificationResponseReceivedListener` — verify on device (second-tap/foreground).
- Profile tab links directly into placeholder modules (widgets/AI/store). Honest labels, but
  consider hiding until live (§11: frequently used features within 1–3 interactions — placeholders are not).

## Reachability

Core journeys (Deen dashboard → Quran → surah; Memories dashboard → gallery/compose;
Life dashboard → calendar/shopping/finances) are 1–3 taps from tabs/Journey hub. Search exists
per-module (Quran search, memories search, unified life search) but there is no global
cross-module search/favourites/recents system (§11 items remain future work, not 8.2 regressions).
