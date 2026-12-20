# Academy Audio Learning

## What exists

- Typed `audio` lesson blocks with `src`, `durationSeconds`, **required transcript** and
  `syntheticNarration` disclosure flag; validation rejects duration-without-source.
- Learner state: `audio_position_seconds` on lesson progress (resume position), saved through the
  same owner-scoped progress endpoint.
- Mobile player renders the transcript honestly when no licensed source is attached:
  "Transcript (audio is added only when licensed recordings are supplied)."

## What does not exist yet (blockers, stated plainly)

- No licensed Academy audio recordings exist in the repository, and the pre-existing Quran-audio
  credentials (Phase 8.2 P1-07) remain unconfigured. Therefore **no lesson ships audible audio**
  in Phase 10, and none is simulated with fake players, imitated voices or undisclosed synthesis.
- Background/lock-screen/Bluetooth playback, sleep timer and offline audio files reuse the
  existing Deen audio infrastructure (player + download manifest patterns) once recordings exist;
  they are not rebuilt here.

## Path to shipping audio

1. Record/license original narration (voice talent agreements recorded in `academy_artwork_assets`
   provenance or a media-rights table), or disclose synthetic narration per block.
2. Upload to R2 via the existing media pipeline, attach `src` in Academy Studio, complete review.
3. Transcripts are already required, so captions/transcript UX is ready day one.

## Verification

Domain validation tests cover the transcript/source rules; API progress tests cover position
persistence fields.
