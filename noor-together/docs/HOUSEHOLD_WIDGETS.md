# Household (Our Tasks) Widget

Today's shared tasks via `/life/tasks?view=today&limit=8&scope=shared`; personal tasks only when the design includes them
**and** `showPersonalTasks` is on. Tap a row to complete it (`task.complete` with `baseVersion`). If the spouse changed the
task first, the result is `conflict` and the next snapshot shows the current state. Fixed in passing: `PATCH /life/tasks/:id`
crashed on title-only edits because `status` was bound as `undefined`.
