# Academy Usability Report (Phase 10.2)

**No human usability participants were recruited or fabricated.** This report separates automated
walkthroughs from human validation.

## Automated usability walkthrough (source/API + route tests)

| Task | Can a new user discover/complete it in code? | Steps / notes |
| --- | --- | --- |
| Find Academy | Yes | Journey tab entry `/learn/dashboard`; dashboard has Academy identity hero |
| Understand purpose | Yes | New-learner copy, labels, notices; no jargon |
| Personalise / skip onboarding | Yes | Optional 4-step `/learn/onboarding` from dashboard; “Skip for now”; preferences later |
| Select appropriate course | Yes | Catalog search/path/length filters; featured card; paths; recommendations with reason text |
| Start learning | Yes | Enroll + Start/Continue from course detail; lesson Next; explicit complete |
| Resume unfinished lesson/story | Yes | Server progress; dashboard Continue; story replay checkpoint; retry banner |
| Invite spouse to Learn Together | Yes (paired) | Lesson Learn Together action → shared screen; unpaired sees explanation |
| Complete shared workshop | Yes (API/code) | Workshops list → detail → Invite → guest accept → private prep/share → complete; device touch not tested |
| Find saved content | Yes | My learning saved section; journal/worksheet distinct |
| Download/offline | Partial | Register offline action + honest limitation notice; actual offline unavailable |
| Access educational sources | Yes | Source cards in lessons; library source registry; labels pending review |
| Control privacy | Partial | Journal per-entry sharing, worksheet toggle, safety untracked; no central Academy privacy dashboard |
| Export journal/certificate | Yes | Text export buttons; no file-download device test |
| Find support resources | Yes | Discreet Safety & support link; unpaired/unauthenticated? requires authenticated user, no course prerequisite |

## Friction / remaining concerns (not measured with humans)

- No live preview of Academy Studio JSON blocks on desktop; authors must know schema/JSON.
- Worksheet shared answers appear in a separate list on the Worksheets screen rather than inline
  next to own sheet, which may reduce discoverability.
- Workshop step navigation uses horizontal chips that may wrap heavily on small screens with 8
  steps; needs device visual QA.
- No time-to-first-meaningful-activity or satisfaction metric collected; no task-success study
  with real users. Recommend moderated 5-user study in next device/QA phase.
