# Voice Memories

Voice memories preserve personal messages, duas, reflections, anniversary notes, travel memories, wedding messages, family stories and conversations recorded with consent.

## Data model & storage

- Voice recordings are private audio `media_assets` (`kind='audio'`, MIME `audio/mp4` or supported audio types) uploaded through the secure upload-session pipeline with magic-byte validation (M4A brand check, MP3/WAV/Ogg/AAC).
- A voice memory is a normal `memories` row with attached audio media role `voice` (or multiple audio assets); no separate transcript or AI-generated text is created.
- Voice media can also be embedded in:
  - shared albums (item kind audio),
  - scrapbook page elements (`voiceMediaId` field rendered as a voice element and opened in a player sheet),
  - time capsules (sealed content hidden until opening; media unlocked on open),
  - anniversary presentations (selected explicitly),
  - memory films (voice item on timeline).

## Recording (mobile)

`useVoiceRecorder` in `apps/mobile/src/features/memories/shared.tsx`:

- Uses `expo-audio` `useAudioRecorder(RecordingPresets.HIGH_QUALITY)`.
- Requests microphone permission **only** when the user presses Record (`requestRecordingPermissionsAsync`); no background recording; stops when screen is left/unmounted timer cleanup.
- Pause/resume/stop, elapsed timer, up to 30 minutes schema guard; recording is uploaded only after explicit attach action (`uploadAudioUri` → `memories/media/upload`).
- Consent reminder: UI explains to record only own voice or people who have given consent.
- Waveform visualization: playback player renders a deterministic waveform bar graph based on duration (actual audio waveform analysis is not performed; honest limitation).
- Playback: `MemoryVoicePlayer` uses authenticated `AudioPlayer` source (`/api/v1/memories/media/:id` with bearer header), progress bar, play/pause, elapsed/total time. No downloads needed for streaming; download/share uses authorized download + expo-sharing.

## API

- `GET /memories/voice` — active memories with accessible audio media; includes notice about consent and no external AI transcription.
- `POST /memories/voice` — validates each attached media exists and `kind='audio'`, forces role `voice`, creates memory through normal creation pipeline (visibility defaults private; explicit share, tags, albums, etc.).
- Standard memory endpoints for edit/delete/favorite/sharing; media endpoints for favorite/info/down/restore/permanent delete/delete/recently deleted.

## Privacy & AI

- Voice recordings are never sent to external AI transcription, classification or analytics services.
- No automatic transcription, summaries or speaker identification.
- Private voice media stays private to uploader until explicitly shared (or capsule opened); legacy `/media/:id` visibility rules apply.
- Deleting/moving to Recently Deleted requires owner confirmation; originals kept 30 days for recovery.

## Limitations

- No native waveform peak extraction or playback scrubbing gestures; bars are deterministic visual only.
- No audio waveform/editing (trim, merge) or noise reduction; recordings stored as produced by the device preset.
- Device microphone/permission/playback behaviour not verified on physical devices in this environment.
- Audio MIME magic validation optimised for M4A/M4B containers; some AAC-in-MP4 variants with non-M4A brand may be rejected unless declared as supported container.
