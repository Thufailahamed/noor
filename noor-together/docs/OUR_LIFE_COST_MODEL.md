# Our Life Cost Model

These are **theoretical estimates** based on stated assumptions, not measured production telemetry. Verify current Cloudflare pricing and replace assumptions with measurements before relying on them commercially.

## Monthly per-active-couple assumptions
| Driver | Assumption |
| --- | --- |
| Sessions | ~60/month (~2/day); only foreground sessions connect WebSockets |
| HTTP API requests | 1,200/couple/month (calendar, tasks, shopping, meals, finance, plans, sync) |
| D1 reads / writes | 2,500 reads / 900 writes per couple/month |
| Durable Object requests | 400/couple/month; connected WebSocket duration 60 minutes/couple/month (3,600s × 0.128 GB = 460.8 GB-s) |
| Reminder/job deliveries | ~15 reminder pushes + ~20 queue messages per couple/month |
| R2 | 6 Class A writes, 20 Class B reads, 150 MB average stored per couple/month |
| External APIs | None enabled (no paid AI, maps, barcode, rates, calendar OAuth) |

## Illustrative Cloudflare pricing used (verify before budgeting)
Workers Paid $5/mo incl. 10M requests, then $0.30/M; D1 included 25B row reads and 50M row writes, then $1.00/M writes (reads far under inclusion); Durable Objects 1M requests included then $0.15/M, duration $12.50/M GB-s; R2 $0.015/GB-month, Class A $4.50/M, Class B $0.36/M (free tiers ignored for conservatism). Queues assumed negligible/included; optional external calendar/map/rate providers excluded.

## Theoretical monthly totals
| Active couples | Workers | D1 writes | DO requests | DO duration | R2 storage/ops | Illustrative total | ~Per couple |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | $5 | $0 | $0 | $6 | $2 | **~$13** | $0.013 |
| 10,000 | $6 | $0 | $0 | $58 | $23 | **~$86** | $0.009 |
| 50,000 | $20 | $0 | $0 | $288 | $114 | **~$422** | $0.008 |
| 100,000 | $38 | $40 | $0 | $576 | $228 | **~$882** | $0.009 |
| 500,000 | $182 | $400 | $0 | $2,880 | $1,142 | **~$4,604** | $0.009 |

## Observations and optimization levers
- Durable Object WebSocket duration and R2 storage dominate at scale. The existing couple channel keeps sockets only while the app is foregrounded and closes on background; production should measure actual connected minutes and consider Hibernatable WebSockets/API hibernation or event-driven fallback if duration exceeds assumptions. Never keep per-couple always-on objects for planning features.
- All planning logic runs locally or in pure TypeScript (`@noor-together/life`), recurrence expansion is bounded, reminders are batched hourly (≤250 per run), shopping sync is event-driven and lists are paginated. No routine LLM inference or continuous polling is used.
- R2 can be reduced with lifecycle policies, thumbnail-only caches and document retention limits; templates/artwork are code/SVG metadata rather than per-couple storage.
- External calendar OAuth, maps, live exchange rates, barcode data and push volume would add costs when enabled later; price and gate them explicitly.
