# Private Messaging Architecture

## Scope

A lightweight private conversation for linked spouses only. No group chats, stranger messaging, public profiles or social graph. No claim of end-to-end encryption: TLS/WSS protects transport, the server enforces couple authorization and stores data in D1; the privacy screen states this explicitly. If a genuine E2EE architecture is added later it must be independently reviewed before changing that copy.

## Data model

- `couple_conversations` — one per couple (`couple_id UNIQUE`), created lazily.
- `messages` — conversation_id, couple_id, sender_id (from session only), client_id, kind (`text | photo | voice | love_note | interaction | gift`), body, reply_to_id, timestamps (created/edited/delivered/read/deleted).
- Unique partial index `(sender_id, client_id)` guarantees idempotent client retries.
- `message_attachments` — link to `media_assets` (private couple-scoped R2 objects), kind photo/voice, mime, bytes, duration.
- `message_reactions` — one reaction per user per message.
- `message_delivery_records` — per-user delivered/read evidence.
- `message_deletions` — `everyone` (tombstone) or `me` (hidden only from that user).

## Server-authoritative rules

- Couple id and sender id come only from the authenticated session/membership; request bodies cannot choose sender or conversation.
- Sending requires a paired spouse (`requireCouple(true)`), returning `403 not_paired` for solo spaces.
- Attachment validation: every `mediaId` must belong to the active couple's `media_assets`; only image/* or audio/* mime types are accepted (otherwise 415/400). Media download uses `GET /media/:id` which checks active couple membership/ownership and sets `private, no-store`; no public URLs.
- Replies must reference a non-deleted message in the same conversation.
- Idempotency: if `clientId` already exists for that sender, the server returns the stored message with `200` (including under concurrent retry race). New messages return `201`.
- Pagination: `GET /messages?cursor=<rowid>&limit=30` returns the latest page ascending with `nextCursor`; older pages are prepended on scroll.
- Search: `GET /messages/search?q=` within the couple conversation, excluding deleted and hidden-for-me rows.
- Media gallery: `GET /messages/media?kind=photo|voice` returns authorized attachments only.
- Delivery: `POST /messages/delivered` marks received messages delivered.
- Read receipts: `POST /messages/:id/read` by recipient records per-user delivery; message-wide `read_at` is updated only if the recipient's `read_receipts` preference is on. Recipient can disable receipts in Privacy/Notification settings; sender UI shows Sent/Delivered/Read using only shared evidence.
- Reactions: `POST/DELETE /messages/:id/reactions`; allowed for either spouse in the couple on non-deleted messages.
- Edit: `PATCH /messages/:id` only by sender on non-deleted messages; sets edited_at.
- Delete: `scope=everyone` only by the original sender (tombstone clears body and hides attachments/reactions, emits `message.deleted`); `scope=me` hides the message only for the caller. Third parties get 404.
- Notifications: category `message`, neutral lock-screen text "You have a new message"; no content on lock screen by default.
- Analytics: `message_sent` carries ids only, never text.

## Mobile experience and offline queue

- `ChatScreen` is an immersive screen with sticky composer, reply banner, photo picker (uploads to private media), voice recording via `expo-audio` (uploads as `audio/mp4`), search sheet, message action sheet (react, reply, delete for me/everyone).
- Optimistic send: the message is added immediately and persisted to a per-user/per-couple SecureStore outbox (`noor-together.outbox.<userId>.<coupleId>`) with a UUID `clientId`.
- If the request fails offline, the queued message shows "Waiting for connection" with Retry; the queue auto-retries when connectivity returns. Server-side `clientId` idempotency prevents duplicates after retries/reconnects.
- Realtime events (`message.received`, `message.updated`, `message.reaction`, `message.deleted`) are content-free invalidation hints; clients refetch authorized pages. The outbox clears on sign-out/couple loss.
- Shared media gallery displays authenticated private images and voice-note metadata.

## Known limitations

- Voice notes are recorded and delivered but in-chat playback controls are not yet wired (metadata and gallery entries are shown); add `expo-audio` playback with authorized media streaming before marketing voice playback.
- Search is simple `LIKE` over the couple's own conversation; acceptable at this scale.
- No message editing UI beyond API support yet; deletion/reactions/replies are wired in the UI.

## Tests

`services/api/test/messaging.test.ts` covers idempotent send (201 then 200, one row), solo/third-user rejection, reply validation, empty message rejection, reactions, cursor pagination, search, author-only delete-for-everyone, tombstone null body, delete-for-me per-user visibility, read-receipt disabled/enabled behaviour, photo attachment + gallery + authorization, cross-couple isolation and attachment authorization.
