# Academy End-to-End Test Report (Phase 10.2)

**Scope distinction:** journeys below are automated API/domain integration flows with real
independent accounts and SQLite/D1 test worker, not native-device UI E2E. Device journeys are
**Blocked**.

| Journey | Status | Evidence / notes |
| --- | --- | --- |
| Complete individual course + assessment + certificate | Pass (API) | Existing academy test completes all 10 lessons, 100% assessment, certificate idempotent + export; UI wiring typechecked/navigation tested |
| Complete interactive story + resume/forged rejection | Pass (API/domain) | Replay to end, chapter completion, spouse progress null; client story player uses checkpoint save/retry; no device run |
| Complete Conversation Simulator | Pass (API/domain) | 12 simulations detail/branch valid; player shares story runtime; no device run |
| Complete Skills Lab exercise | Pass (API/domain) | 15 skills; evaluations for reframe/multi/ordering/builder; client disabled-submit logic; no device run |
| Complete synchronized Learn Together session | Pass (API multi-account) | Create → host accept blocked → guest accept → advance with revision → stale 409 → complete shared takeaway; UI sending baseRevision; no device |
| Complete synchronized workshop (Our Shared Vision) | Pass (API multi-account) | Start/invite → host accept blocked → guest accept → private prep unpublishable → explicit share/unshare → advance/pause/resume → per-spouse completion → completed; third couple 404; unlink cancel; no device |
| Offline learning session | **Partial/Blocked** | Download ledger registration validated; no device cache/queue; cannot claim completion offline |
| Create/export workbook | **Blocked/Partial** | Worksheets API save/share/get/shared responses pass; full workbook page editor/Export Studio not implemented in Academy scope |
| Author content, review, publish approved version | Pass (API/Admin build) | Lesson draft create/review/publish/correct; story create/validate/coverage/review/publish; workshop validate; private journal text absent; admin UI compiles; no browser E2E |
| Resume interrupted educational session | Pass (API/store logic) | Lesson position, story replay checkpoint, service state; device kill/background resume Blocked |
| Journal/worksheet share → unlink → re-pair privacy | Pass (API) | Regression tests confirm no leakage; explicit re-share required |

## Phase 10.3 all-course verification

An API end-to-end test (`academy-mastery.test.ts`) now loads and verifies **all 15 published
courses, all 40 modules and all 130 published lessons**, plus enrollment and correct knowledge
check grading for every course; checks **26 scenarios, 23 worksheets, 18 programs (13 published),
130 library lessons and the daily lesson**; and verifies all 5 review-gated draft courses return
404 to learners. 40 draft lessons are authored/validated in D1 but withheld by status/gates.

## Flagship readiness (engineering vs content/production)

1. **Foundations of a Muslim Marriage** — code flow complete (10 lessons/assessment/certificate); content requires scholarly review.
2. **The Unspoken Expectation** — published branching story with validated graph/replay; procedural art/animation; device QA and narration absent.
3. **Communicate with Compassion (Skills Lab practice)** — lessons + Skills Lab exercises implemented; static; no scholarly/professional review, no device QA.
4. **Our Shared Vision Workshop** — new end-to-end API+mobile screens+tests; partial on-device/offline verification; no counselling claim.
5. **Academy Studio workflow** — create story/lesson, validate, review, publish exists via functional JSON structured UI + API; no drag-drop visual builder/live preview; admin sessionStorage risk inherited.
