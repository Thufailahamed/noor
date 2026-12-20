# Document Vault Security Report (Phase 8.2)

Scope: `vault_documents` (0025) + `routes/life-collab.ts` (CRUD/share/download) + generic
media path (`routes/platform.ts`).

## Controls verified

- Private by default; reads filter `(visibility='shared' OR owner_id=?)`; edit/delete/
  share are owner-only; delete revokes sharing immediately.
- High-risk categories (`travel_document`, `marriage_certificate`, `property`) **cannot
  carry files**: upload rejected on create and on category change to a high-risk category.
- Downloads are proxied checks: media row must match owner referencing, visibility
  rechecked, `private, no-store`, `nosniff`, filename sanitized, downloads audit-logged.
- Generic `/media/:id` requires ownership or `visibility='couple'`; vault sharing does not
  set couple visibility, so a revoked spouse cannot use the exposed media id as a bypass
  (verified in audit). Caveat: if that asset is later referenced by a shared memory/album,
  memories visibility recomputation could flip it couple-visible independent of vault
  revocation (P3 latent — consider excluding vault-owned media from reference-based grants).
- Expiry automation emits owner-scoped personal events only (never shared).

## Limitations (disclosed, unchanged in 8.2)

- **No application-level encryption** beyond R2 storage; **no reauthentication/biometrics**
  for share/download of sensitive documents. In-app copy states this honestly. Safe posture
  depends entirely on high-risk uploads staying disabled.
- Mobile vault UI is metadata-only: no file picker, no download/view button — server
  download endpoint is effectively API-only for mobile users (P2 functional gap).
- Client-supplied `file_name/mime/size_bytes` stored from create payload instead of copied
  from the validated media row (display spoofing only; download uses media-row mime/bytes).
- DTO exposes `mediaId` to the shared spouse (safe today per above; see latent caveat).

## §45 completion checklist

Private storage ✓ · Authorization ✓ · Signed URLs: N/A (proxied Bearer delivery instead) ·
Revocation ✓ (immediate on delete/share-change) · Secure local caching: mobile has no
vault cache (nothing to leak locally) · Reauthentication ✗ (open) · File validation ✓
(media pipeline magic bytes/sizes) · Storage limits ✓ (couple quota) · Logout cleanup:
server tokens revoked; no local vault files exist on mobile.

## Conclusion

Server vault: **production-candidate for low-risk documents only**, with reauthentication
and mobile file flows as prerequisites for any sensitive-document enablement. Do not enable
identity-document uploads until reauth + encryption decisions are implemented and tested.
No E2EE claim is made anywhere in product copy (verified).
