# Animated digital cards

Engine helpers: `packages/creative/src/experiences.ts`; template families in `templates.ts`; screen: `features/creative/cards.tsx` (`LoveCardsScreen`).

## Product rules

- 13 categories: I love you, thinking of you, thank you, good morning, good night, anniversary, wedding, encouragement, apology, appreciation, Ramadan, Eid, dua for my spouse.
- **Pressure-free by design**: cards never request a response, never track opens, never ask for a reply, and never create streaks. `validateCardDraft` returns `pressureFree: true` with a notice explaining this.
- 50 original `love_card` templates with procedural previews, palettes, motions and optional photo/voice support. The 30 Ramadan and 30 Eid design templates are also available as seasonal card designs.
- Religious wording is always user-authored. Templates add no Quranic verses, duas, calligraphy or merit claims; `dua_for_spouse` explicitly instructs writing in one's own words.

## Mobile flow

Select category and design, write heading/message, optional recipient/signature, optional photo upload; validation notices display in-place; create a Creative Studio card project (`kind: card`, shared with spouse). The created card renders through the same shared renderer, can export JPEG on-device via the private upload pipeline and the `/creative/exports` finalize flow, can open in the full editor, or move to Print Studio. Past cards are listed.

## Limitations

- Animated motion presets exist in document metadata; the Expo renderer displays static layers with motion hints and the book/film viewers animate page transitions. Native animated sticker rendering is not a full keyframe engine.
- No real-device verification of export sizes or picker/upload flow.
