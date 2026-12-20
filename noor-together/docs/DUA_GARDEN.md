# Dua Garden

An optional visual organisation tool for supplications. It is symbolic only and explicitly avoids any religious scoring or acceptance signal.

## Hard rules (enforced in UI copy, API and docs)

- Flowers **never** grow from dua frequency.
- Duas are **never** classified as accepted or rejected.
- No animation represents Allah's response.
- No religious scores, rankings, virtual currency or streaks.
- Private by default; only markers with `visibility='shared'` appear in the spouse's shared garden.
- Categories are organisational labels only, not religious judgments.

## Categories and flowers

`GARDEN_CATEGORIES` (pure package): family, marriage, health, career, education, children, home, travel, aspirations. Each has a default flower; available original vector flowers: jasmine, rose, daisy, lavender, tulip, olive, bluebell, lotus, marigold, iris.

## Data and API

Table `deen_dua_garden_markers`: `id`, `user_id`, `couple_id`, `title`, `category`, `note`, `flower_key`, `visibility` (`private|shared`), `archived`, timestamps.

| Method | Path | Rules |
|---|---|---|
| GET | `/api/v1/deen/dua-garden` | Own unarchived markers + active spouse's shared unarchived markers, category/flowers metadata + notice. |
| POST | `/api/v1/deen/dua-garden` | Create marker; shared requires active partner (403 otherwise). Flower defaults to category flower. |
| PATCH | `/api/v1/deen/dua-garden/:id` | Owner only; can change visibility (turning private hides immediately for spouse). |
| DELETE | `/api/v1/deen/dua-garden/:id` | Owner only. |

## Mobile

`/deen/dua-garden` (`dua-garden.tsx`): original SVG garden board with sky, hills, fountain and arch; markers rendered as original SVG flowers placed deterministically in a grid, tap to edit own markers; separate plot for spouse-shared markers (tap shows read-only toast); add/edit form with category, flower, note, visibility; delete confirmation; persistent privacy/no-growth notices.

## Verification

API tests cover private default, explicit share visibility, immediate revocation, partner cannot edit/delete, solo user cannot share and unrelated accounts see nothing. Device visual check and RTL layout were not run.
