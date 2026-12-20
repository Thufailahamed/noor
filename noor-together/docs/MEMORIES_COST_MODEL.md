# Our Memories Cost Model

> **These are illustrative planning estimates, not measured production costs.** Cloudflare pricing, taxes, plan terms and usage patterns change. Re-check current official pricing and replace assumptions with telemetry before making commercial decisions.

## Assumptions (editable planning defaults)

Per **monthly active couple (MAC)**:

- 25 photographs uploaded/month; mobile main JPEG resized to max 2560 px ≈ **2.2 MB**; `thumbnail` 420 px ≈ **0.045 MB**; `gallery` 1280 px ≈ **0.18 MB** → **2.425 MB per photograph** (stored original + variants).
- 2 videos/month; average 45 s video uploaded at quality 0.8 ≈ **35 MB** each → **70 MB** (no server transcoding; no generated video thumbnail yet).
- 1 voice recording/month; 90 s M4A ≈ **1.2 MB**.
- Exports/keepsakes: average **0.2 MB/month** amortised per couple.
- New storage accumulation: `25×2.425 + 70 + 1.2 + 0.2 = 132.0 MB/couple-month` ≈ **0.129 GB/couple-month** (decimal GB; binary ≈0.123 GiB). Use **~0.131 GB/month** including metadata rounding → **1.57 GB/couple after 12 months**, **4.73 GB/couple after 36 months**.
- Assumes constant active base each month and **no churn / no deletion**; actual accumulation = sum of uploads minus deletions/purges. Does not double count monthly active users vs storage.
- R2 pricing used (illustrative): storage $0.015/GB-month; Class A $4.50/million; Class B $0.36/million; egress $0. Workers paid $5/month incl. 10 M requests then $0.30/M. D1 paid $5/month incl. 25 B rows read, 50 M rows written, 5 GB storage; illustrative overage $0.001/M rows read, $1/M rows written, $0.75/GB-month. Queues/DO/email/push not included in detail (modest at these volumes; Durable Object hours/requests exist for existing realtime feature).
- Per couple-month operations assumed: ~159 R2 Class A (uploads/finalize/variants), ~60 R2 Class B (authorised reads), ~150 Worker requests, ~400 D1 rows read, ~200 D1 rows written; D1 metadata/storage ~20 KB/couple-month (memories, media rows, refs, tags).
- Export video/PNG processing mostly on-device; PDF/JSON small Worker CPU. Worker CPU-time billing not modelled; monitor.

## Storage accumulation & R2 storage cost

| Monthly active couples | New storage/month | 12 months accumulated | 36 months accumulated | R2 storage cost/mo (12 mo) | R2 storage cost/mo (36 mo) |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 131 GB | 1.57 TB | 4.73 TB | $23.59 | $70.88 |
| 10,000 | 1.31 TB | 15.7 TB | 47.3 TB | $235.93 | $708.80 |
| 50,000 | 6.55 TB | 78.6 TB | 236 TB | $1,179.65 | $3,543.98 |
| 100,000 | 13.1 TB | 157 TB | 473 TB | $2,359.30 | $7,087.96 |
| 500,000 | 65.5 TB | 786 TB | 2,364 TB | $11,796.48 | $35,439.82 |

(1 TB = 1024 GB; formulas linear in assumptions. Video size/frequency dominates ~53% of storage; photographs ~46%.)

## Operations & platform estimates (monthly, illustrative USD)

| Couples | R2 Class A | R2 Class B | Workers req overage + base | D1 rows-write overage + base | D1 storage overage | **Total mo @ 12 mo accumulation** | **Total mo @ 36 mo accumulation** |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1,000 | $0.72 | $0.02 | $5.00 | $5.00 | $0.00 | **$34.33** | **$81.62** |
| 10,000 | $7.16 | $0.22 | $5.00 | $5.00 | $1.65 | **$254.96** | **$727.83** |
| 50,000 | $35.78 | $1.08 | $5.00 | $5.00 | $5.25 | **$1,231.76** | **$3,615.09** |
| 100,000 | $71.55 | $2.16 | $6.50 | $5.00 | $14.25 | **$2,458.76** | **$7,246.38** |
| 500,000 | $357.75 | $10.80 | $24.50 | $55.00 | $86.25 | **$12,389.78** | **$36,251.62** |

Notes:
- At 50k–500k couples D1 row writes cross the included 50 M/month (500k: 100 M writes → $50 overage); D1 database size limit (~10 GB per database) means a single D1 database cannot hold hundreds of GB of metadata — **sharding metadata across D1 databases (e.g., per couple cohort) or a different metadata store must be engineered before 50k+ scale**. The D1 storage cost above is a linear cost approximation, not a claim the single-DB limit is solved.
- R2 Class A operations become material at 500k (~79.5 M/month) → caching/reuse and avoiding duplicate variant uploads is valuable.
- Rate limiters, Durable Objects, Queues, email (Resend), push (Expo) and monitoring are excluded; Cloudflare plans may include some allowances.
- At 1k/10k scale media storage dominates; at 500k operations and metadata cost become noticeable but storage remains the largest component.
- No continuous GPU server, no paid AI inference, no server-side transcoding; on-device composition keeps video/export costs low.

## Cost controls implemented

- Direct authenticated uploads to R2; no server image re-download for thumbnails; mobile uploads optimized derivative variants once.
- Reference-based reuse: one asset can appear in many albums/scrapbooks/frames without duplicating R2 objects.
- Duplicate prevention on identical upload bytes per couple (checksum + size).
- Short-lived upload sessions; pending reservations and expiry release prevent leaked quota.
- Lazy loading/virtualised gallery lists, thumbnails in grids, gallery/full-screen variants on demand.
- Old upload temp objects deleted after finalize/abort/expiry; deleted media purged after recent-deletion window; dissolved couples purged after 30 days.
- No external map API, AI transcription/classification or routine paid inference.

## How to measure real costs before launch

Add Cloudflare analytics/GraphQL telemetry for R2 storage bytes by prefix/class, Class A/B ops, Worker requests/CPU ms, D1 rows read/written and DB size, Queue messages, DO requests/duration; aggregate per 1k couples; validate assumptions with real device upload sizes and video frequencies; re-run model and document measured figures.
