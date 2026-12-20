# Religious source registry

## Table

`content_sources` (extended in migration `0021_our_deen.sql`) holds:
`id`, `title`, `reference` (reference format), `url`, `license`, `created_at`, plus `kind`, `author`, `publisher`, `edition`, `language`, `reference_format`, `license_url`, `verification_status` (`verified` | `cited` | `pending` | `failed`), `verified_by`, `verified_at`, `content_version`, `notes`, `updated_at`.

## Core registered sources

| ID | Content | Verification |
|---|---|---|
| `tanzil-uthmani` | Quran Uthmani text, Tanzil Project, Uthmani 1.1, CC BY 3.0 | `verified` by SHA-256 integrity check |
| `quranenc-english-saheeh` | English translation, Noor International Center via QuranEnc.com, v1.1.2 | `verified` by pack SHA-256 |
| `quran-foundation` | Content API (audio/tafsir metadata when configured) | `pending` (needs live credentials/terms) |
| `sunnah-collections` | Hadith citations imported from the audited lifestyle library | `cited` (wording verified against library; scholarly authenticity review pending) |
| `citation-<hash>` | One row per distinct citation string from the lifestyle library | `cited`; each `islamic_content.source_reference` stores the exact citation |
| `noor-editorial` | Original NOOR editorial writing | `verified` editorial |
| `noor-artwork` | Original NOOR artwork | `verified` |

## Linking rules

- Every row in `islamic_content` that can be published has `source_id` not null (database CHECK) and `source_reference` where a citation exists.
- Public `GET /deen/sources` returns registry entries as transparency; `GET /deen/content/:id` returns the linked source entry.
- Admin endpoints `GET/POST /admin/deen/sources` manage records; source edits are audited in `audit_logs`.
- **Never fabricate citations or authenticity gradings.** If a citation is uncertain, the content must remain a draft or be marked `pending`; `verification_status='failed'` is reserved for failed checks.
- Content versioning: `islamic_content.version` increments on edit; the previous snapshot is saved in `content_versions` before update for rollback. Rollback restores content as a new draft requiring fresh verification.
