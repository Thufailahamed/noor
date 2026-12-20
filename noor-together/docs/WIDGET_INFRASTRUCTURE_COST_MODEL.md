# Widget Infrastructure Cost Model (theoretical, not measured)

Per active widget user per day, assuming 6 snapshot fetches and 3 actions: one `/widgets/snapshots` request performs
1 internal sub-request per placed design plus ~6 D1 reads; actions add 2–4 D1 writes. With 4 designs that is roughly
6 × (1 + 4) ≈ 30 Worker invocations and ~60 D1 reads per user per day. At Workers/D1 list prices this is well under one cent
per user per month, but the numbers are estimates: no load test or production metering was done in this phase.
