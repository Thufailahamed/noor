# Academy Infrastructure Cost Model (Phase 10.3 Update)

**All figures are projections/estimates, not measured bills.** Pricing assumptions: publicly
listed Cloudflare plan structure at December 2026 (Workers Paid $5/month minimum with included
requests; D1 free/paid read-write-rows tiers; R2 $0.015/GB-month storage + operation fees with
zero egress to CDN/Workers; Durable Objects paid requests/duration). Verify current pricing before
budgeting. No LLM/AI inference infrastructure exists or is planned.

## Usage model per monthly active couple (projection)

- 20 learning sessions/month × 3 lessons = 60 lesson reads (lesson JSON now ~5–7 KB each incl.
  extra sources/reflection blocks) ≈ 0.4 MB, plus dashboard/catalogue/library reads ~0.25 MB.
- Writes: ~60 progress upserts, 20 journal/reflection saves, 5 story checkpoints, 2 workshop
  responses, ~10 realtime hint messages (<200 B), 2 searches.
- Illustrations: procedural SVG in app bundle (no per-user image egress). Future hand-drawn
  plates assumption: 80–150 KB WebP × ~30 unique/month ≈ 2.4–4.5 MB.
- Future licensed audio assumption: 30 min/month @64 kbps ≈ 14 MB/couple; video excluded.

## Monthly projections (text/interactive only, no media paid assets)

| Couples MAU | Content reads / app egress | D1 reads (~60/couple) | D1 writes (~90/couple) | Realtime hints | Tier expectation |
| --- | --- | --- | --- | --- | --- |
| 1,000 | ~60k reads / ~0.7 GB | 60k | 90k | ~10k | Free/low tiers + $5 Workers plan |
| 10,000 | 600k / ~7 GB | 600k | 900k | 100k | Low paid D1; modest Worker requests |
| 50,000 | 3M / ~35 GB | 3M | 4.5M | 500k | Paid D1 reads/writes, WO/DO begin |
| 100,000 | 6M / ~70 GB | 6M | 9M | 1M | Moderate D1/DO; login/worker/DB costs |
| 500,000 | 30M / ~350 GB | 30M | 45M | 5M | D1 write/row scaling review needed; Workers/DO significant; still low vs media |

- D1 catalog seed ~1.04 MB cloud SQL (20 courses, 170 lessons, scenarios/programs/worksheets/
  daily/immersive). User rows ~2–5 KB/couple without images (journals/settings add text). R2 media
  storage zero today. Future illustration pack ~300×120 KB ≈ 36 MB static; audio library dominates.
- Realtime only for shared-session/workshop hints, not animation frames; consider hibernatable
  WebSockets at scale. Logs/telemetry/backups not included.
- Audio + premium media remain the dominant future cost lever at 100k+; pricing/pack design
  requires load tests and measured invoices, neither conducted here. Safety resources remain free.
