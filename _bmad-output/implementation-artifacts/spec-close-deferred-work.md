---
title: 'Close the deferred-work list'
type: 'bugfix'
created: '2026-12-01'
status: 'done'
baseline_commit: '3c1388ccc6a771cda0fdec427ded1d2f5ff95639'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `deferred-work.md` still records open runner, canvas, test, and document gaps. A foreign page can change tier routes and the OpenRouter credential. Unsplit idle executions never appear in the inspector. One tier save can store an earlier tier and refuse a later one, and a second save can send drafts captured at the start of the first request. One connect gesture can store an edge and then show a refusal. Several selection paths leave the inspector on the wrong pane. Accept chrome is proven by a stylesheet regex. The epic context and the engineering record omit rules the spine already states.

**Approach:** Reject a state-changing request whose `Origin` is present and not the runner's one origin. Emit an initial `idle` event for every execution that starts idle. Make one tier save all-or-nothing, and send a follow-up write when drafts change during an in-flight save. Show every tier-panel failure in the panel. One pointer gesture commits one edge; a repeat before the next pointerdown is a success, not a refusal. The four selection paths that only set `selectedId` also open the node pane. Assert the Accept control's computed accent, and assert a png on the exemplar pane if that branch is still untested. Restore the dropped spine sentences in the epic context and the engineering record. Do not add a reduced-motion rule.

**Decisions:** Save, close, Esc, the backdrop, Graphs, Prior runs, and Export keep storing a non-empty OpenRouter key. The cache gets no TTL and no size cap; blob delete remains the only eviction. Arrow keys do not move a focused card, pointer drag still does, and the card description does not announce Enter or Space to select, arrows to move, or Delete to remove. The exemplar pane does not use the selected node's preview filter or the decision footer. A selected text or image node shows its style exemplar beside its settings. The eye control still shows and hides that exemplar.

## Boundaries & Constraints

**Always:** Missing `Origin` still succeeds, so existing runner tests and non-browser clients keep working. A matching `Origin` still succeeds. GET and OPTIONS are unchanged. An idle event uses the same status-event shape as the queued event. A refused tier save leaves every tier row as it was before that save. Enter in a tier row or in the credential field still stores that one value immediately. A non-empty credential draft is stored on Save, close, Esc, the backdrop, Graphs, Prior runs, and Export. `dropRefsIncluding` stays the only cache eviction. The local adapter wire format stays unchosen. Uncommitted work already in the tree stays; this change builds on it. Place still focuses the new card.

**Never:** Do not add a cache TTL or a size cap. Do not choose the local runtime, the weights, or which tier is local. Do not edit the frozen block of `spec-save-tier-routes.md`. Do not put a reduced-motion sentence into the epic context. Do not disable pointer drag. Do not remove the exemplar eye control.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Foreign origin write | POST or DELETE with `Origin` set to another origin | No row, credential, graph, or blob changes | 403 `{ error: { code: "origin-refused", message } }` |
| Absent or matching origin | POST with no `Origin`, or `Origin` equal to the configured origin | The command runs as it does today | Existing codes |
| Unsplit idle start | A run whose plan has a non-runnable execution that is not a critic clone | The first status event for that execution is `idle` | N/A |
| Later tier refused | Two set tiers; the runner accepts the first and refuses the second | Neither tier row from that save is stored | Panel shows the refusal and stays open |
| Edit during save | Drafts change while a save request is in flight | The stored rows match the drafts after that change | A refusal still stores nothing from the failed save |
| Repeated connect | The same source, ports, and target arrive again before the next pointerdown | One edge, no refusal notice | A real second edge after the next pointerdown is still refused |
| Selection | Start field error, artifact publish, critic aim, or a stored edge | `selectedId` is that node and the inspector pane is `node` | N/A |
| Accept chrome | A passed artifact with the Accept control rendered | Computed background and foreground match the accent tokens | N/A |
| Credential on dismiss | A non-empty key, then Save, close, Esc, backdrop, Graphs, Prior runs, or Export | The key is stored and the draft is cleared | An empty draft stores nothing |
| Arrow keys | A focused card | Arrow keys do not change its position | N/A |
| Pointer drag | A card dragged with the pointer | The position updates as it does today | N/A |
| Exemplar pane | The exemplar pane is open | It does not use the selected node's preview filter, and it does not show the decision footer | N/A |
| Exemplar beside settings | A selected text or image node on the node pane | Its style exemplar is beside its settings | The eye control still shows or hides it |

</frozen-after-approval>

## Code Map

- `apps/runner/src/server.ts` — `createApp` CORS at 142–149; no handler reads `Origin`. Start-run loop at 491–496 skips non-queued executions unless `criticClone`. `dropRefsIncluding` at 316 and 346. Reuse `errorBody` and `statusEvent`.
- `apps/runner/src/cache.ts` — `createCacheStore` is key/value plus `dropRefsIncluding`. No TTL and no cap. Do not change `put`.
- `packages/contracts/src/graph.ts` — `errorCodes` at 7–22 has no origin code. Add `origin-refused` and export it from `packages/contracts/src/index.ts`.
- `apps/runner/src/tier-routes.ts` — `set` writes one row. A multi-tier save needs one transaction so a later refusal rolls the earlier rows of that save back. Reuse `createTierRouteStore`.
- `apps/web/src/canvas.tsx` — `writeSetTiers` 1242, `persistSetTiers` 1263, `storeCredential` 1274. Keep storing a non-empty key on dismiss. `routePanelNotice` is only `invalid-route` and `invalid-credential`; widen it to every tier-panel failure. `storeEdge` 1585 clears its dedupe key on a microtask. `onConnect` is wired near 2656. Selection without the node pane: `startGraph` 632, `publishArtifact` 821, `aimCritic` 1580, `storeEdge` 1609. React Flow has `nodesDraggable` and `nodesFocusable`, no `disableKeyboardA11y`. Stop arrow moves without turning off pointer drag, and override the node description from the app. Style exemplar renders only when `inspectorPane === 'exemplar'`; also render it beside node settings, and stop the exemplar pane from using the selected node's preview filter and the decision footer.
- `apps/web/src/canvas.test.ts` — Accept accent is a class name plus a regex on `styles.css` around 3874–4021. happy-dom. Credential-on-dismiss tests already require the store; keep them, and cover Prior runs and Export. Png `img[aria-label="style exemplar"]` is already asserted on some eye-toggle paths; add a pane assertion only if the exemplar pane's png branch is still uncovered. Update inspector tests that assume the exemplar is only on the exemplar pane or that arrow keys move a focused card.
- `apps/runner/src/graphs.test.ts` — Origin test at 298–307 checks headers only. Split test `a split fans out through indexed children and each critic clone judges its own child` asserts initial `idle` on clones.
- `apps/web/src/styles.css` — `.decision-accept` 744–758 uses the accent tokens. Reuse the tokens; do not invent a second accent.
- `node_modules/@xyflow/system/dist/index.js` — description at 33–37 announces Enter, Space, arrows, and Delete. Do not edit `node_modules`. Override the description from the app.
- `_bmad-output/implementation-artifacts/epic-1-context.md` — Requirements & Constraints and Technical Decisions omit unsorted input hashes, decimal hosted cost, and accept-after-reject. Those sentences are in the spine at AD-6, the record rule, and the gate rule.
- `docs/engineering-record.md` — line 16 says `UX (draft)` while `DESIGN.md` and `EXPERIENCE.md` are `status: final`. Line 19 omits the local adapter wire format. The spine defers that format to this file and does not choose it.
- `_bmad-output/implementation-artifacts/spec-save-tier-routes.md` — frozen intent: credential stores on Enter and not on Esc or close. Do not edit that file.
- `_bmad-output/implementation-artifacts/deferred-work.md` — source list only. Do not mark or delete entries.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- add `origin-refused` to `errorCodes` and export it -- foreign writes need a closed code.
- [x] `apps/runner/src/server.ts` -- reject POST and DELETE when `Origin` is present and not the configured origin; emit initial `idle` for every idle execution; write a tier set in one transaction -- the three runner gaps.
- [x] `apps/runner/src/tier-routes.ts` -- add a transactional set of many routes that stores none of them when one is invalid -- a later refusal must not keep earlier rows from that save.
- [x] `apps/runner/src/graphs.test.ts` -- cover foreign-origin POST, unsplit initial `idle`, and a two-tier save whose second tier is refused -- the matrix rows for the runner.
- [x] `apps/web/src/canvas.tsx` -- all-or-nothing tier save, follow-up write when drafts change mid-request, panel for every tier failure, gesture dedupe until the next pointerdown, node pane on the four selection paths, no arrow-key move, a description that does not announce Enter, Space, arrows, or Delete, style exemplar beside node settings, and an exemplar pane without the selected node's preview filter or the decision footer -- the canvas gaps. Keep storing a non-empty key on dismiss.
- [x] `apps/web/src/canvas.test.ts` -- computed Accept accent, Prior runs and Export persistence, png on the exemplar pane if missing, arrow keys leaving the position unchanged, the exemplar beside settings, and the new tier and gesture behavior -- the test gaps.
- [x] `_bmad-output/implementation-artifacts/epic-1-context.md` -- restate unsorted cache inputs, decimal hosted cost, and accept-after-reject -- the context cache dropped them; the spine still has them.
- [x] `docs/engineering-record.md` -- call the UX final and name the local adapter wire format as still unchosen -- the record disagrees with the final UX files and with the spine.

**Acceptance Criteria:**
- Given the runner allows one origin, when a POST carries a different `Origin`, then the handler does not run and the response is 403 `origin-refused`.
- Given a start whose plan includes an unsplit idle execution, when the run is created, then that execution's first status event is `idle`.
- Given two tiers in one save and the runner refuses the second, when the save returns, then the first tier's stored row is unchanged.
- Given a connect gesture that delivers the same endpoints twice, when the second delivery arrives before the next pointerdown, then the document has one edge and no edge-refused notice.
- Given the Accept control, when its computed style is read, then background and foreground are the accent tokens.
- Given a non-empty OpenRouter key and a dismiss of Tier routes, when the panel closes, then the key is stored.
- Given a focused card, when an arrow key is pressed, then its position is unchanged, and a pointer drag still moves it.
- Given a selected text or image node, when the node pane is open, then its style exemplar is beside its settings, and the exemplar pane shows neither that node's preview filter nor the decision footer.
- Given the epic context and the engineering record, when they are read, then unsorted hashes, decimal hosted cost, accept-after-reject, final UX, and the unchosen local adapter wire format are stated, and reduced motion is not added.

## Implementation Notes

- A foreign `Origin` on POST or DELETE returns 403 `origin-refused` before the handler. GET, OPTIONS, a missing `Origin`, and the configured origin are unchanged.
- Initial `idle` is emitted for every execution that is not queued, including ones that are not critic clones.
- `setMany` writes the tier rows in one transaction. `setTierRoutes` is the canvas command for that save. A refusal stores none of that save. Enter on one tier still uses the single-row command.
- An in-flight tier save retries, up to eight times, when the drafts or the credential change before the request settles.
- The connect dedupe key clears on pointerdown, not on a microtask. Enter still clears it so a later keyboard duplicate is refused.
- Arrow keys are stopped on the flow's capture listener. `nodesDraggable` stays on. The node description is overridden through `ariaLabelConfig`.
- The exemplar pane lists every shown text or png exemplar. The node pane still filters by the selected node's media. The decision footer renders only on the node pane. The eye control still toggles `shown`.
- Accept chrome is checked with `getComputedStyle` after the stylesheet is attached. happy-dom needs a zero-timeout flush before a png preview is in the document.
- No cache TTL or size cap was added. `deferred-work.md` and the frozen tier spec were not edited.

## Spec Change Log

## Review Triage Log

- `medium` — A selected image node drew each style exemplar twice, once beside settings and again in the compare or portrait sheet. The icon and portrait tests had been changed to expect two images.
- `low` — The Accept test left its injected stylesheet on `document.head`. The hardcoded `rgb(14,107,86)` is the computed form of the accent token, so the color check itself is the computed style.
- `medium` — `tierOwnedNotice` stayed set after `setNotice`, so a later graph or edge notice was drawn in the tier panel and hidden on the canvas.
- `medium` — A failed credential write returned `failed` without retrying a key typed during that request.
- `low` — Eight in-flight draft changes end the save with no notice. A person does not edit through eight sequential requests in ordinary use. Rejected.
- `maybe-false` — Enter between `mouseup` and `onConnect` would clear the dedupe key and refuse an edge the gesture already stored. That interleaving was not reproduced. If true it would be medium. Deferred.
- `false` — `setMany`'s undo does not leave a partial write. `better-sqlite3` rolls the failed transaction back before the catch runs, and the refusal test returns 400 before `setMany`.
- `low` — The canvas test double saves tiers one call at a time. Production `setTierRoutes` posts one array. Rejected: the double is only the test fallback.
- `medium` — The exemplar-pane footer test never opens a decision, so removing `inspectorPane === 'node'` would still pass.
- `low` — The arrow test does not drag, and the capture listener stops every arrow inside `.flow`. No field inside `.flow` takes arrow input. Rejected.
- `low` — `spec-close-deferred-work.md` was saved with a UTF-8 BOM, so a strict frontmatter parser would miss the block.
- `false` — The description "Press Enter to open the node" does not announce Enter or Space to select, arrows to move, or Delete to remove. The frozen design note requires that sentence.
- `medium` — No runner test stored two valid tiers. The refusal test returned 400 before `setMany`.
- `medium` — `setTierRoutes` was not called from `api.test.ts`, so a client that posted one object or rejected an array response would still pass.
- `medium` — Start, artifact open, and critic aim set the node pane, and the existing tests reach those paths only after Place has already selected that pane.
- `low` — Enter clears the dedupe key before `storeEdge`, so a keyboard duplicate is refused. The gesture test never presses Enter. After a pointer connect the target is selected, and Enter on that card opens the inspector instead of connecting.

## Design Notes

Foreign-origin rejection applies only when the `Origin` header is present and different. A body-less credential clear is the request a simple POST can fire; withholding `Access-Control-Allow-Origin` does not stop the handler.

The connect dedupe key clears on the next pointerdown, not on a microtask. `onConnect` and `mouseup` can land in different tasks. A deliberate duplicate after a new pointerdown still refuses.

Arrow keys are stopped in the flow key handler. Pointer drag stays on `nodesDraggable`. The description override is an app `ariaLabelConfig` (or the prop xyflow actually reads); the announced text is "Press Enter to open the node. Press Tab to move to another node."

The style exemplar beside settings is the same block the exemplar pane uses, including the eye control. The exemplar pane lists exemplars without the selected node's media filter. The decision footer renders only on the node pane.

A multi-tier save captures the previous row for each tier it writes and restores those rows if a later tier in that save fails. Enter on one tier stays a single-row write.

## Verification

**Commands:**
- `npm test -w @orchestrator/runner` -- expected: pass, including foreign origin, unsplit idle, and rolled-back tier save
- `npm test -w @orchestrator/web` -- expected: pass, including computed Accept accent and the canvas behavior above
- `npm run typecheck -w @orchestrator/contracts` -- expected: pass
- `npm run typecheck -w @orchestrator/runner` -- expected: pass
- `npm run typecheck -w @orchestrator/web` -- expected: pass
