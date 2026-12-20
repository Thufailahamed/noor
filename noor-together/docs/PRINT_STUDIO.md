# Print Studio

Engine: `packages/creative/src/print.ts` (`PRINT_PAGE_SIZES`, `normalizePrintSpec`, `printGeometry`, `validatePrintProject`, `buildImagePdf`, `inspectPdf`); server: `routes/creative.ts` + `lib/creative.ts`; mobile: `features/creative/print.tsx`.

## Print specifications

Page presets: A4, US Letter, square photo books (8 in, 10 in), portrait 8×10, landscape 10×8, A5, card 5×7, poster A3, custom. Users choose orientation, margin, bleed (0–5/10 mm), safe area, DPI (150–600, default 300), paper type (matte, gloss, linen, cotton), page count (1–100), visibility and optional linked Creative Studio project.

`printGeometry` computes trim, bleed and media boxes in mm and points, pixel dimensions at the chosen DPI and safe-area rectangles, and warns on unrealistic values. `validatePrintProject` checks page count and available photo dimensions against placed print size (unknown dimensions produce a warning rather than fake certainty). Nothing is certified as professional print-ready; the UI language is “Proof read” and explicitly disclaims colour matching/certification.

## PDF pipeline (real, multi-page)

1. Mobile renders linked creative project pages or accepts user-uploaded page JPEGs. For linked projects, pages are rendered on-device with the shared renderer and captured at print width via view-shot, then uploaded as private JPEG artifacts.
2. `POST /creative/exports` with `kind: 'print_project'`, `format: 'pdf'`, `printProjectId` and `pageMediaIds` validates ownership and MIME (`image/jpeg` only, max 100 pages), then `assembleCreativePdfFromMedia` builds a binary PDF with JPEG pages embedded as `DCTDecode` XObjects at the print spec dimensions.
3. The completed export is stored as a private/shared artifact and can be downloaded/shared. Tests validate PDF magic header, page count, page box dimensions, rejection of non-JPEG/stolen media, and visibility isolation.
4. Print project creation/update validates spec and records geometry/validation JSON; owner/spouse permissions and archiving are tested.

## Honest limitations

- PDF pages are raster images; text is **not selectable or searchable** in the PDF. Vector PDF export is not implemented.
- Safe-area/crop marks and page numbers in the PDF are limited to metadata/geometry; the rendered page image is the device preview without automatic crop-mark overlay.
- No print vendor API integration, ICC colour profiles or physical printer tests.
