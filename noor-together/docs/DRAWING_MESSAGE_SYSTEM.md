# Drawing Message System

## Purpose

A calm, private drawing canvas for hand-drawn notes shared between spouses, and for creative daily activities and Open When letters. Drawings are vector stroke data (no DOM/canvas dependency, no AI generation).

## Data model

`drawings` (migration `0011_phase4_1.sql`):

- `id`, `couple_id`, `author_id`
- `title` (optional, ≤80 chars)
- `strokes` JSON array of `{ color, width, points: [{x,y}], erase? }` normalized to 0–1 so drawings render at any size
- `background` (`cream`, `white`, `blush`, `mint`, `sky`, `night`)
- `width`, `height` (logical canvas; default 320×420)
- `status`: `draft` | `sent` | `deleted`
- `opened_at`, `saved_at`, `created_at`, `updated_at`, `deleted_at`

Validation in `packages/validation` (`drawingSchema`) limits stroke count, point count, colors and normalized coordinates to prevent oversized payloads. The mobile canvas also samples points by distance and caps work per stroke.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/drawings` | Own drafts + all sent drawings in the couple |
| POST | `/drawings` | Create draft |
| GET | `/drawings/:id` | Authorized read; other spouse cannot read a draft (404) |
| PATCH | `/drawings/:id` | Author-only edit |
| POST | `/drawings/:id/send` | Author-only; seals and notifies partner (`studio`, neutral, route only) |
| POST | `/drawings/:id/open` | Recipient records first open; author open is a no-op |
| DELETE | `/drawings/:id` | Author-only soft delete |

## Rendering

`DrawingPreview` (`packages/ui/src/connection-art.tsx`) renders strokes with `react-native-svg` paths over the paper color. Stroke width scales with `stroke.width / 320` so previews and full-screen views match.

The canvas (`apps/mobile/src/features/connect/studio-screens.tsx`, `DrawingScreen`) uses `PanResponder` and an SVG overlay:

- 8 ink colors, eraser, 4 brush sizes
- undo / redo, clear canvas
- 6 paper backgrounds
- title, local SecureStore draft backup, server draft save
- save as private draft, send to spouse, or **Use for today's activity** (`/connect/drawing?daily=<dailyId>`) which stores the saved drawing id in the query cache for the answer composer (no auto-send) and returns to the question screen.

When used in a daily activity the drawing id is submitted with the answer; the server verifies the drawing belongs to the same couple and author and stores `drawing_id` on `question_answers`. The drawing contents remain hidden from the partner until mutual reveal. A voice/photo/drawing answer still accepts a text caption fallback.

## Postcards and Open When letters

- Postcards can reference an author-owned drawing (`drawingId`), rendered on the postcard.
- Open When letters can attach an author-owned drawing (`drawingId`); sealed metadata hides it until the recipient opens the letter.

No drawing content is sent through notifications, realtime payloads or analytics — only ids for refetching.

## Privacy and permissions

- Drafts are visible only to the author; couple members cannot fetch a partner draft.
- All queries are couple-scoped; a third account cannot read drawings.
- Deleting is a soft delete from lists and reads.

## Tests

`services/api/test/phase41.test.ts` covers drawing creation, author-only draft privacy, sending, partner open, invalid cross-couple references in daily answers/postcards/Open When letters, and validation failures.
