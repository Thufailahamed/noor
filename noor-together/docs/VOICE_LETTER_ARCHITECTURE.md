# Voice Letter Architecture

## Purpose

Private recorded voice notes ("voice letters") with cover art, drafts, duration/waveform metadata, delivery and saved collection — usable standalone or as an attachment inside an Open When letter.

## Storage and privacy

- Audio is uploaded through the existing private media endpoint (`POST /media`, `audio/mp4`/audio MIME, ≤10 MB, couple storage quota). Files live in R2 under `coupleId/userId/mediaId` and are **never public URLs**.
- Download requires an authenticated couple member (`GET /media/:id`, membership checked, `cache-control: private, no-store`).
- `voice_letters.media_id` references a `media_assets` row; create/edit validates that the media belongs to the same couple and starts with `audio/`, and that the size is ≤10 MB (`assertAudioMedia`).
- The server stores only metadata: `title`, `cover_key`, `duration_ms`, `waveform` JSON (array of 0–100 amplitude values), `status` (`draft | sent | opened | deleted`), timestamps (`sent_at`, `opened_at`, `saved_at`, `created_at`, `updated_at`).
- Notifications (`voice_letter` category) are neutral and carry only the route `/connect/voice-letter?id=…`; realtime emits `voice_letter.created` with the id; timeline stores a metadata event ("Sent a voice letter"); analytics records only `voice_letter_sent`.

## Data model

`voice_letters`: `id`, `couple_id`, `author_id`, `title`, `media_id`, `cover_key`, `duration_ms`, `waveform`, `status`, `created_at`, `sent_at`, `opened_at`, `saved_at`, `updated_at`, `deleted_at`. Migration `0011_phase4_1.sql`.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/voice-letters?box=all|received|sent|drafts` | Drafts only for author; received/sent exclude drafts |
| GET | `/voice-letters/:id` | Drafts 404 to partner |
| POST | `/voice-letters` | Create draft (`draft: true` or no media) or send immediately; validates audio |
| PATCH | `/voice-letters/:id` | Author-only edit of drafts (title, cover, media, duration, waveform) |
| POST | `/voice-letters/:id/send` | Requires `media_id`; draft → sent; notifies partner and publishes realtime |
| POST | `/voice-letters/:id/open` | Recipient records first open |
| POST | `/voice-letters/:id/save` | Recipient keeps in saved collection |
| DELETE | `/voice-letters/:id` | Author-only soft delete |

## Recording and playback

### Recording (mobile studio)

`VoiceLetterStudioScreen` uses `expo-audio` (`useAudioRecorder`, `RecordingPresets.HIGH_QUALITY`):

- requests microphone permission; on denial shows a friendly error and does not record
- record / pause / resume / stop, timer up to 5 minutes (299s auto-stop)
- after stopping: preview the local file with an inline `useAudioPlayer`, delete or re-record
- deterministic gentle waveform generated from duration for visual playback bars (the server does not analyze audio)
- title, 6 original cover illustrations (`VoiceCoverArt`)
- save draft or send; uploading uses `fetch(uri).arrayBuffer()` → `api.uploadMedia(data, 'audio/mp4')` → create/update voice letter → send
- sending also posts a lightweight chat message (`subtype: 'voice_letter', referenceId`) so the partner sees a special card in chat linking to the player screen; the message body is only a preview label.

### Playback (mobile)

`VoicePlayer` (`apps/mobile/src/features/connect/voice-player.tsx`) uses `expo-audio` `useAudioPlayer` with:

- authorized URI `/api/v1/media/:id` plus auth headers via `usePrivateAudioSource` (Authorization bearer token, not query tokens)
- waveform bars (`waveform` prop if available; otherwise a gentle placeholder pattern), progress bar, elapsed/total time
- play/pause, seek by tapping the waveform, 1×/1.5×/2× speed toggle
- loading/error states and accessible labels; compact mode for chat/Open When embedding

**Verification note:** playback/recording code compiles and is wired through `expo-audio`, but real-device microphone/R2 playback has not been manually verified in a simulator or device in this phase. No native voice-note playback claim is made for earlier phases; Phase 4.1 supplies the player implementation pending device QA.

## Screens

- `voice-letter-studio` (`/connect/voice-letter-studio`): record/edit/send
- `voice-letter` (`/connect/voice-letter?id=…`): sealed cover view → open button → cover, title, sender, waveform player, save; empty state when opened without id
- Inbox includes `voice_letter` items with `VoiceCoverArt` metadata; message chat includes a subtype card.

## Open When integration

An Open When letter may reference an author-owned voice letter (`voiceLetterId`) via `assertVoiceLetter`. The id is only returned after the Open When recipient opens the letter.

## Tests

`phase41.test.ts` covers private audio validation (text media rejected, cross-couple rejected), draft privacy, send/open/save, Open When voice attachment authorization, and third-couple isolation. Playback/recording UI is typechecked but not device-tested.
