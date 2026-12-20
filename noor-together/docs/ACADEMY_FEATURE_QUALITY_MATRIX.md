# Academy Feature Quality Matrix (Phase 10.2)

Ratings targets from the brief are treated as targets, not awarded numbers. Statuses below mean:
**Verified** = implemented and covered by automated tests/builds; **Partial** = implemented with
documented gaps; **Blocked** = depends on reviewers/devices/licences not available in this
environment; **Missing** = not implemented. No score is asserted without evidence.

| Category | Brief target | Status | Evidence / remaining gap |
| --- | --- | --- | --- |
| Visual design | 9.5/10 | Partial | Path-themed editorial hero/section/card component system, 20 path palettes + 19-motif original covers, composed scenes, light/dark palettes, 10 base + 80 path accent contrast checks ≥4.5:1. No device visual review/screenshots. |
| Navigation | 9.5/10 | Partial | All academy routes resolve; dashboard progressive disclosure with themed heroes/carousels; catalog filters; published vs review-gated path sections; dead program control fixed. Android/iOS back behavior/scroll restoration not device-tested. |
| Educational experience | 9.5/10 | Partial | **20 authored courses / 170 authored lessons (15 published courses = 130 lessons; 5 review-gated drafts = 40 lessons)** across all 20 paths; 26 scenarios, 40 daily lessons, 18 programs, 23 worksheets; Skills Lab/Labs/workshops. External scholarly/professional review pending for draft/sensitive content. |
| Content presentation | 9.5/10 | Partial | Cinematic course detail (themed hero, learning objectives, module journey, styled assessment), editorial lesson player with cover/segmented progress/completion panel, rich course rows/carousel. Long-text device typography untested. |
| Original illustrations | 9.5/10 | Partial | Original procedural SVG covers (10 motifs) and composed environments; provenance rows. No hand-drawn raster plates. |
| Character quality | 9.5/10 | Partial | 12 consistent fictional characters / 6 couples with palette/bios/cultural notes; conflicting old list removed. No hand-drawn character sheets. |
| Interactive storytelling | 9.5/10 | Partial | 4 published stories/12 simulations; server-replayed checkpoints; branch coverage 87/87. 16 drafts unfinished; no narration audio. |
| Animation quality | 9/10 | Partial | On-device SVG/Reanimated state changes, speaking/listening, blink/mouth cleanup, camera framing, reduced-motion static mode. No FPS measurement or device QA; procedural figures not skeletal rigs. |
| Shared learning | 9.5/10 | Partial (API verified) | State-machine enforcement and privacy covered by two-account API tests; workshops explicit sharing. No physical two-device test. |
| Accessibility | 9/10 | Partial | Tap-only exercises, radio/checkbox roles, live-region result feedback, text toggle, transcript, reduced motion, verified contrast tokens. VoiceOver/TalkBack/RTL/large-text device pass Blocked. |
| Performance | 9.5/10 | Partial | Small payloads (seed ~454 KB total), bundle sizes and test timings measured; no device startup/FPS/memory/battery profiling. |
| Reliability | 9.5/10 | Partial | Story checkpoint retry feedback; gateway state machine; atomic revisions. Full offline queue absent; full suite timing observed. |
| Administrative tools | 9/10 | Partial | Functional lesson/story review-publish-correct, coverage, workshop validation, sources/reviews and catalog validation tabs. Visual drag-drop builders absent; admin sessionStorage token risk inherited. |

## Verify commands

```
node_modules/.bin/tsx noor-together/scripts/validate-academy-content.mts
cd noor-together/packages/academy && ./node_modules/.bin/vitest run
node --test noor-together/database/test/migrations.test.mjs
cd noor-together/services/api && ./node_modules/.bin/vitest run
cd noor-together/apps/mobile && ./node_modules/.bin/vitest run
```
