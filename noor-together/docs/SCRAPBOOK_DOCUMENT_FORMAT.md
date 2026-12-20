# Scrapbook Document Format

Source of truth: `packages/memories/src/scrapbook.ts`. Database column `scrapbook_pages.document` is JSON text; the same shape is mirrored as `ScrapbookDocumentDto` in `@noor-together/types`.

## Schema v1

```json
{
  "schemaVersion": 1,
  "backgroundKey": "paper-default",
  "backgroundTint": null,
  "elements": [
    {
      "id": "el_ab12cd34ef56",
      "type": "photo",
      "x": 0.08, "y": 0.08, "w": 0.84, "h": 0.55,
      "rotation": 0, "z": 0, "opacity": 1,
      "locked": false,
      "mediaId": "uuid-or-null",
      "mediaKind": "image",
      "caption": "Our Nikah",
      "alt": "The nikah arch in the courtyard",
      "crop": { "x": 0, "y": 0, "scale": 1 },
      "frameKey": "frame-ivory",
      "cornerRadius": 0,
      "memoryId": null,
      "voiceMediaId": null,
      "decorative": false
    }
  ]
}
```

### Element types

`photo`, `text`, `sticker`, `frame`, `shape`, `tape`, `line`.

### Common fields

- `id`: 1–48 chars `[a-zA-Z0-9_-]`; regenerated if malformed or duplicate.
- `x, y, w, h`: normalised 0..1; clamped; element kept inside page (`x+w <= 1`, `y+h <= 1`).
- `rotation`: degrees −180..180.
- `z`: integer 0..500, compacted to sequential order after normalisation.
- `opacity`: 0.05..1 (default 1).
- `locked`: optional boolean (editor blocks gestures on locked elements; accessible buttons still act only when selected).

### Type-specific fields

| Type | Fields | Notes |
|---|---|---|
| photo / frame | `mediaId`, `mediaKind` (`image|video`), `caption` (≤300), `alt` (≤300), `crop {x,y,scale}`, `frameKey`, `assetKey`, `memoryId`, `voiceMediaId`, `cornerRadius` | `voiceMediaId` renders a voice element placeholder; `panZoom`/embedded voice metadata comes from linked media; missing media renders a graceful placeholder |
| text | `text` (≤2000), `fontFamily` (`serif|sans|hand`), `fontSize` 8..96 (base pts at 360pt width), `fontWeight` (`regular|medium|semibold|bold`), `fontStyle` (`normal|italic`), `lineSpacing` 0.8..2.5, `color` hex (≤16 chars string, UI provides palette), `align` (`left|center|right`), `background` hex/null, `cornerRadius` 0..48 | |
| sticker / tape | `assetKey` (defaults `sticker-sprig` / `tape-linen`) | Original motif key |
| shape / line | `shape` (`rect|circle|arch|heart|line|oval`), `color`, `cornerRadius` 0..64 | line renders as horizontal rule |

## Normalisation rules (`normalizePageDocument`)

- Never throws on untrusted input; returns `{ document, issues }`.
- `backgroundKey` must match `/^[a-z0-9_-]{1,64}$/i`, else `paper-ivory`.
- `backgroundTint` must be `#RRGGBB` or null.
- Arrays truncated to `MAX_PAGE_ELEMENTS = 80`; invalid element types dropped; duplicate ids regenerated; text truncated to 2000 chars; numeric values clamped; unknown fields ignored.
- `assertValidPageDocument` throws for server-side strict use.
- API save endpoint normalises and returns validation `issues` alongside the saved page.

## Operations

- `upsertElement(document, element)` / `removeElement` / `duplicateElementInDocument` (offset +0.03, fresh id) / `reorderElements(direction: front|back|forward|backward)`.
- `alignmentGuides(document, movingId, threshold=0.015)` returns page/sibling edge and center alignments.
- `instantiateTemplate({layout, pageSize})` normalises a template and issues fresh element ids / clears media ids.
- `documentsEqual(a,b)` ignores ids/z for change detection.
- `newElementId()` returns `el_` + 14 hex chars from crypto UUID.

## Versioning

Every saved change creates a monotonically increasing `scrapbook_pages.version` and a row in `scrapbook_page_versions` with the full document, author, timestamp and optional note. Initial page creation stores version 1. Restoring an earlier version creates a new version (never rewrites history). Unique `(page_id, version)` prevents duplicate version writes under concurrency.

## Media references derived from documents

On page save, the API:
1. Validates every `mediaId` and `voiceMediaId` element is attachable/authorized to the caller (`assertAttachableMedia`).
2. Rebuilds `media_references` rows with `ref_type='scrapbook'`, `ref_id=scrapbookId` from all non-deleted pages' documents.
3. Rebuilds `scrapbook_memory_links` from element `memoryId` values.
4. Recomputes `media_assets.visibility` for removed/re-added media.

A structured document is never flattened into a single image as primary storage; `scrapbook_pages.preview_media_id` references an optional derived preview image.
