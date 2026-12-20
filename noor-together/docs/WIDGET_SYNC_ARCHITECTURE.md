# Widget Sync Architecture

`apps/mobile/src/lib/widgets.ts`:
- `useWidgetSync(userId, coupleId)` in the root layout. Issues a credential once per user+couple, syncs on mount and foreground.
- Concurrent syncs coalesce (one follow-up run). Realtime events schedule a debounced sync.
- Account switch or couple change → `clearWidgets()` before anything else is written.
- Sign-out, session expiry and account deletion go through `tokenStore.clear()`, which calls `widgetBridge.clearAll()`.
Server side, logout/logout-all revoke the session family, which invalidates the widget credential; unlinking invalidates
credentials bound to that couple.
