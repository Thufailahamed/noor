# Academy Content Corrections

## Workflow (`POST /admin/academy/lessons/:id/correct`, `catalog.manage`)

1. Admin supplies a required `reason` and optionally corrected blocks/title.
2. Corrected blocks are re-validated with the same typed schema (422 on invalid).
3. The lesson's `version` increments, content is replaced, status returns to
   `correction_required` and `review_status` resets to `draft` — a corrected lesson goes through
   review and the publish gate again before learners see it.
4. The reason and actor are recorded in `academy_content_reviews` and `audit_logs`. History is
   preserved; historical course-completion records (enrollments, certificates, attempts) are
   never rewritten.

## Cache/download invalidation

Downloads store the lesson/course version they were taken at (`academy_downloads.version`), so
clients can detect stale offline copies after a correction. Lesson reads always serve the current
published version from D1; the mobile query cache invalidates on mutation.

## Learner notification

Material corrections should be communicated in-app (release notes / Academy notice). Phase 10
does not send correction push notifications; the version counter plus re-review gate is the
implemented mechanism, and silent publication of unreviewed changes is impossible by construction
(correction forces re-review).

## Withdrawal

Setting a lesson/course `status='archived'` (or `correction_required`) immediately removes it
from learner reads (published-only filters), including for enrolled users. Enrollments and
certificates remain as historical records.
