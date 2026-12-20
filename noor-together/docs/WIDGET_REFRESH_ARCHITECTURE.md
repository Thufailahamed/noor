# Widget Refresh Architecture

| Trigger | iOS | Android |
|---|---|---|
| App launch / foreground | `writeSnapshots` + `reloadAllTimelines` | write + `updateAll` |
| Realtime event burst | debounced 2.5 s sync | same |
| Widget action | optimistic redraw, send, refresh | same |
| Timeline boundaries | entries at prayer times, midnight, expiry | `BoundaryWorker` at next prayer / midnight (inexact) |
| Stale snapshot when drawn | timeline `.after` triggers a provider fetch with the widget credential | `provideGlance` refreshes when older than the kind's interval |

Minimum intervals per kind are in the registry (`refresh.minIntervalMinutes`). The OS can delay any of these.
