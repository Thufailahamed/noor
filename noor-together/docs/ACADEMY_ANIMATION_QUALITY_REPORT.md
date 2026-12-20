# Academy Animation Quality Report (Phase 10.2)

## Implementation (`apps/mobile/src/features/academy/animated.tsx`)

- **Reduced motion:** `usePrefersReducedMotion()` reads system AccessibilityInfo and updates on
  change; story player combines it with app theme reduced-motion (`a.reduceMotion`). When on,
  breathing/tilt/camera animations are cancelled and reset, blinking/mouth loops do not start,
  and scenes render still immediately. Cleanup uses `cancelAnimation` and cleared timers.
- **Character behaviour:** listening head tilt (spring), speaking faster breathing + mouth
  opening flutter + speaking/listening accent arc, idle gentle breath (1.4s), deterministic
  blinking (3.8s loop with cleaned close timeout), pose variants sitting/standing/walking,
  dimmed non-speaker (0.68 opacity) while speaker is full. Expression changes drive brows/mouth
  eye/cheek variants; transitions use spring/timing rather than hard cuts.
- **Timers:** previous leaked blink `setTimeout` (no unmount cleanup on rapid prop changes) and
  interval lifecycle were replaced with a single effect that clears all timers on unmount and
  when speaking/reduced-motion changes. Removed dead arm shared value/gesture timer.
- **Camera & scenes:** camera transforms now support left/right shift with spring and wide/close
  scale (0.94/1.06) instead of only left/right; backgrounds composed per environment (see
  illustration report). Auto-play pauses at decisions/reflections/end and can be paused.
- **No server/network animation:** all motion is local React Native Reanimated + react-native-svg;
  no Skia/Rive/Lottie/native module added, no per-frame network writes, no server rendering.
- **Compatibility:** static SVG remains readable if Reanimated is disabled/reduced motion is on;
  text, choices and transcripts do not depend on animation.

## Measurements & limitations

- No actual FPS, dropped-frame, memory, texture or battery profiling was performed on hardware
  or emulator; earlier targets (60 FPS / 30 FPS fallback) are **engineering targets, not
  verified results**.
- No two-device/voice-over-screen-reader verification of the animation; camera framing is
  qualitative and awaits visual review. Character animation is procedural 2D SVG (not skeletal
  rigging or raster sprites).
