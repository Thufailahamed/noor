# Animation frames

Residents.Walker moves one grid edge with native Animated timing over 400–540 ms. Each step advances four poses. Positive screen Y uses frames 0–3 and negative Y uses 4–7. Negative screen X mirrors the sprite. Frames 8–11 show sitting, delight, sleep and feeding. Several care actions share delight.

Additional poses require a crop, direction and accessory offsets in Portrait, a trigger and exit condition in Walker and a preview in WorldBook. Check transitions under pause, route blur and a mid-step layout edit. Preserve the static pose for reduced motion. There are no separate running, grooming or stretching clips yet.

## Phase 3.1

Low quality samples two poses per step. Elapsed time drives selection. Requests during movement interrupt at the next edge. Hold opens care controls.

careClip defines timed Persian sequences for greeting (12–15), grooming (16–19), waking (20–23) and water (24–27). Seated frames and walking show the selected silk. Hidden neck poses omit it. Check /dev/book?screen=Clips.
