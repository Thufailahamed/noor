# Ramadan scalability report (Phase 6.1)

## What was measured (local/synthetic only)

1. **In-memory SQLite data-layer benchmark** (`scripts/deen-benchmark.mjs`, Node v24.16.0, `node:sqlite`, synthetic — not Cloudflare D1 or device):
   - Applied all migrations in 119.4 ms and all seeds (~4.9 MB incl. Quran) in 104.4 ms.
   - Counts: 114 surahs, 6,236 ayahs, 12,472 translation rows, 604 pages.
   - Query averages/p95 (ms): surah passage 20 Arabic rows 0.018/0.022; +translations 0.029/0.034; journey overview + day 12 0.016/0.020; journey day + passage + translation 0.021/0.024; discovery 28 cards 0.029/0.038; duas catalogue 113 rows 0.286/0.333; translation LIKE search 0.806/0.861 (no FTS); all 114 surah metadata 0.053/0.060.
2. **Local concurrency sanity** (`services/api/test/deen-v2.test.ts`): 60 simultaneous API requests across `/deen/ramadan/journey`, `/deen/quran/surah/2?from=1&to=20` and `/deen/discovery` all returned 200; the test body completed in ~281 ms inside local workerd/vitest (worker startup excluded). This is a smoke check on one CPU, not a load test.
3. **Bundle sizes**: API Worker dry-run 2,812.23 KiB raw / 509.50 KiB gzip; mobile iOS and Android Hermes bundles 7.8 MB each (from 7.5 MB in Phase 6); admin Next build succeeded.
4. **Automated suite**: API 160 tests in ~17.6 s; mobile 39 tests; deen 20 tests; DB 7 tests.

## What was NOT measured

No production load test, no geographically distributed simulation, no push delivery spike, no D1 latency measurements, no mobile device battery/network profiling, no two-device realtime soak. Claims of supporting hundreds of thousands of users are **not** made.

## Engineering estimates (unmeasured assumptions)

Assumptions: Cloudflare Workers paid plan rates at time of writing; each authenticated Deen API call averages ~1 Worker request and 2–6 D1 row reads; a couple opens the app ~4 times/day with ~20 Deen API calls; open listening/reading screens poll every 2.5–5 s; audio streams leave Cloudflare directly from the licensed provider; public catalogues are served from D1 today, future caching layer recommended above 10k couples.

| Active couples | Est. Deen API requests/day | Est. D1 rows read/day | Est. DO realtime msgs/day | Notes |
|---|---|---|---|---|
| 1,000 | ~80k | ~0.5–1.2M | ~30–80k | Comfortably within paid tiers; cost likely single-digit USD/month excluding audio. |
| 10,000 | ~0.8M | ~5–12M | ~0.3–0.8M | Worker requests and D1 reads main variables; D1 still modest. |
| 50,000 | ~4M | ~25–60M | ~1.5–4M | Add edge cache for Journey/Discovery/Quran passages; watch D1 read pricing. |
| 100,000 | ~8M | ~50–120M | ~3–8M | Needs cache layers and load test; D1 row scans on search/LIKE need FTS or cache. |
| 500,000 | ~40M | ~250–600M | ~15–40M | Must move public catalogues to edge cache/R2, shard/batch reads, verify limits and measure. |

**Ramadan peak scenario**: traffic may concentrate in ~2–3 hours around iftar/suhoor across time zones. If 20% of monthly active couples make 5 API calls in that window for 100k couples: ~100k requests spread across time zones (~10–30k/hour per region); hourly reminder job currently scans up to 1,000 `deen_reminders` and 500 shared reminders per run in `lib/deen-reminders.ts` — should be sharded by time zone/hour before >10k couples. Dua Letter due delivery queries indexed `(status, scheduled_for)` limit 200; fine for moderate load, batch/chunk for large queues. Scheduled jobs are single Worker invocations: add per-timezone shards/queues before 100k.

**Audio bandwidth (separate, not paid to Cloudflare when direct)**: one full Quran-equivalent per month ≈ 0.6 GB/couple → ~0.6 TB at 1k, ~6 TB at 10k, ~60 TB at 100k. Provider terms/limits apply; no CDN egress cost modelled for direct streaming. Downloads (if licensed) increase provider egress.

**Content pack sizes**: Quran Arabic text ~1 MB ISP; translations average 1–3 MB each; Journey/Discovery/duas metadata tens of KB. R2/asset costs negligible compared with audio and media; R2 used only for user couple media and generated previews.

## Bottlenecks and recommendations

1. Add KV/Cache API or R2-backed edge caching for surah metadata, Journey overview/day, Discovery list and stationery list at >10k couples.
2. Rework `sendDeenReminders`/letter delivery into per-time-zone queued jobs with pagination/cursor and chunked claims; avoid hourly full scans at scale.
3. Paginate surah list and Quran search hits; consider D1 FTS5 for Arabic/translation search; avoid `LIKE` at high volume.
4. Batch D1 reads in dashboard composition (currently several sequential queries) and cache static catalogues in Worker memory per isolate where safe.
5. Move realtime from polling to event-driven updates where possible; current polling 2.5–5 s in open sessions dominates request volume.
6. Conduct real load tests with k6/Artillery against staging workerd + D1 before claiming capacity; measure D1 pricing and real failover.

## Content integrity under load

Publication gates are database triggers plus server checks, so cached content cannot be substituted with unpublished drafts. Integrity tests passed locally only; no production monitoring/alerting exists.
