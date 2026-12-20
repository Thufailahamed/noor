# Creative animation and motion guide

## Engine-level motion

The creative package defines declarative motion metadata without running a full native compositor:

- **Document layers**: `CreativeAnimation` type (`reveal`, `fade`, `slide`, `scale`, `handwriting`, `envelope_open`, `floral_sway`, `paper_float`, `particle_glow`, etc.) with duration, delay, easing, direction, repeat, trigger and preset key. Reduced-motion fallback is recorded per plan.
- **Page transitions**: six presets (paper page turn, soft fade, cinematic dissolve, paper unfold, soft slide, instant) with gentle easing and duration; reduced motion resolves to instant/crossfade in reading plans.
- **Film timelines**: 15 transitions, 11 camera movements (`cameraAt` deterministic across scene progress), 14 scene types, ambient “Living Memories” overlay effects with deterministic seeds (light overlays, particles, soft rain, petals, lanterns, film grain). Preview/scrub and planned export sample the same timeline milliseconds.
- **UI motion**: React Native Animated transitions in the book reader (fade + subtle slide); reduced-motion/system settings respected.

## What is rendered vs metadata

- Mobile book reader animates page transitions; film preview applies camera scale/translate from the scrub engine and shows overlay badges; card/editor elements render static layouts with motion metadata visible but do not play a full keyframe animation per element.
- Export plans for film include segments/transitions/overlays for a future native renderer; raster PDF/image captures are static by design.
- No automatic background music or motion under recitation; silent/static reading always valid.

## Accessibility and reduced motion

- Static/reduced-motion reading mode shows every element immediately with readable text; interactive objects have static labelled buttons.
- Motion is decorative, never the sole carrier of meaning.
- Actual frame pacing, battery and animation smoothness have not been measured on devices.
