# Scene rendering

SalonView uses React Native Image crops, SVG overlays and Gesture Handler with native Animated transforms. This preserves the installed Expo native client. No Skia dependency or performance advantage is assumed. The shell, material tints, ordered sprites and contact shadows, lighting, grid and atmosphere are drawn in sequence. A screen-space Fit control remains outside the transformed group.

Camera zoom spans 1–3×. Translation is clamped to half the extra width on each axis. Input inverts the transform before testing bounds back to front. Pan begins a drag only while editing and over a sprite. Drag previews remain separate until gesture completion. The Objects strip makes occluded objects selectable. Rectangular hit boxes can capture transparent corners.

Add an Action in hearth.ts, assign it in the manifest, then register a destination or state transition in SharedHome. For a local animation, follow Atmosphere's focus, AppState, cleanup and reduced motion checks. For a shared environment, extend the weather or times tuple, update the overlay and test old snapshots. Keep per-frame values off the network. V1 animates overlays only.
