# Creative Studio cost model (planning only)

This is a **manual planning estimate**, not measured production usage or Cloudflare billing. No load tests or real traffic telemetry were collected for 1,000–500,000 couples in Phase 7.1.

## Cost drivers

| Driver | Storage location | Notes |
|---|---|---|
| Structured documents | D1 JSON rows + version snapshots | Bounded 2 MB request limit; snapshots retained and pruned |
| Original catalog | D1 seed | 635 templates + 92 assets + links, read-heavy, cacheable at edge |
| Private media/uploads | R2 + media metadata in D1/R2 | Photos/videos/voice/export artifacts; lifecycle/quotas governed by existing Phase 7 media subsystem (1 GB free / 20 GB Plus planning defaults) |
| Rendered exports (JPEG/PDF/MP4) | R2 via media subsystem | Device-rendered artifacts uploaded as media; server-generated PDFs count toward storage transaction accounting |
| Compute | Workers API | D1 queries per request; PDF assembly CPU/memory for multi-page raster PDFs (bounded to 100 pages; watch Worker CPU limits for large JPEGs) |
| Native rendering | Device | Offloads video encoding cost to user device (when implemented) |

## Rough unit model

At current defaults, a typical couple with a handful of projects and a few exports contributes mostly small D1 rows + media storage. Heavy users will be dominated by R2 stored photos/videos and rendered exports rather than template metadata. Edge caching of catalog responses and R2 lifecycle deletion of temporary artifacts will matter at scale. Workers Paid plan CPU limits are the binding constraint for server-side PDF assembly and large JSON snapshots, not D1 storage for catalog rows.

## Not measured

- No D1 sharding/size load test at 1k, 10k, 100k or 500k couples.
- No measured R2 class A/B operation counts, egress, CPU time per creative/document request, or PDF assembly timings on production Workers.
- No instrumentation of cleanup/retention execution or D1/R2 backup costs.
