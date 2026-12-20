# Creative Studio Quality Report (Phase 8.2)

Engine: `@noor-together/creative` (29 tests pass) + mobile editor (`features/creative/*`).
Legacy scrapbook editor (`features/memories/scrapbook-editor.tsx`) is a separate, more
mature editor; both remain exposed (duplicate film/export UX noted in memories report).

## Verified working (code + tests)

- Schema-v2 documents, legacy scrapbook conversion, 635 templates / 92 assets with
  provenance metadata, deterministic layouts, layer transforms/history (50-cap), grouping,
  snapping/alignment guides, page management, leases + version-conflict handling,
  local SecureStore drafts, server autosave (11s debounce in Creative editor; 450ms local +
  1.7s server in legacy editor with conflict dialog keeping local draft).
- Exports that are real: current-page JPEG (view-shot capture → private upload → job →
  share), multi-page A4 PDF assembled server-side from device JPEG pages, JSON manifests.
- No Skia: renderer is RN Views/SVG + gesture-handler + view-shot (documented deviation
  from §29's “use Skia appropriately” — adopting Skia is future infrastructure work).

## Fixed in 8.2

- PNG export always failed (JPEG capture declared as PNG job → server 400): real
  `capturePng` now matches bytes/mime/name end-to-end.
- Selection outline rendered inside the captured view (contradicting renderer's own
  “never captured” comment): selection hidden while `exporting` is set for image + PDF.
- “Decrease” adjustment button added the step (identical to Increase): now subtracts.

## Open P2

- Photo adjustments (exposure/brightness/…) compute a colour matrix that the RN renderer
  ignores — only tint overlays render; Vignette/Blur/Sharpness sliders are effectively
  invisible. Filters (presets) likewise mostly overlay-only.
- Undo/redo in Creative editor persists local draft only; doesn't schedule the server
  autosave timer (legacy editor does this correctly).
- No pinch resize/rotate (PanResponder drag + numeric buttons); masks approximated
  (diamond/triangle→rounded rect, heart/arch→border-radius); video/audio/interactive
  elements render as grey boxes/icons in canvas (playback only in book reader surfaces).
- Exported output can therefore differ from on-canvas intent for adjusted photos — §31
  “export matches preview” holds only for unadjusted photo/text/shape pages.
- MP4/film export: see P1-09 (no native module). Audio picker UI not built.
- Concurrent editing: pessimistic leases + conflict dialog (no realtime co-editing).

## §30 mobile UX

Contextual sheets (add/layers/history/export/comments) rather than all-tools-at-once is the
implemented pattern; selection outlines, nudge/resize/rotate buttons, save/conflict states
exist. Keyboard-over-canvas and small-screen gesture quality were **not device-verified**
in 8.2 — do not claim §30 completion.

## Conclusion

Editing/persistence/export(JPEG/PDF/JSON): **functional with defects above**.
Film MP4 + faithful photo adjustments: **not delivered**.
