# Creative Studio privacy

## Principles

- Creative projects are private by default (`visibility` = `private`); sharing with the spouse is explicit.
- Private projects, documents, pages, versions, comments, print projects, films, gifts and export artifacts are denied to the spouse and outsiders with 404/403. Only privacy-safe aggregate counts and original catalog metadata are visible to admins.
- Sealed scheduled gifts never expose title, message, items or item count to the recipient before delivery. Realtime events carry IDs/status only (no project content, gift contents or private media URLs).
- Media access is computed in `recomputeMediaAccess` from reference containers: `creative` media is accessible when the owning project is shared/active (not deleted/archived); `film_project` follows film visibility/status; `print_project` follows print project visibility/status; `gift` media is accessible to sender while draft/scheduled and to recipient after delivered; otherwise owner-only. Revoking sharing, cancelling/deleting gifts, deleting projects or unlinking couples updates references and access.
- Sealed capsule interactive objects store only `capsuleId`; all other content fields are stripped during document normalization. Opening still requires the Phase 7 capsule authorization.

## Tested behaviours

The API integration suite verifies: outsider/spouse visibility for private and shared projects; admin aggregate-only overview and metadata endpoints; edit reservations preventing simultaneous page edits by spouse; recipient cannot view cancelled/scheduled sealed gifts; unrelated account cannot access creative endpoints; print export media ownership (stolen spouse media rejected); film timeline media authorization; private film/session hiding; Quran-recitation music validation; JSON/PDF export visibility; and unlink cancellation of scheduled gifts/sessions.

## What is not claimed

- No end-to-end encryption: data is encrypted in transit (HTTPS) and media stored privately in R2, but the server/operator can process data needed for features.
- No external penetration test or malware scanning of uploads beyond magic-byte checks/image handling in the existing media pipeline.
- Local drafts live in Expo SecureStore and are removed on logout through the draft registry, but forensic secure-wipe guarantees depend on the OS.
