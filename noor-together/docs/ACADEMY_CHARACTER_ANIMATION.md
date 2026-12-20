# Character & Environment Animation (Phase 10.2)

See detailed report: `ACADEMY_ANIMATION_QUALITY_REPORT.md`.

- Local SVG + Reanimated 4 only (react-native-svg/Reanimated already in app; no Skia/Rive/Lottie
  or native module added). No server rendering, no network per frame.
- `AnimatedCharacter` (`apps/mobile/src/features/academy/animated.tsx`): idle breathing,
  listening tilt, speaking bob + mouth flutter + speech arc, deterministic blink with cleanup,
  expression brow/eye/mouth variants, standing/sitting/walking poses, dimmed listener, role img
  label. Timers clean up on unmount/prop change; reduced motion cancels/reset shared values.
- `StorySceneBackground`: environment-keyed composed scene (sky gradient day/night, sun/moon/stars,
  windows/arches, bookshelf, lamp, table and objects, plants/outdoor landscape, perspective
  floor/shadows) with camera shift left/right and scale wide/close; reduced motion freezes.
- Story player merges system reduced-motion preference and app theme reduceMotion; auto-play
  pauses, no recommendations/audio; user advances at their own pace.
- Regression tests assert narrative asset keys/expressions validate; no device FPS/memory/
  battery profiling or visual animation QA was possible (Blocked).
