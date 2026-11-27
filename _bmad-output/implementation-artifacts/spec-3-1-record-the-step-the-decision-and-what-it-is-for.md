---
title: 'Record the step, the decision, and what it is for'
type: 'feature'
created: '2026-11-27'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-3-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A reader who opens `docs/engineering-record.md` still finds the 2026-11-18 entry saying the architecture spine is unwritten, and finds `addendum.md` listed with the PRD as a requirement source. The spine exists, and that entry is the one the reader is supposed to trust.

**Approach:** Correct only that entry's documents list so it names the PRD at `_bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md` and the spine at `_bmad-output/planning-artifacts/architecture/architecture-orchestrator-2026-11-18/ARCHITECTURE-SPINE.md`. Leave **Step.**, **Decision.**, and **What this is for.** as written, including the blueprint staying background. Do not name `addendum.md` as a requirement source. Keep the existing UX draft line. Keep the sentence that runtime, weights, and which of text, image, and vision run locally are not chosen and get an entry when they are. Do not append the path to the character run or a catalog of libraries. Do not add a route, a table, a screen, or any product code that reads or writes the file.

</frozen-after-approval>

## Implementation Notes

- Corrected the 2026-11-18 documents list in `docs/engineering-record.md`. The PRD path stays, the spine path replaces "not written yet", and `addendum.md` is no longer listed as a requirement. The UX draft line, **Step.**, **Decision.**, **What this is for.**, and the unchosen-runtime sentence stay as written.
- No product code. `apps/runner/src/graphs.test.ts` asserts that files under `apps/web/src`, `apps/runner/src`, and `packages` do not mention `engineering-record`. `apps/runner/src/geometry.test.ts` asserts the same for `apps/worker/src/worker/app.py`. There is no such assertion in `apps/worker` tests.
- Review: labeled the spine `(final)` and ended the requirements and spine bullets with periods. Epic context now says accepted character text and images, and the letter is judged by Tai.

## Review Triage Log

- UX still labeled draft and pointed at a folder — defer. `DESIGN.md` and `EXPERIENCE.md` are `status: final`. The line predates this change, and the frozen approach keeps it.
- Spine bullet omitted `(final)` — low, patched. The spine file is `status: final`, and the requirements bullet beside it already says final.
- Requirements and spine bullets had no closing period — low, patched. The UX bullet already ended with one.
- Open-choices sentence omits the local adapter wire format — defer. The spine defers that format to this file. This story's acceptance names runtime, weights, and which tier is local, and the frozen approach keeps that sentence.
- Dropping `addendum.md` leaves no disclaimer — false. The acceptance criterion is that it is not named as a requirement source. The documents list no longer names it, and the frozen approach forbids naming it that way.
- Implementation note overstated worker-test coverage — low, patched. The note now names `graphs.test.ts` and `geometry.test.ts` and says `apps/worker` tests do not assert this.
- Epic context said "character text bar" and dropped "judged by Tai" — medium, patched. Those names are not in the planning docs. The goal now says accepted character text and images, and the letter clause says judged by Tai.
- Epic context omits the in-place documents-list exception — false. Epic context is not the place for story-level exceptions. The spec's frozen approach states the in-place correction.
- Epic context does not assign the existing stack to a story — false. This story's frozen approach forbids a library catalog. Story 3.2 is the path that names a technology the running pipeline uses.
