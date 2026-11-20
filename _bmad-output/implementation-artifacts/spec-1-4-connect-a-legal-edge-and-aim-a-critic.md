---
title: 'Connect a legal edge and aim a critic'
type: 'feature'
created: '2026-11-20'
status: 'done'
baseline_commit: '43f32ef1350392a0abf985b471bc5c3c76886696'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A text node cannot feed another text node, and a critic cannot be pointed at the node it checks. The kernel also registers no types, so those critics are not in the list.

**Approach:** The kernel registers the two critics. The canvas stores a data edge only when the ports match, and it draws the critic return from `targetNodeId` without storing that stroke as an edge.

## Boundaries & Constraints

**Always:** `loadPacks` registers `core.critic-text` and `core.critic-vision` before the game pack, through a kernel registration that skips only the reserved-pack check. `register` still rejects pack id `core` before listen, and the failure names the type id. Neither critic has ports. `core.critic-text` has `targetMediaType` `text`. `core.critic-vision` has `targetMediaType` `image`. `game.text` stays `targetMediaType` null with its two text ports. Neither critic schema has a tier field. Each critic `configSchema` is draft 2020-12, object, `additionalProperties` false, required `checklist` and `targetNodeId`. `checklist` is an array of `{ itemId, text }` strings. `bound` is an integer greater than or equal to 0 and may be omitted. `targetNodeId` is a string. An empty checklist is valid. Titles are Checklist, Bound, and targetNodeId. No new table, no run, no model call.

A data edge is stored only when both ports exist, the source port is `out`, the target port is `in`, their `mediaType` values are equal, and that target port has no edge yet. A second edge into the same port is not stored. A cycle in data edges, including a self-edge, is not stored. An unconnected optional input stays valid. The canvas mints the edge id as a lowercase UUID. A refused data edge is not drawn. The canvas says "That output does not match the next input." The runner returns `edge-refused` and that same message, and writes nothing. Two ports of different `mediaType` use that rule. Do not register `game.icon` or `game.portrait`.

A critic is a type whose `targetMediaType` is not null. `targetNodeId` `""` is stored and draws no stroke. Any other value is stored only when the target exists, is not a critic, does not already have a critic, and has an `out` port of that critic's `targetMediaType`. Otherwise it is not stored, the previous value stays, and the canvas says "That critic cannot target that node." The runner returns `edge-refused` and that message, and writes nothing. A stored target draws a 1px dashed stroke in `#767C88` from the critic to that node. Tai does not draw it, and it is not a data edge. Clearing `targetNodeId` removes the stroke. A text node aimed at by `core.critic-text` can keep its data edges, and those edges are not a cycle with the stroke.

The offer lists returned ids. Place adds a listed critic the same way as any listed type, with `checklist` `[]`, `targetNodeId` `""`, and no `bound`. The card shows `idle`. It shows `instruction` only when that config key is a string. The inspector fields come from the schema: an enum is a select, a string is a textarea, Bound is blank or an integer, and Checklist is text rows. Add appends `{ itemId, text: "" }` with a new lowercase UUID. Remove drops that row. Add and Remove use the same secondary treatment as Save. Blank Bound omits the key. `0`, or a digit string with no leading zero, stores that number. Any other Bound text leaves the stored value. Each declared port is a handle, and a critic has none. Drag from the output handle to the input handle stores a legal edge. A click on the output handle, then a click on the input handle, stores the same edge. The selected node is the source. Tab moves through nodes in document order. Enter on a different node stores the edge from the selected node's out port to the focused node's in port. A stored edge selects the target, and the next Enter opens its inspector. A refused edge leaves the selection where it is. Enter on the selected node, or when nothing is selected, opens the inspector. Node drag stays off. Both refusal sentences are alerts. The canvas does not branch on a type id. Web does not import core or the pack. The pack and core do not import each other. Save stays `POST /graphs`. Unregistered still wins, then schema `invalid-graph`, then these refusals. A failed type list is still not an empty list.

**Never:** A tier field, a run, a worker call, Ajv, a new table, Tailwind, a UI kit, login, or a route that touches `docs/engineering-record.md`. Storing the return stroke. Letting a pack register `core.*`. Start, Export, or a checklist-missing block.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Kernel list | Runner start, empty extra pack | Ids are `core.critic-text`, `core.critic-vision`, `game.text`, in that order. Critics have no ports and no tier. `game.text` stays null | A pack `register` of `core.*` does not listen |
| Legal edge | Two `game.text` nodes. Click or drag from `text` out to `text` in | One stored edge, those ports, new lowercase id. No return stroke | N/A |
| Keyboard edge | One node selected. Tab reaches the other. Enter | The same stored edge. The target is selected. The next Enter opens its inspector | A refused Enter leaves the selection and draws nothing |
| Second edge or cycle | That port is taken, or the edges loop | The new edge is not drawn. Stored edges stay | `edge-refused`, "That output does not match the next input." |
| Media mismatch | Fixture image out into text in | Nothing drawn or stored. No `game.icon` or `game.portrait` | Same `edge-refused` message |
| Open input | Nodes and no edges | Save stores them | N/A |
| Aimed critic | `targetNodeId` names a text node with no critic | That string is stored. A dashed `#767C88` stroke appears and is absent from `edges`. The card reads `idle` | N/A |
| Bad aim | Missing, critic, taken, or no matching output | Previous `targetNodeId` stays. No new stroke | `edge-refused`, "That critic cannot target that node." |
| Clear aim | `targetNodeId` set to `""` | `""` is stored. The stroke is gone | N/A |
| Empty critic | `checklist` `[]`, bound omitted | Save and reopen return that config | N/A |
| Bad bound or item | `bound` `-1`, a fraction, or an item missing `text` | Nothing written | `invalid-graph`, "The graph document is invalid." |

</frozen-after-approval>

## Code Map

- `packages/core/src/registry.ts` — `register` rejects `core` before the duplicate check. Add a kernel registration that skips only that check. Reuse `isDefinition`. An empty `ports` array already passes.
- `packages/core/src/index.ts` — export the kernel registration. Core still does not import a pack.
- `packages/core/src/registry.test.ts` — the reserved-pack test stays on `register`. Add the kernel path for the two critics.
- `apps/runner/src/server.ts` — `loadPacks` registers the kernel types, then `registerGamePack`, then `extraPack`. After `configSatisfies`, refuse a data edge, then a critic target. Extend `propertySatisfies` for integer, array, and nested object. A schema that omits those keywords still accepts `note` and the fixture configs. No new table.
- `apps/runner/src/graphs.test.ts` — `definition()` has only `out`, while the stored-edge test uses `targetPort` `in`. Add a text input `in` so that edge stays legal. Missing `sourcePort` stays `invalid-graph`. List assertions that expect only `game.text` now include the two critics first. `setup()` stays a private registry.
- `packages/contracts/src/graph.ts` — add `edge-refused`. Export one data-edge check and one critic-target check. Web and the runner both call them.
- `packages/contracts/src/index.ts` — export those symbols. Web still depends on this package only.
- `packages/pack-game/src/index.ts` — leave `game.text` as it is. Do not register a critic.
- `apps/web/src/canvas.tsx` — `nodesConnectable` is false and `GraphNode` has no handles. `changeField` writes every value as a string. `instructionText` uses the first string, which would show `targetNodeId`. `schemaFields` emits only enum and string. Keep Save, Graphs, Place, and the type refusal.
- `apps/web/src/canvas.test.ts` — reopen already expects `data-flow-edge-ids` to be the stored edge id. Keep stored edges there. Put return targets on `data-return-ids`.
- `apps/web/src/styles.css` — node chrome and the inspector already match story 1.3. Add the dashed return stroke. Include the bound `input` in the control rule if it is not already covered by `input`.

## Tasks & Acceptance

**Execution:**
- [x] `packages/core/src/registry.ts` -- register the two critics on the kernel path
- [x] `packages/core/src/registry.test.ts` -- assert ports, media, schema, and that `register` still rejects `core`
- [x] `packages/contracts/src/graph.ts` -- share the edge and critic checks, and add `edge-refused`
- [x] `apps/runner/src/server.ts` -- load the kernel types and refuse an illegal edge or critic target without writing
- [x] `apps/runner/src/graphs.test.ts` -- list order, legal edge, cycle, second edge, media mismatch, empty critic, and bad aim
- [x] `apps/web/src/canvas.tsx` -- handles, click, drag, keyboard connect, critic fields, and the return stroke
- [x] `apps/web/src/canvas.test.ts` -- keyboard connect, refused connect, aim, clear, and reopen
- [x] `apps/web/src/styles.css` -- dashed return stroke

**Acceptance Criteria:**
- Given the runner starts, when the type list is read, then the two critics and `game.text` are present, a pack still cannot register `core`, and the only table is `graphs`.
- Given Tai connects two text ports or aims a text critic at a text node, when the graph is saved and opened, then the edge and `targetNodeId` return, the stroke is not an edge, and a cycle, a second edge, or a bad aim is not stored.

## Implementation Notes

## Spec Change Log

## Review Triage Log

- `false` — Return stroke clipped by a 1×1 SVG. Chrome reports `overflow: visible` and paints the dashed path outside that box. Rejected: the stroke is visible.
- `false` — Stroke anchors do not read as critic-to-node. Both ends sit on the two cards, which is the required stroke. The spec does not require an arrow or a side. Rejected.
- `false` — A stored edge cannot be removed. Save and reopen are required to return that edge, and a second edge into a taken port is refused. Rejected: persistence is the specified behavior.
- `medium` — `dragFrom` survives a mouseup outside `.flow`, and reopen leaves `dragFrom` and `armed` set. A later input mouseup stores the stale drag. Patch with the outside-release finding.
- `medium` — After click or drag, focus stays on the handle, so the next Enter does not open the target inspector. `onFlowKeyDown` returns unless the target is the node. Patch with the handle-key finding.
- `false` — Keyboard connect uses the first port of each direction. `game.text` has one `in` and one `out`, and the spec names that pair. Rejected.
- `false` — Bound and checklist writes are hardcoded. The critic schema keys are `bound` and `checklist`, and omitting `bound` on Place is required. Rejected.
- `low` — A huge digit string stores an imprecise integer or `Infinity`. Everyday bounds are small, and stopping them adds a guard. Rejected.
- `low` — Duplicate checklist `itemId`s make one edit rewrite every match. Add mints a new id, so everyday rows do not collide, and the fix is a guard. Rejected.
- `false` — The canvas does not display a node id. Aiming is specified as editing the `targetNodeId` string, and the card must not show that string as instruction. Rejected.
- `medium` — `registerKernel` is on the object passed to a pack, so a pack can register `core.*`. `register` still rejects pack id `core`. Patch: keep the kernel path off that object.
- `low` — Fan-out, image-to-image, a text critic on an image node, and the bad-aim row count are untested. The checks already allow a free target port, match media, and return before write. Rejected: no present failure, and the fix is more tests.
- `false` — Sprint status is `in-progress` while the spec is `in-review`. This step sets the spec status; the empty logs are filled here. Rejected.
- `medium` — Mouseup outside the flow leaves the output press armed (`canvas.tsx` mouseup). Same stale `dragFrom` as the reopen finding. Patch.
- `false` — A non-primary drag stores an edge. The spec stores a drag from the output handle to the input handle and does not limit the button. Rejected.
- `maybe-false` — A touch connect followed by a synthetic mouseup may store the edge and then alert. Deduping lasts one microtask. Deferred: would be `medium` if a separate touch task and mouseup both run.
- `medium` — Tab or Enter on a focused handle never reaches the node (`onFlowKeyDown`). Same focus hole as the click-connect finding. Patch.
- `medium` — `armed` survives a node reselection and a keyboard connect, so the next input click uses the old output. Patch: clear it on those paths without dropping the matching input click.
- `low` — Bound text past the safe integer range. Same imprecise-`Number` path as the huge digit-string finding. Rejected.
- `low` — Shared checklist `itemId`s rewrite every match. Same collision as the duplicate-id finding. Rejected.
- `low` — Two nodes with one id make the edge and critic checks see only the last. The canvas mints unique ids, and rejecting duplicates adds a guard. Rejected.
- `medium` — Port direction and unknown port ids are untested. Dropping the direction check would still pass, and `POST /graphs` would store the edge. Patch: assert `edge-refused` and unchanged stored edges.
- `medium` — Canvas connect tests read only edge ids. Swapping source and target would stay green. Patch: assert `source`, `sourcePort`, `target`, and `targetPort`.
- `medium` — The critic card is checked only while the target is empty. Deleting the `targetNodeId` skip would still pass and would print the id. Patch: assert the instruction stays empty after the aim.

## Design Notes

Cycle means the target already reaches the source through data edges, or the source is the target. The return stroke is not part of that walk. `edge-refused` is the first bad edge, then the first bad critic target. Schema failures stay `invalid-graph`.

A critic config that saves:

```json
{ "checklist": [{ "itemId": "00000000-0000-4000-8000-0000000000c1", "text": "Names the city" }], "targetNodeId": "00000000-0000-4000-8000-0000000000bb" }
```

Bound is absent there. `"bound": 0` is a set bound, not an omission.

## Verification

**Commands:**
- `npm test` -- expected: the list is the two critics then `game.text`, a cycle is not stored, a bad aim is not stored, and a refused edge is not drawn
- `npm run typecheck` -- expected: web, runner, contracts, core, and pack-game typecheck
