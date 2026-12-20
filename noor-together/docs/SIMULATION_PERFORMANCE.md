# Performance evidence

On the development Mac with Node 24.16, 10,000 starter-grid reconstructions and shortest-path queries took 93.86 ms in one run and returned 82,125 steps. Reproduce from noor-together with ../node_modules/.bin/tsx scripts/benchmark-world.ts. This microbenchmark excludes display, network and persistence.

The iPhone 17 Pro simulator recording shows movement in a synthetic home. Its variable capture cadence cannot establish application FPS. Physical-device CPU, memory, battery use and sustained frame timing remain unmeasured. Five new mobile PNGs total roughly 8 MiB compressed. A 1254-square RGBA texture costs about 6 MiB decoded.

Walker and butterfly animation follow screen focus, app state and motion settings. Phase 3.1 removes the home and world polling intervals. A short foreground JS frame sample guides automatic quality. Reads fetch a snapshot and event calendar. Commands write a snapshot, request row and applicable ledger, inventory and notification records. Avoid per-frame writes. Benchmark D1 throughput and journal growth before projecting costs at 100,000 couples.

The [two-walker simulator sample](screenshots/two-pets.png) recorded 58.0 JS frames/s and 16.8 ms p95 over five seconds in development. The latest 10,000-path benchmark took 74.63 ms. No physical device claim.
