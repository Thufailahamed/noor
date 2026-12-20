# Widget Configuration Schema

`POST /widgets/configurations` body (`widgetConfigurationInputSchema`, strict):
`kind`, `name` (1–40), `size` (must be allowed for the kind and platform), `platform` (`ios|android`), `themeKey`,
`appearance` (`system|light|dark`), `accent` (hex, premium only), `options` (strict):
`anniversaryId`, `taskListId`, `includePersonalTasks`, `gestureKeys` (≤4), `petActions` (≤3 of pet/feed/play),
`environment`, `stationery`, `caption` (≤60).

`PATCH /widgets/configurations/:id` takes the same fields (minus kind/platform) plus `baseVersion`; a stale version
returns `409 version_conflict`. Up to 40 designs per person. Designs are personal: a spouse never sees or edits them.
Configuration values are never treated as authorization — every snapshot re-checks access through the feature routes.
