# Widget Registry

Source of truth: `packages/widgets/src/registry.ts` (`WIDGET_DEFINITIONS`, validated by `validateRegistry`).

| Kind | Status | Category | Sizes iOS / Android | Actions | Privacy keys | Premium designs |
|---|---|---|---|---|---|---|
| our-pet | native | pets-home | S, M / 2x2, 4x2 | pet.care | – | widgets.premium |
| love-notes | native | love | S, M / 2x2, 4x2 | note.react | showLoveNotes | widgets.premium |
| love-canvas | native | love | S, M, L / 2x2, 4x2, 4x4 | – | showDrawings | widgets.premium |
| together-since | native | countdowns | S, M + lock screen / 2x2, 4x2 | – | – | widgets.premium |
| thinking-of-you | native | love | S, M / 2x2, 4x2 | affection.send | – | free |
| prayer-times | native | deen | S, M + lock screen / 2x2, 4x2 | – | – | free (never gated) |
| our-tasks | native | life | S, M, L / 2x2, 4x2, 4x4 | task.complete | showPersonalTasks | free |

17 further kinds are registered as `planned` (shown under "Coming later", never as working widgets).
Statuses: `native` = native code exists; `preview` = in-app sketch only; `planned` = design only.
Admins can turn a kind off or limit its platforms (`PUT /admin/widgets/flags/:kind`); disabled kinds render "Not available yet".
