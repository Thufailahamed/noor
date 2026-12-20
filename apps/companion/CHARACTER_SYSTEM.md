> The [Lulu implementation notes](LULU.md) supersede the companion status below. The following snapshot records the original baseline.

# Character

Two characters: a lamb and a non-figurative light. `src/companion/character.tsx` draws them with views and
animates them with reanimated. This is temporary art, not production animation.

Moods: idle (breathing, blinking), greeting, talking, celebrating, sleeping, curious, thinking. Reduced
motion stops the animation. Tap celebrates, long press looks curious.

Words come from `dialogue.ts` by situation and personality, English and Arabic. No network.

Unlocks (`model.ts`) count days on which anything was logged. They are app engagement only.

Missing: walking, sitting, reading, exploring and other states; camel, turtle, dove, star, crescent; Rive
rig; voice and lip sync; swipe and double tap; haptics; sounds; interactive furniture.
