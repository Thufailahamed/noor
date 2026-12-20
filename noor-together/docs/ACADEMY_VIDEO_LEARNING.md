# Academy Video Learning

## What exists

- Typed `video` lesson blocks (`src`, `durationSeconds`, `captionsSrc`, required `transcript`)
  validated by the block schema; mobile renders transcript/caption text honestly when no licensed
  source is attached ("video appears only for licensed educational recordings").
- `expo-video` is already a dependency of the app (used elsewhere); embedding requires only a
  licensed `src` per block.

## What does not exist yet

- **Zero published video lessons.** No original/licensed Academy videos exist in the repo, and
  scraping or redistributing third-party courses is prohibited by the brief and not done.
  Educators are never claimed to endorse NOOR Together without authorization.
- Adaptive streaming, offline video downloads and resume-position for video await licensed media
  plus the existing media pipeline; lesson progress already stores separate audio position and
  generic block position for reuse.

## Path to shipping video

Commission/license short original teaching videos, upload via the secure media pipeline, attach
captions + transcripts, pass editorial (and where applicable professional/religious) review,
then publish through Academy Studio. Keep video optional so the Academy stays usable on
low-bandwidth connections — every video block also has a full text equivalent.
