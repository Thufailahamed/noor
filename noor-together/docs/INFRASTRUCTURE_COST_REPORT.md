# Infrastructure Cost Report (Phase 8.2)

No production telemetry was available in 8.2 (no Cloudflare account access in env).
Figures below separate **measured** (build/test artifacts only) from **modelled**
(hypothetical per-couple usage × scale) — modelled numbers are planning estimates with
explicit assumptions, not bills (§68).

## Measured (this environment)

- API bundle: not re-measured (wrangler unavailable in env). Phase 8.1 dry-run:
  5,272.72 KiB raw / 998.10 KiB gzip — the last verified Workers size.
- Mobile bundles: 11 MB Hermes per platform (Expo export, 8.2).
- Test infra: API suite runs Workers pool locally (~30s); no paid services invoked.

## Architecture cost drivers (code-verified)

| Driver | Shape today | Cost note |
| --- | --- | --- |
| Workers requests | REST per action; cron hourly (reminders, automation tick, deen dispatcher) | Hourly ticks are O(enabled couples × scans), LIMIT-bounded (200/scan type) |
| D1 | Relational reads/writes; FTS5 for memories search | Index-dependent; calendar reader loads ≤1000 rows/request |
| Durable Objects | 1 DO per couple (realtime hints) | Duration billed while sockets open; hints are tiny; 4 sockets/user cap |
| Queues | Push delivery, memory processing (MEMORY_QUEUE) | Retry-capped (3) |
| R2 | Private media + variants + exports; Quran audio streamed from provider (not proxied) ✓ | Dominant cost at scale = stored media + egress on downloads |
| AI/LLM | None on hot paths (deterministic engines) ✓ | No per-request inference cost |
| Email/push | Resend (when configured), Expo Push | Per-message provider pricing applies |

## Modelled scale (assumptions stated, not measured)

Assumptions per monthly-active couple: 300 REST requests/day is too high for a couples app;
use 60/day · 30 days = 1,800 req/mo. Media: 200 MB stored personal media/couple, 2 GB egress/mo
(gallery-heavy) vs 200 MB egress (light). Realtime: 30 min sockets/day.

| Couples (MAU) | Workers req/mo | R2 stored | R2 egress (light/heavy) | DO socket-min/mo |
| --- | --- | --- | --- | --- |
| 1,000 | 1.8M | 200 GB | 0.2 / 2 TB | 0.9M |
| 10,000 | 18M | 2 TB | 2 / 20 TB | 9M |
| 50,000 | 90M | 10 TB | 10 / 100 TB | 45M |
| 100,000 | 180M | 20 TB | 20 / 200 TB | 90M |
| 500,000 | 900M | 100 TB | 100 TB / 1 PB | 450M |

Cloudflare pricing changes; convert with current list prices before budgeting. The dominant
levers are (1) media egress (variants/thumbnails exist; full-resolution gallery fetches and
share-sheet downloads multiply egress), (2) hourly cron fan-out (tick scans are global
LIMIT-bounded queries — at 500k couples the LIMIT 200 caps become a correctness issue, not
just cost), (3) DO duration if sockets stay open idle.

## 8.2 cost-relevant changes

- Automation tick: no-rule couples emit nothing (fewer outbox writes).
- Variant quota netting stops phantom storage growth (accounting only; bytes unchanged).
- No new polling, AI calls, scheduled jobs, or storage replication added.

## Required before scale claims

Production D1/Worker/DO/R2 metrics by route, cron duration histograms, egress by content
type, and a load test at ≥10k synthetic couples (§68). None run in 8.2.
