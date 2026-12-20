# Academy Recommendation Engine

Deterministic scoring in `recommendCourses` (`packages/academy/src/engines.ts`), surfaced on the
dashboard as "Recommended for you" and a recommended path. No ML, no inference, no LLM.

## Inputs (complete list)

- Explicit interests (learning-path keys chosen in Preferences)
- Chosen life stage (preparing / newlywed / established / parents / expecting / long_distance)
- Enrolled courses (+score to continue), completed courses (excluded)
- Preferred lesson minutes (small bonus when course pace fits)

## Explicitly never inputs

Private journals, reflections, moods, worship records, messages, financial data, spouse activity,
intimacy or safety browsing. The engine **cannot** infer marital problems, mental-health
conditions, intimacy difficulties, religious commitment, financial distress, pregnancy or abuse —
there is no code path that reads those tables, and sensitive paths are hard-excluded.

## Controls

Preferences screen: toggle personalization off (dashboard recommendations become empty),
change interests/life stage/daily categories any time, or **Reset personalization** which clears
interests, life stage and categories server-side (`PUT /academy/preferences`
`{resetPersonalization:true}`). Life-stage mapping is coarse and user-declared only.

## Verification

Domain tests: interest match surfaces the financial course, completed courses excluded, sensitive
paths excluded, disabled personalization returns []. API test mirrors this end-to-end including
reset.
