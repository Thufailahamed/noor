# Content Review Guide

## Roles and permissions

Admin roles are defined in `admin_roles` / `admin_permissions` and seeded in `reference.sql`:
- `content_editor`: create/edit content, packs, journeys and catalogs (`content.edit`, `catalog.manage`, `content.read`).
- `content_reviewer`: review and publish/withdraw content and translations (`content.review`, `content.read`).
- `support`: view/resolve reports and support requests (`support.manage`, `content.read` limited to users/couples/cases).
- `owner`, `analyst`: overview, flags, billing/audit as before.

Separation of duties is enforced server-side: editors cannot review; reviewers cannot edit; support cannot read the content library or summary. All admin routes require a session plus role permission (`admin.ts` `permit()`).

## Question workflow

1. **Draft:** `POST /admin/questions` or bulk import with `submitForReview: false`. Required: id, text (≥8 chars), supported category; optional metadata.
2. **Submit:** `POST /admin/questions/:id/submit` moves draft → `in_review` / `review_status=pending`.
3. **Review:** `POST /admin/questions/:id/review` with `status` (`approved | changes_requested | rejected`), `notes`, and `publish` boolean.
   - `approved` alone leaves a draft in `in_review` ready (or keeps already published state) without publishing.
   - `approved + publish:true` publishes.
   - `changes_requested` returns to `in_review`.
   - `rejected` retires the question.
   - Sensitive/religious content: `publish:true` is required; religious content also requires reviewer notes (source/reviewer rationale). Production policy: religious content needs qualified review with source documentation before publication.
4. **Versions:** every edit stores the prior row snapshot in `question_versions`; published edits increment `version` and return the item to `in_review`/`pending`, so live content can never be silently altered.
5. **Translations:** `POST /admin/questions/:id/translations` creates/updates a pending translation; `POST /admin/translations/:questionId/:language/review` approves/rejects.
6. **Reports:** families report questions (`POST /questions/:id/report`). Support lists `/admin/question-reports` and resolves as `dismiss`, `edit`, or `retire`; retiring withdraws the question from assignment immediately. Reports never include the reporter's answers.
7. **Bulk import:** JSON or CSV validated row-by-row; duplicate ids/texts (existing or within batch) rejected; unsupported categories/missing metadata produce per-row errors; accepted rows start in review or draft. See `QUESTION_CONTENT_GUIDE.md` for format.

## Catalogs

Use `PUT /admin/<resource>/:key` endpoints for mood definitions/support options, stationery, emotional interactions, appreciation prompts, ritual templates, preference categories/definitions/questions, notification templates, and `PUT /admin/journeys/:key` for journeys + activities. Pack management: `PUT /admin/question-packs/:key` with ordered question ids. Journey approval requires a non-clinical `professionalReview` note. Inspect current records with the matching `GET` admin endpoints (also listed in the Next.js admin dashboard sections).

## Privacy boundary for administrators

Admin responses and tables never include: question answers, drafts, love letters, future letters, moods, emotional reflections, private messages, message attachments, photos, voice notes, relationship preference responses, journey reflections, or ritual responses. Users list is masked (`ab`***`@domain`) and audited. There is intentionally no admin endpoint for private relationship content; accessing such rows requires direct database credentials, which are outside the admin role system and subject to Cloudflare account controls.

## Audit and visibility

Every admin mutation writes to `audit_logs` (`actor_id`, action, target type/id, timestamp). Dashboard sections update flags, starter counts, garden schedules, review decisions, question reports and content imports with audit entries. Content illustration usage is visible at `GET /admin/content/illustrations`; counts at `GET /admin/content/summary`.

## Pre-release content checklist

- [ ] Human editor reads all 504 reviewed launch questions (automated checks cover uniqueness, metadata and structure only).
- [ ] Sensitive/religious policy reviewed by a qualified reviewer; any published faith reflection has appropriate scholarly review.
- [ ] All 10 journey programs reviewed by a qualified relationship educator/counselor; descriptions avoid therapeutic claims (currently labelled editorial review only).
- [ ] Translations are human-reviewed before enabling locales beyond English.
- [ ] Remaining 1,796 in-review questions reviewed before publication; distribution remains intentional, not repetitive filler.
- [ ] Appreciation prompts, mood names and interaction labels reviewed for cultural inclusivity across Muslim communities.
- [ ] Public legal privacy policy/terms prepared and reviewed.
