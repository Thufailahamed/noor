# Love Letter Studio

## Templates and customization

`stationery_definitions` now has 25 published templates across 12 collections. Added columns: `texture_key`, `border_key`, `floral_key`, `sticker_key`, `paper_color`, `envelope_style` (plus existing background, accent, ink, font hint, envelope key, illustration key, animation, premium, position).

Users can customize per letter (stored in `love_notes.customizations` JSON and `signature`):
- stationery template (background, motif, animation)
- paper color swatch
- typeface preference (`display`, `body`, `serif`, `hand` — rendered using available display/body families; hand uses display serif italic treatment)
- border style (`double-rule`, `gold-frame`, `star-border`, `vine-edge`, `wave-line`, etc.)
- floral accent (`rose-sprig`, `blossom-branch`, `laurel`, `crescent-moon`)
- sticker (`wax-seal`, `small-heart`, `gold-star`)
- optional photograph (private couple media)
- personal signature
- live preview in the composer, plus saved design favorites per user (`stationery_favorites`, `POST/DELETE /stationery/:key/favorite`).

`StationeryArt` in `packages/ui/src/connection-art.tsx` draws paper and envelope art from the template definition + customization, keeping decorative elements behind/around text so readability is never compromised. Palettes are fixed editorial colors for stationery identity; the surrounding compositor uses personal Ocean/Rose tokens and dark-mode surface adjustments.

## Letter lifecycle

1. Composer: title, body ≤6,000 chars, stationery/customization, optional photo, signature, local SecureStore backup draft + server draft, favorite design, preview.
2. Draft: server `status='draft'`, visible only to author; `PATCH /love-notes/:id` edits; `POST /love-notes/:id/send` seals.
3. Send: `status='sent'`, timeline metadata event (“A letter was sent”), neutral notification (`love_note`), realtime `note.created`; notification never contains body.
4. Receive: unopened envelope screen with subtle pulsing animation; recipient taps open → server sets `opened_at`, `read_at`, `status='delivered'`; sheet unfolds with haptics and reduced-motion fallback. Author opening is a no-op.
5. Post-open: reactions (heart/smile/touched/hug/thanks/wow/saved), reply (new letter with `replyToId`), save as shared memory.
6. Collections: Received / Sent / Drafts / Saved tabs; author-only soft delete.

## Readability and accessibility

- Envelope/paper art is decorative unless supplied a label; text remains standard accessible text over readable surfaces (paper color swatches constrained to light tones).
- Reduced-motion disables animation; taps open content without waiting.
- Character counts, plain labels, large touch targets and screen-reader roles follow shared UI components.

## Privacy

No letter content leaves the device/server to any AI service. Media is private R2 through authorized `/media/:id`. Drafts remain author-only; timeline/notification/realtime carry metadata only.

## Tests

`phase41.test.ts` covers 20+ templates/new fields, user-scoped favorites, signature/customization persistence. `connection.test.ts` covers draft privacy, send notification neutrality, opening/delivered state, saved collection, author-only delete, third-couple isolation. Existing letters tests continue to pass.

## Future extension

Admin `PUT /admin/stationery-definitions/:key` accepts all new fields. For new artwork motifs, add a branch to `StationeryArt` (fallback: classic romance). The same definition powers composer preview, envelope, letter paper, received view and Open When letters.
