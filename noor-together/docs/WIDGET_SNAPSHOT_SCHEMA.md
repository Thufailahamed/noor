# Widget Snapshot Schema (v1)

`GET /widgets/snapshots` → `SnapshotBundle { schemaVersion, accountScope, generatedAt, snapshots: WidgetSnapshot[] }`.

`WidgetSnapshot` fields: `schemaVersion`, `widgetKind`, `configurationId`, `accountScope` (opaque hash; a mismatch after
an account switch discards the file), `generatedAt`, `expiresAt`, `revision`, `state`
(`ready | empty | needs_setup | needs_pairing | unavailable | signed_out`), `privacy` (`visible | neutral | hidden`),
`theme`, `appearance`, `size`, `title`, `link` (`noortogether://w/...`), `actions[]` (`kind, label, ref, expectedRevision?, params?`), `data`.

`data` by kind: `pet` (name, species, pose, environment), `note` (title/excerpt only when visible, from-label only with
`showSpouseName`, opened flag), `drawing` (decimated strokes on a 0–1000 grid, ≤80 strokes, ≤1600 points), `together`
(since date, label, caption — elapsed time is computed on device), `affection` (gesture keys/labels, last received label),
`prayer` (time zone, three days of times as ISO instants), `tasks` (≤8 items: id, title, done, version; open count).

Expiry: `short` 6 h (notes, canvas), `day` 26 h (pet, tasks), `schedule` 3 days (prayer, together, affection).
Expired snapshots render "Open to refresh"; prayer times remain valid for their three days.
No snapshot contains message bodies beyond the excerpt, photos, raw media URLs, email addresses or tokens.
