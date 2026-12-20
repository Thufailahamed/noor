# Islamic Discovery

Illustrated editorial learning cards, timelines, Arabic vocabulary and private unscored knowledge checks.

## Content model

Table `deen_discovery_cards`: `id`, `category` (quran, seerah, history, civilization, manners, marriage_family, ramadan, hajj_umrah, arabic), `kind` (`card|timeline|vocabulary|knowledge_check`), `title`, `summary`, `body`, `payload` JSON, `art_key`, `source_note` (required), `review_status`, `status`, `position`, timestamps. Trigger `deen_discovery_publish_gate` rejects publishing unless `review_status` is `editorial_approved` or `scholarly_approved`.

Progress table `deen_discovery_progress` (`user_id`, `card_id`, `saved`, `completed`, `last_viewed_at`) is private per user; knowledge check answers are local UI state only and never scored or stored.

## Seed content (28 published editorial cards)

- Quran knowledge: mushaf structure (114 surahs, 6,236 ayahs, 30 juz, 604 pages), reading with care, preservation overview.
- Seerah: Makkah/first revelation, Hijrah & Hijri calendar (timeline), Madinah community.
- History/civilization: short early-history timeline, Baghdad & House of Wisdom, astrolabes, paper/books, Al-Khwarizmi & algebra.
- Manners: tongue, neighbours/hospitality, visiting well.
- Marriage & family: mercy/tranquility (30:21), communication with compassion, healthy boundaries/not control (explicitly rejects coercion/surveillance and points to support).
- Ramadan: month of guidance, last ten nights (does not date Laylat al-Qadr).
- Hajj & Umrah: geography of Hajj, practical preparation (no visa claims; official sources).
- Arabic vocabulary: rahmah, sabr, shukr, tawakkul with Arabic word, transliteration, meaning and root letters.
- Knowledge checks: Quran structure, Ramadan basics, Arabic vocabulary (3 questions each, localStorage? no — in-memory only).

Every card carries a `source_note` distinguishing original NOOR editorial writing from rulings/tafsir and advising verification with qualified teachers. No historical scenes, dates or references were fabricated beyond widely taught general facts with explicit editorial framing.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/deen/discovery?category=&saved=1` | Published cards + progress flags + categories + notice. |
| GET | `/api/v1/deen/discovery/:id` | One card; records private `last_viewed_at`. |
| PUT | `/api/v1/deen/discovery/:id/progress` | Set `saved`/`completed` privately. |

## Mobile

- `/deen/discovery` — category chips, saved filter, illustrated cards.
- `/deen/discovery-card` — `DiscoveryArt` illustration, body, facts/steps, timeline events, vocabulary panel (Arabic display only, not calligraphy), interactive knowledge check with explanations and no score storage, save/mark read, plain-text share (`Share.share`) and sessions link.

## Admin studio

`PUT /api/v1/admin/deen/discovery/:id` creates/edits cards with validation, editorial/scholarly publication gate, audit log and `deen_studio_versions` snapshots; `GET .../versions` and `POST .../rollback` restore a draft for re-review (tested).

## Review status

All seeded cards are `editorial_approved`; any sensitive religious topic (e.g., fiqh) must not be published without qualified scholarly review. Device visual QA outstanding.
