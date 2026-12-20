# Relationship Timeline (Our Story)

Our Story is a shared, editable vertical editorial timeline. It never assumes that every couple has the same milestones and never generates milestones from private messages, photographs or worship records.

## Data model

- `relationship_milestones`: couple-scoped milestone with `title`, `description`, `category` (`first_meeting`, `engagement`, `nikah`, `wedding`, `first_home`, `first_trip`, `first_ramadan`, `first_eid`, `graduation`, `career`, `hajj`, `umrah`, `family`, `anniversary`, `custom`), `custom_category`, `happened_on`, optional approximate location label/city/country/precision/rounded lat-lng, `cover_media_id`, `illustration_key`, `is_first`, `is_visible`, `is_favorite`, `sort_order`, `related_scrapbook_id`, soft delete `deleted_at`.
- `relationship_milestone_media`: photos/videos/audio attached to a milestone with captions/order.
- `timeline_entries`: records milestone entries (and supports custom chronological entries); timeline API merges visible milestones with accessible memory entries.
- `memory_milestones`: many-to-many link between memories and milestones; a memory can also carry a direct `milestone_id`.
- `memory_tags`, `album` links and media captions feed the memory FTS index.

## API

- `GET /memories/timeline?year=` → `TimelineDto` with merged entries sorted newest-first, year counts, milestones, firsts. Includes accessible shared memories + own private memories of the caller (partner private excluded).
- `GET /memories/milestones?first=1&category=&includeHidden=1`, `POST /memories/milestones`, `PATCH /memories/milestones/:id`, `DELETE /memories/milestones/:id` (soft delete), `POST /memories/milestones/reorder`.
- `GET /memories/firsts` → milestones with `is_first=1` plus memories flagged `is_first`; `POST /memories/firsts` creates a custom first milestone.
- Milestone media authorization: media must belong to couple and be owned by caller or couple-visible; attaching adds `media_references` (`ref_type='milestone'`) and recomputes visibility.

## Mobile experience

`apps/mobile/src/features/memories/story.tsx`:

- Editorial hero, year filter chips, vertical timeline grouped by year with left rail dots, large photograph or original illustration, date/category eyebrows, "A first" pill.
- Add/Edit milestone sheet: title, description, date, category chips (all categories incl. custom), custom category, illustration picker (8 motifs), is-first toggle, show-on-timeline toggle, photo attachments (upload optimized images), existing media ids.
- Hide/show, delete (confirm; linked memories kept), reorder mode with up/down accessible buttons, duplicate prevention of hidden entries in timeline.
- Milestone memory links open the memory; memory entries open detail; non-milestone memory entries appear in chronological order.
- Our Firsts screen: illustrated cards grid, recommended idea chips only as empty-state prompts (never fake data), add-first sheet with title/date/description/illustration; details can be edited from Our Story.
- Wedding book accessible from Our Story header.

## Firsts privacy

- Users create custom first experiences; nothing is inferred from private messages or photos.
- Firsts may be hidden/shown via milestone visibility and deleted without deleting linked memories.

## Limitations

- Timeline entries are derived from milestones + memories; `timeline_entries` supports custom entries in schema but no dedicated UI for free-standing custom timeline entries beyond milestones.
- Megrim/Islamic/Hijri milestone dates are stored as Gregorian dates; optional Hijri display is shown only as an estimated calendar readout in Memory Calendar.
- No drag-and-drop timeline ordering on native; accessible up/down reorder in sheet/buttons is provided.
