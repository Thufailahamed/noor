# Performance Optimization Report (Phase 8.2)

Optimizations are limited to changes whose effect is verifiable without devices.
No FPS/memory claim is made (§67).

## Applied in 8.2

- **Automation tick cost:** threshold-aware emission replaces always-emit scans — couples
  with no enabled rule for a trigger emit nothing, and scan windows are sized to the
  largest configured threshold instead of fixed overshoot (calendar window derives from
  `minutesBefore` max, capped). Previously every bill/doc/celebration within 30 days
  emitted an event hourly (INSERT OR IGNORE no-ops still cost writes/reads).
- **Gallery pagination:** server already supported cursor paging; mobile now pages instead
  of implying the first 60 are everything (correctness first; also bounds initial load).
- **Variant quota accounting** no longer double-charges replacements (storage growth was
  partly phantom accounting, not bytes).
- **Money allocation** BigInt path is marginally slower than float for tiny inputs and
  exact for large ones — correctness over micro-speed (§40).

## Not done (require profiling, §66)

- Image caching/thumbnail pipeline for gallery (per-image token reads, no cache).
- Chunked/resumable media uploads (memory + retry cost).
- Canvas rendering optimisation (Skia adoption or view recycling) for Creative Studio.
- Calendar reader query shaping (1000-row loads), React Query cache tuning, list
  virtualisation audits per screen.
- Re-render audits (no profiler run).

## Before/after numbers

Only bundle/test baselines exist (PERFORMANCE_BASELINE.md). Before/after FPS/startup
comparisons: **not measured — blocked on devices**. The tick change reduces outbox writes
by construction (one insert per threshold per record vs hourly unique-id inserts that
were ignored after first processing); magnitude depends on couples×records×rules and is
not fabricated here.
