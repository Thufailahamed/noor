# Academy Certificates

Optional completion records for finished courses. Eligibility (`certificateEligible` + API):
**every published lesson completed** and a **passing assessment (≥70%)**. Issuance is idempotent
per user+course (`UNIQUE(user_id, course_id)`); re-issuing returns the existing record.

## Record contents

Course title, participant name (user-entered or profile display name), identifier
(`NOOR-ACAD-XXXXXXXX`), design key (`academy-certificate-emerald-v1` default), issue date.
Export: owner-only JSON or plain-text rendering of the record
(`GET /academy/certificates/:id/export`). A designed PDF/image plate is a production asset task;
the text export honestly states the record's nature.

## Honesty labelling (everywhere, including exports)

Certificates are labelled **"NOOR Together course completion record — not an accredited
qualification, professional certification or religious authority."** Names are never published or
shared automatically; there is no public verification directory in Phase 10 (the identifier is a
record reference, not a public credential).

## Verification

API test (Journey 10): early issuance 403 → complete all lessons → assessment 100% → issue 201 →
second issue returns `alreadyIssued` → other users 404 on export → text export contains the
identifier and the not-accredited label.
