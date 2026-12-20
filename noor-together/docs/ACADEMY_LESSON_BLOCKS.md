# Lesson Blocks (typed schema)

Defined in `packages/academy/src/blocks.ts`. All 20 brief formats are typed kinds:

`illustrated_reading`, `educational_cards`, `audio`, `video`, `interactive_diagram`,
`multiple_choice`, `true_false`, `scenario_question`, `categorize`, `ordering`, `matching`,
`reflection_private`, `reflection_shared`, `guided_conversation`, `practical_activity`,
`timeline`, `flashcards`, `source_card`, `summary`, `knowledge_check_intro`.

## Validation rules (`validateLessonBlocks`)

- Every lesson needs reading or cards content, plus a summary block.
- Block ids are required and unique within a lesson.
- Multiple-choice needs ≥2 options, in-range `answerIndex`, and an explanation.
- Categorize items must use declared categories; matching/ordering need their items/steps.
- Audio/video require transcripts; audio with a duration requires a source.
- Illustrations require alt text. Source cards require a registered `sourceId`.

## Evaluation

Gradable: `multiple_choice`, `true_false`, `ordering`, `matching`, `categorize`
(`evaluateExercise`, explanations after every answer, free retries).
Never graded: reflections, reading, media, activities (`correct: null`).

## Player behaviour

The mobile player shows one block at a time (progress bar, back/next, resume index persisted via
lesson progress `position`), large-text toggle, save/bookmark, private reflection field, optional
"related tool" action that only *offers* to navigate (explicit confirmation, §22), and a Learn
Together invite on shareable lessons. Drag-and-drop formats also work by tapping (accessible
alternative, §50); nothing essential requires audio, video or gestures.
