# Global UI/UX Audit (Phase 8.2)

Scope: all 305 manifest screens (home 6, connect 63, play 10, deen 59, memories 49,
future 69, widgets 5, learn 8, ai 7, rewards 6, notifications 5, store 8, settings 10),
reviewed statically + by existing tests. No simulator/device screenshots were captured in
8.2 (see VISUAL_REGRESSION_REPORT.md) — visual scores below are code-review assessments,
not measured user satisfaction (§72).

## What is sound

- One dynamic route (`[module]/[screen]`) + manifest/registry kept exactly consistent by
  `navigation.test.ts` (copy keys, feature ids, component existence, literal links resolve).
- 5-tab primary navigation (Home/Connect/Play/Journey/Profile); Journey is a hub to the
  four modules. No per-feature tabs added in 8.2.
- `packages/ui` primitives (Screen, Button, Surface, Text via type scale, states, overlays)
  are token-driven and consistent; loading/empty/error components exist and are used widely.
- Auth guards via `Stack.Protected` (signed-out / signed-in-unonboarded / onboarded).

## Defects found & fixed in 8.2 (UI-visible)

- Notification deep links with `?id=…` silently navigated nowhere (`safeRoute`) — fixed.
- Future Simulator progress bar hardcoded at 50% — now computed from scenario assumptions.
- Legacy scrapbook “Export PDF” implied a printable book; it is a text-only PDF — relabelled.
- Creative Studio PNG export always failed; “Decrease” increased values; selection outline
  leaked into exports — all fixed.
- Dua journal Export JSON no-opped; Export text dead-routed — now writes/shares real files.
- Offline shopping quick-add discarded typed items — now queues a real create mutation.
- Gallery unreachable past first 60 memories — cursor “Load more” added.
- Prayer/fasting “today” used UTC date — now local/prefs time zone.
- Theme inferred from spouse role — now manual-only with neutral default.

## Remaining UI/UX gaps (honest)

- **No per-screen visual redesign was performed in 8.2.** Dashboards (Deen/Memories/Life)
  retain their Phase 6–8.1 layouts. Hierarchy/empty-state/loading-state quality varies by
  module; several “dead promise” screens remain (offline packs screen offers no download;
  Quran prefs are write-only — reader ignores saved layout/theme/font; juz/page has no UI;
  shared lesson reflections/Zakat drafts write-only). These are functional P2s listed in
  PHASE_8_2_DEFECT_REGISTRY.md, not cosmetic items.
- Placeholder modules reachable from Profile (widgets/learn/AI/store, 29 screens) render
  honest `ComingSoon`/disabled states — labelled, but still surfaced in primary UI.
- Token drift: 702 hex literals in non-art screens; 113 raw `fontSize:` values.
- Accessibility: labels/roles are present in most custom controls (spot-checked), charts
  have numeric alternatives in finance screens, but no VoiceOver/TalkBack pass, dynamic-type
  pass, or contrast audit beyond token tests was run (see ACCESSIBILITY_AUDIT.md).
- Responsive: `maxContentWidth` 640 token exists; no small/large/tablet device matrix run.

## Design-review rubric (§72, code-review estimates)

Flagship surfaces (Deen dashboard, Memories dashboard, Life dashboard, Creative editor)
score roughly 7–8/10 on hierarchy/usability from code review: real content, wired actions,
consistent primitives; deductions for dead promises, hardcoded colours, untested gestures.
Ordinary screens ≈6.5–7.5/10. These are internal assessments to prioritise work, **not**
evidence of reaching the §72 targets (9 flagship / 8.5 ordinary) — that requires device QA
and the redesign passes listed as remaining work.
