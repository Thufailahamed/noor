# Academy Entitlements (monetization foundation)

Phase 10 prepares monetization without implementing live purchases (brief §49, §61). The existing
one-subscription-per-couple model (`learning.programs` entitlement code, RevenueCat webhook
scaffolding from Phase 1–2) is untouched.

## Mapping today

`academy_entitlement_mappings(course_id, tier, entitlement, always_free)`:

- All five foundational courses: `tier='free'`, `entitlement=NULL`, `always_free=1`.
- Safety content: always free by policy (`courseEntitlement` forces it), never paywalled.
- `premium_future` tier exists for future expanded courses/programs (entitlement
  `learning.programs`) — no course uses it yet, so nothing is paywalled in Phase 10.

## Rules carried forward

- Essential safety resources can never be paywalled (structural: safety resources endpoint has
  no entitlement check and the path has no course).
- Journal exports remain available after any future subscription expiry (export endpoint has no
  entitlement check and none will be added).
- No per-course subscriptions will be created; premium means the single couple subscription.
- Sensitive lessons never interrupt with upgrade prompts; the mobile UI shows a "Plus (future)"
  affordance only on catalog cards if a course ever becomes premium_future.

## Verification

Domain `courseEntitlement` logic is unit-tested via catalog invariants; API responses include
`tier` per course. Purchase flow intentionally absent in Phase 10 (Phase 12 scope).
