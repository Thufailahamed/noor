# Creative offline drafts and sync

## Implemented

- `apps/mobile/src/lib/local-drafts.ts` provides an encrypted SecureStore registry and helpers `saveSecureDraft`, `readSecureDraft`, `deleteSecureDraft`; `tokenStore.clear()` triggers cleanup of all registered drafts on logout.
- Collage Studio saves its working draft locally after changes and restores it on return, displaying a “nothing uploaded until you save” notice.
- Creative Editor saves an encrypted project draft on each change (debounced autosave attempts; immediately on local changes), keyed `noor.creative.project.<userId>.<projectId>` with the document and base version. On load, if the local draft differs from the server document, it offers Restore draft / Discard draft. Save failures/conflicts retain the local draft.
- Memory Room theme/layout is saved locally per user and labeled device-local.
- Other Phase 7 memory drafts already use the same draft registry (logout cleanup fix).

## Not implemented / honest limits

- No full offline operation queue for creative mutations (create/save/delete operations are not replayed automatically when connectivity returns).
- No offline media cache or chunked resumable uploads for rendered exports; if device capture/upload fails, the export job cannot complete until retried.
- Drafts contain document JSON and lightweight metadata, not binary media photographs; offline preview relies on whatever authorized images are already cached by the runtime.
- Local draft conflict resolution is user choice (restore or discard), not automatic field-level merge. Engine helpers for merging (`mergeOfflineChanges`) exist and are unit-tested but not wired into the mobile conflict UI.
