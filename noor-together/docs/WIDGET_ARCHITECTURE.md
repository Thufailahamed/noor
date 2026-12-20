# Widget Architecture (Phase 9)

Status: native code written for iOS (WidgetKit) and Android (Jetpack Glance) for seven widget kinds.
Build and device status: see [WIDGET_DEVICE_TEST_REPORT.md](WIDGET_DEVICE_TEST_REPORT.md). The Phase 8.2
readiness gate ([PHASE_9_READINESS_REPORT.md](PHASE_9_READINESS_REPORT.md)) was **NOT READY** when this work
started; its blockers (religious review, admin token storage, device QA, Quran audio, film MP4) are unchanged.

## Pieces

| Layer | Where | Role |
|---|---|---|
| Contracts | `packages/widgets` | Kinds, sizes, typed config/snapshot/action schemas, registry, themes, privacy rules, time maths, pet pose rules, drawing decimation, deep links. Pure TypeScript, tested. |
| API | `services/api/src/routes/widgets.ts` | Catalog, configurations, privacy, scoped credentials, snapshots, actions, admin rollout flags. No separate widget backend. |
| Database | `database/migrations/0027_widgets.sql` | `widget_configurations`, `widget_privacy_preferences`, `widget_credentials`, `widget_action_receipts`, `widget_feature_flags`. |
| App bridge | `apps/mobile/modules/noor-widgets` | Local Expo module: writes snapshots and the credential into shared storage, reloads widgets, hands back queued actions. Android Glance widgets live here too. |
| App orchestration | `apps/mobile/src/lib/widgets.ts` | Issues the credential, fetches snapshots, drains queued actions, clears on sign-out/account switch/unlink, debounced refresh on realtime hints. |
| App screens | `apps/mobile/src/features/modules/widgets.tsx` | Gallery, Studio (create/edit design), Privacy Center, setup guide. |
| iOS extension | `apps/mobile/widgets/ios/*.swift` → `ios/NoorWidgetExtension` | WidgetKit + App Intents, generated into the Xcode project by `plugins/with-noor-widgets.js`. |
| Android | `modules/noor-widgets/android` | Glance widgets, receivers, configure activity, WorkManager boundary worker. |

## Data flow

```
App (full session) ──POST /widgets/credentials──▶ API ──▶ scoped `nwt_` token (30 days, revocable)
App ──GET /widgets/snapshots──▶ API ──sub-requests as the user──▶ /world, /love-notes, /drawings, /deen/prayer/times, /life/tasks …
App ──writeSnapshots──▶ App Group container (iOS) / app files dir (Android)
Widget timeline ──reads──▶ snapshots.json  (renders offline until the snapshot expires)
Widget button ──AppIntent / ActionCallback──▶ optimistic local change ─▶ POST /widgets/actions (Widget credential) ─▶ owning feature route
```

Snapshots are built by calling the existing feature routes **as the user** through an internal
`app.fetch` with a one-minute, access-only session that is deleted afterwards. Every rule those routes
already enforce (couple membership, privacy, sealed content, entitlements) therefore applies to widgets
without being re-implemented.

## What is not promised

- Real-time updates. The OS decides when a widget redraws (WidgetKit budgets, Android launcher and Doze).
  The app refreshes snapshots on launch, on foreground and 2.5 s after a burst of realtime events.
- Exact-minute prayer transitions. Timelines include entries at each prayer time; the OS may render late.
- Placing widgets from the app. People add widgets from the system picker (see the setup guide).
