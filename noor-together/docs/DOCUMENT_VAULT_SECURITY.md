# Document Vault Security

## Implemented
- `vault_documents` metadata is private by default (`owner_id`, `visibility` private/shared). Only the owner can edit, share, revoke or delete. Search is over user-entered metadata only.
- Optional file attachment links an existing private `media_assets` record owned by the user in that couple; allowed types are PDF, JPEG, PNG and WebP up to 15 MB. Binary bytes live in private R2 (`MEDIA` bucket), never D1. No public URLs.
- `GET /life/documents/:id/file` re-checks document visibility on every request, verifies media ownership/couple/status, streams from R2 with `private, no-store`, `nosniff` and attachment disposition, and logs a sharing event.
- Sharing and revocation are explicit (`PUT /life/documents/:id/share`), logged in `vault_document_sharing_events`; revoking shared visibility blocks partner access immediately (404).
- High-risk identity document categories (`travel_document`, `marriage_certificate`, `property`) reject file uploads (`high_risk_upload_disabled`) and can store metadata notes only.
- Expiry renewal reminders opt-in create private reminders via the unified engine.

## Honest limitations / NOT implemented
- No application-level encryption or customer-managed keys; no end-to-end encryption claim is made. Files are protected by private R2 access control and API authorization.
- Reauthentication and device biometric gates are not implemented (deferred to Phase 8.1 security work), nor are malware scanning or native document-picker UI.
- Key-management/recovery model for encrypting identity documents must be designed and independently reviewed before enabling those uploads.
