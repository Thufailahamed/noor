# Islamic content studio (admin)

Phase 6.1 expands the existing Next.js admin console (`apps/admin`) with a structured content studio while preserving the Phase 6 source registry, workflow, reports and Quran/audio panel.

## Admin sections

`apps/admin/lib/sections.ts`:
- `deen-studio` — Islamic Content Studio (new).
- Existing `deen-overview`, `deen-content`, `deen-sources`, `deen-reports`, `deen-learning`, `deen-activities`, `deen-home`, `deen-quran` remain.

`DeenStudio` (`apps/admin/lib/deen-admin.tsx`) tabs:
1. **Journey days** — select one of 30 days; edit title/theme/environment/keywords, validated Quran reference (surah/ayah), sourced dua id, editorial reflection, optional activity, journal prompt, review/publication status. Saving calls `PUT /admin/deen/journey/:day`; shows version snapshots from `GET /admin/deen/journey/:day/versions` with "Restore as draft" rollback.
2. **Discovery** — structured editor for cards (category, kind, title, summary, body, payload JSON, art key, source note, review/status), with version history and rollback.
3. **Publication gates** — plain-language reference of server/database gates.
4. **Stationery / Environments / Session templates** — registry tables with publish/draft/archive and review toggles (permission-checked).
5. **Reflection cards** — edit only editorial context note and prompt plus review/publication state; Quran reference, Arabic and translation are immutable. Any change re-enters review semantics.

Existing content workflow UI also gained a **Rollback latest version** action per row (calls `/admin/deen/content/:id/versions` then `/rollback`).

## Admin endpoints added

- `GET /admin/deen/studio/registries` — journey, discovery, stationery, immersion environments, reflection cards, session templates.
- `GET /admin/deen/journey`, `PUT /admin/deen/journey/:day`, `GET /admin/deen/journey/:day/versions`, `POST /admin/deen/journey/:day/rollback`.
- `GET /admin/deen/discovery`, `PUT /admin/deen/discovery/:id`, `GET /admin/deen/discovery/:id/versions`, `POST /admin/deen/discovery/:id/rollback`.
- `PATCH /admin/deen/studio/reflection-cards/:id` (content.review; accepts only status/reviewStatus/contextNote/prompt).
- `PATCH /admin/deen/studio/stationery/:key`, `/environments/:key` (catalog.manage), `/session-templates/:key` (content.review).
- `GET /admin/deen/overview` extended with `studio` counts (`journeyDays`, `discoveryCards`, `stationery`, `environments`, `sessionTemplates`, `reflectionCards`, `versions`).

## Review, versioning and audit

- Editing Journey/Discovery content writes a row to `deen_studio_versions` (`entity_type`, `entity_key`, `version`, `snapshot`, `reason`, `created_by`, `created_at`).
- Rollback restores the snapshot with `review_status='draft'`, `content_status='draft'` or `status='draft'`; republication requires fresh approval. Server and DB triggers reject publication without `editorial_approved`/`scholarly_approved` (journey/reflection/discovery) or `scholarly` (Phase 6 sensitive types).
- Every mutation writes an `audit_logs` row (`deen.studio.*`, `deen.content.*`).
- Permission tests: content_editor (content.edit/catalog.manage) cannot call content.review endpoints (403); content_reviewer (content.review) cannot edit Journey or stationery (403).

## Privacy boundary

The studio screens and `GET /admin/deen/studio/registries` never query `deen_journal_entries`, `deen_dua_letters`, `deen_dua_garden_markers`, `deen_spiritual_journey_entries`, `deen_duas`, `prayer_records`, `fasting_records`, `dhikr_sessions`, `charity_contributions`, `deen_savings_contributions` or `zakat_plans`. Tests seed secret private content for a couple and assert that none of it appears in any admin response or overview counter.

## Localisation and preview

- Draft preview: admins edit drafts and Journey day rollback states; a dedicated side-by-side mobile preview was not built (content can be inspected in the mobile app when published or via API response).
- Localization workflow for editorial content: existing `language` fields on content remain; no automated translation tool was added and no unreviewed machine translations are published. UI localization strings for new screens are in `packages/localization/src/en.ts` (English complete; other locales intentionally fall back to English pending human translation).

## Scheduled publication

Phase 6 content workflow supports draft/review/approval/publish and rollback; a timed scheduler for future publication was **not** implemented. Dua Letter scheduled delivery is separate and handled hourly. This is listed as a remaining studio enhancement.
