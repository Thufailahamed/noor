# Creative Studio security review

## Access control

- All `/creative/*` routes require an authenticated user; couple-scoped routes use `requireCouple()` which derives couple id from session and rejects users without an active couple. Paired-only actions (gifts) use `requireCouple(true)`.
- Resources are fetched with couple ownership predicates and user visibility checks (owner or shared active project/film/print project; recipient after gift delivery). Unauthorized access returns 404 to avoid existence leaks in most cases, or 403 for owner-only operations on shared resources.
- Admin `/admin/creative/*` routes require existing admin session + permissions (`content.read`, `catalog.manage`, `overview.read`) and audit mutations. Admin overview returns aggregate counts and never selects private project rows.
- Uploaded media referencing creative containers is authorized via `validateDocumentReferences`/`assertAttachableMedia`; media references are re-synced on saves and exports; private project media is not attachable by the spouse unless the media itself is accessible.

## Input validation

- Zod schemas bound all string lengths, ids, arrays, numbers, enums and JSON object shapes; creative routes allow a 2 MB JSON body for documents. Document normalization re-validates/limits pages, layers, text lengths, colors, transforms, paths and references; invalid elements are dropped or reported as issues.
- Interactive objects strip disallowed fields for sealed capsules; URLs/paths are not accepted as external media sources (media ids only).
- PDF export accepts only owned `image/jpeg` media; MP4 completion accepts only owned `video/mp4`.

## Realtime & audit

- Published events are ID/status metadata only; no document content or gift contents. Tokens/passwords never included.
- Audit logging exists for admin template/asset/collection mutations.

## Known gaps

No external security audit/penetration test, no E2EE claim, no malware/content scanning of uploaded binaries beyond existing media magic-byte checks, and no rate-limiting specific to heavy export endpoints beyond global API limits. Local drafts rely on SecureStore.
