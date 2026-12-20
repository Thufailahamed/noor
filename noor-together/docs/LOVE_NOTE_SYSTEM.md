# Love Note System

## Stationery collections (11)

Classic Romance, Soft Blossom, Ocean Breeze, Golden Memories, Botanical Garden, Moonlit Evening, Arabian Elegance, Minimalist Love, Anniversary Edition, Eid Wishes, Ramadan Reflections.

Each `stationery_definitions` row carries: background, accent, ink, display font hint, envelope artwork key, decorative motif key, opening animation key (`unfold`, `petal`, `wave`, `glow`, `stars`, `arch`, `fade`, `ribbon`, `crescent`, `lantern`), premium flag, position and status. The mobile `StationeryArt` component renders paper and envelope art from these definitions; decorative artwork stays behind/beside text and does not reduce readability. Palettes are fixed editorial colors for stationery identity; all surrounding UI uses personal theme tokens (ocean/rose, light/dark).

## Love letters

- **Compose:** title (optional), body ≤6,000 chars, stationery, optional photo (`media_assets` scoped to the active couple), optional `replyToId` for replies.
- **Drafts:** `draft: true` stores `status='draft'`; visible only to the author. `PATCH /love-notes/:id` edits drafts; `POST /love-notes/:id/send` sends.
- **Send:** server sets `status='sent'`, `delivered_at`, records a timeline event ("A letter was sent" — no body), tracks `love_note_sent`, sends a neutral notification (`love_note` category, route `/connect/received-letter?note=…`) and publishes `note.created`.
- **Receive:** inbox list shows unopened status. Opening calls `POST /love-notes/:id/open`; only the recipient triggers `opened_at`, `read_at`, `status='delivered'`; author opening is a no-op. UI animates an envelope opening with haptics and reduced-motion support.
- **Reactions & replies:** `POST /love-notes/:id/reaction` supports heart/smile/touched/hug/thanks/wow/saved. `saved` places the letter in the Saved collection; saving as a shared memory uses `POST /connection/memories` (`sourceType: love_note`). Reply starts a new letter with `replyToId`.
- **Delete:** author-only soft delete (`status='deleted'`, `deleted_at`); removes related saved memories.
- **Collection:** tabs Received / Sent / Drafts / Saved; links to Time Capsules.

## Future letters / time capsules

See `FUTURE_LETTER_ARCHITECTURE.md`. Summary: compose with stationery/photo/schedule date + timezone, save drafts, edit before delivery, cancel, idempotent cron delivery, content hidden from recipient until delivered, cancelled on unlink.

## Instant interactions and hugs

17 definitions: 5 original hug variations (comforting, missing-you, good-morning, good-night, celebration) plus thinking-of-you, missing-you, sending a smile, good morning, good night, proud of you, thank you, you made my day, a little flower, a warm cup of tea, a heart for you, wishing you a peaceful day.

- Each has original artwork (`InteractionArt`/`HugArt`), palette, animation key, category and optional home object representation.
- `POST /interactions` requires a paired spouse, optional message ≤500, `homeVisible` default true. Creates notification (neutral `interaction` category), timeline event ("Sent: <name>"), `interaction.received` and `home.gift` realtime hints, updates Home `recentGifts`.
- `POST /interactions/:id/seen` and `/reaction` allowed only for the recipient; reaction may include an optional note that is delivered as an `interaction` message in the private conversation (so replies stay in one place).
- Returning a hug = sending the same/another hug key; no manipulative prompts or obligations.
- Basic emotional communication is free; no payment gate.

## Appreciation

- 18 original prompts across 6 categories (something you did today; a quality I admire; a memory I am grateful for; a little thing I noticed; something I want to thank you for; a way you supported me).
- `POST /appreciations` stores prompt, body ≤3,000, card key; records timeline event, neutral notification (`appreciation`), realtime hint, analytics event without content.
- `POST /appreciations/:id/save` sets `saved_by_recipient_at` and creates a shared memory. Timeline view shows sent and received appreciation with saved badge. No comparison counts between spouses.

## API summary

`GET /stationery`; `GET/POST /love-notes`, `GET/PATCH/DELETE /love-notes/:id`, `POST /love-notes/:id/send|open|reaction`; `GET /interactions/definitions`, `GET/POST /interactions`, `POST /interactions/:id/seen|reaction`; `GET /appreciation/prompts`, `GET/POST /appreciations`, `POST /appreciations/:id/save`; future-letter endpoints in `FUTURE_LETTER_ARCHITECTURE.md`.

## Tests

`services/api/test/connection.test.ts` verifies stationery count/keys, draft isolation, send notification neutrality, open/delivered state, saved collection, author-only delete, third-couple isolation, interaction definitions/counts, recipient-only seen/reaction, reaction note creating a chat message, home actions/gifts, appreciation send/save/memory, and timeline events.
