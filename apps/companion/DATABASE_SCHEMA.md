# Data

## Server

The same Drizzle schema and migrations as NOOR (`database/`), applied to a separate D1 database. No new
tables yet.

## Device

`noor-guest-v1`: inherited (see `src/store.ts`).

`noor-companion-v1` (`src/companion/store.ts`): `profile`, `knowledge`, `goals`, `habits`, `habitLog`
(day, habit, count), `salahLog` (day, prayer, done/exempt/skip), `ticks`, `activeDays`.

The companion data is not synced, exported or backed up by the app. Deleting the app removes it.
