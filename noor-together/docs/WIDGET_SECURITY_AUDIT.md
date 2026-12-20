# Widget Security Audit (self-review, Phase 9)

| Risk | Control | Test |
|---|---|---|
| Widget token used as a full session | `Widget` scheme accepted only on snapshots/actions routes; sub-requests use a 1-minute access-only session deleted afterwards | `widgets.test.ts` credentials scope |
| Token outlives logout | credential bound to session family; logout-all and unlink revoke | `widgets.test.ts` |
| Spouse reads another's private content | snapshots built through existing routes as the requester | notes/canvas privacy test |
| Replay / double tap | idempotency receipts; deterministic pet request id; task `baseVersion` | tasks idempotency/conflict test |
| Crafted deep link | strict `routeFromWidgetLink` regex + `safeRoute` allow-list; screens re-check with API | `widget-links.test.ts`, package tests |
| Parameter tampering | config/`ref` never authorize; owning route checks membership | action tests |
| Old account data after switch | `accountScope` check, `clearWidgets()` on user/couple change | manual review only |

Open items: no external penetration test; on-device keychain sharing not verified on a signed physical device;
EAS signing of the extension not exercised.
