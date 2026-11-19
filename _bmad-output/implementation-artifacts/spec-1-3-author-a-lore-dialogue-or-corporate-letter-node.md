---
title: 'Author a lore, dialogue, or corporate-letter node'
type: 'feature'
created: '2026-11-19'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '71a5e043db0eaea9b15e051f9c53734206e490a8'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Place never adds a node, and the game pack registers nothing. Tai cannot put lore, dialogue, or a corporate letter on the graph.

**Approach:** The pack registers `game.text` only. A listed type can be added. The inspector edits its config from the registered schema. Save and reopen keep kind, instruction, and position.

## Boundaries & Constraints

**Always:** Register one type, `game.text`, `targetMediaType` null. Ports are `{ id: "text", direction: "in", mediaType: "text", required: false }` and `{ id: "text", direction: "out", mediaType: "text", required: true }`. `configSchema` is draft 2020-12: object, `additionalProperties` false, required `kind` and `instruction`. `kind` is enum `lore`, `dialogue`, `corporate-letter`, title Kind. `instruction` is a string, title Instruction. No checklist, bound, emotions, or tier. An empty pack beside it adds no types. Web does not import the pack. The pack and core do not import each other. No new table and no model call.

Add a node only when its type id is in the loaded list. Do not branch on the name `game.text`. Mint a lowercase UUID in the browser. `position` is numeric `x` and `y`, layout only, and not shared with a node already present. Drag stays off. Chrome is surface-raised, 1px line, 12px padding, 4px corners. The node shows the instruction and the word `idle` in IBM Plex Sans 14px weight 600, ink on surface-raised. The status is that word, not a dot or a pill. It does not show the type id or a control that addresses a recipient. The offer beside the field still lists returned ids.

A new node stores the first value of each enum and an empty string for each string. For `game.text` that is `kind` `lore` and `instruction` `""`. Save without a visit writes those values. The added node is selected, and selection opens the inspector. The sheet stays 360px, surface-raised, 1px line, 16px padding, 6px corners, and the existing shell wrap stacks it under the canvas when the row cannot hold both. Fields come from `configSchema`: an enum offers those values, a string is editable text, and the label is the property title. Fields are IBM Plex Sans 14px weight 400. Labels are 12px weight 600, line-height 1.3, letter-spacing 0.04em. This node has Kind and Instruction only. Nodes follow the toolbar in document order. Enter on the focused node opens the inspector. Tab moves through the fields. Esc returns focus to the node and leaves the inspector open. Focus is a 2px ink ring outside the control. A stored instruction may be empty. A stored kind is only one of the three values.

Save stays `POST /graphs`. An unregistered id is still `type-unregistered`, writes nothing, and the canvas still says "That Node type is not registered." A registered config that fails its schema writes nothing and returns `invalid-graph` with "The graph document is invalid." A schema with no properties, required list, or additionalProperties still accepts the `note` and fixture configs already stored. Reopen returns the saved kind, instruction, and position.

**Never:** `game.icon`, `game.portrait`, `game.pixel`, critics, edges, port handles, a run, a worker call, Ajv, Tailwind, a UI kit, login, or a route that touches `docs/engineering-record.md`. Hardcoding the three kind names in the canvas or the runner. The pack schema is the only place those names are written. A second table. Sending a letter.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Pack loads | Game pack, empty pack beside it | The list is only `game.text`, null target, the two ports, and this schema | N/A |
| Listed id | Typed id is in the list | That type is added and selected. Inspector shows its schema fields. The node reads `idle` | N/A |
| Unlisted id | Typed id is absent | No node. "That Node type is not registered." | `type-unregistered`; no write |
| Blank field | Blank or whitespace | No node. Refusal hidden | N/A |
| Edit | Selected `game.text` | Tai sets kind and instruction. The node shows the instruction | N/A |
| Bad config | Kind outside the enum, non-string instruction, or an extra key | Stored nodes stay | `invalid-graph`, "The graph document is invalid." |
| Reopen | Saved `game.text` | Same kind, instruction, and position | N/A |
| Other schema | Fixture with one enum, or `note` with no keywords | Fixture shows that property. `note` still saves | N/A |

</frozen-after-approval>

## Code Map

- `packages/pack-game/src/index.ts` — `register` is a no-op. Register `game.text` only. Do not import core.
- `packages/pack-game/src/index.test.ts` — expects no ids. Expect this id, the ports, and the schema keywords.
- `packages/core/src/registry.ts` — reuse `createRegistry`. Do not add a schema engine.
- `packages/contracts/src/graph.ts` — keep the node shape and `invalid-graph`.
- `apps/runner/src/server.ts` — `loadPacks` already calls the pack. After `registry.has`, check the schema before `store.save`. No new table.
- `apps/runner/src/graphs.ts` — leave the table, Untitled, list order, and caller-supplied node ids.
- `apps/runner/src/graphs.test.ts` — `setup()` registers only `note`, so its `game.text` refusal stays. Update the empty `loadPacks().list()`, the empty extra-pack list, and the fixture-only list. Add a valid `game.text` round-trip, a bad kind that does not write, and `game.icon` still `type-unregistered` on the composition.
- `apps/web/src/api.ts` — keep `nodeTypes()`. A failed read still throws.
- `apps/web/src/canvas.tsx` — `loadTypes` drops everything but the id. `attemptPlace` never appends. The flow label is the type id. The inspector is empty. `nodesDraggable` is false. Keep Save, Graphs, the field, Place, and the refusal sentence.
- `apps/web/src/canvas.test.ts` — a missing mock id still adds nothing. The listed `fixture.sample` test expects zero nodes. The inspector is empty until selection.
- `apps/web/src/styles.css` — 400 face only. `.react-flow__node` has no chrome. `.inspector` has no 16px padding. `.shell` already wraps. Include `textarea` and `select` in the control type rule.
- `apps/web/src/fonts/IBMPlexSans-Regular.woff2` — add `IBMPlexSans-SemiBold.woff2` for weight 600. The OFL in this folder covers it.
- `apps/web/package.json` — stay on `@orchestrator/contracts` only.

## Tasks & Acceptance

**Execution:**
- [x] `packages/pack-game/src/index.ts` -- register `game.text`
- [x] `packages/pack-game/src/index.test.ts` -- assert that registration
- [x] `apps/runner/src/server.ts` -- refuse a config that fails its schema, after the unregistered check, and do not write
- [x] `apps/runner/src/graphs.test.ts` -- list, empty extra pack, round-trip, bad kind, and the existing `note` and fixture saves
- [x] `apps/web/src/canvas.tsx` -- keep the entries; add a listed type and select it; render schema fields; show the instruction and `idle`
- [x] `apps/web/src/styles.css` -- node chrome, inspector padding, label and status type, and the 600 face
- [x] `apps/web/src/fonts/IBMPlexSans-SemiBold.woff2` -- add the 600 face
- [x] `apps/web/src/canvas.test.ts` -- listed add, unlisted refusal, schema fields, Enter, Tab, Esc, and reopen

**Acceptance Criteria:**
- Given the runner loads the game pack, when an empty pack is loaded beside it, then the only type id is `game.text` and no new SQLite table exists.
- Given Tai adds `game.text` and sets kind and instruction, when the graph is saved and opened, then those values and the position return, the node reads `idle`, and an id outside the list adds no node.

## Implementation Notes

## Spec Change Log

## Review Triage Log

- `apps/web/src/canvas.tsx` `nextPosition` — `low`, rejected. Cards 32px apart overlap because the card is wider than that step and drag is off. The step and the card chrome are both specified, so separating the cards would change the spec.
- `apps/web/src/styles.css` `.node-instruction` — `medium`. A newline typed in the instruction is rendered in a paragraph with normal white space, so the card collapses it. `initialHeight: 64` matches a card of this padding and two lines; the library's `user-select` rule is unchanged and the text stays visible.
- `apps/web/src/canvas.tsx` selected class — `low`, rejected. Selection opens the inspector, and the ink ring is on focus. The spec does not define a separate selected chrome.
- `apps/web/src/styles.css` `.field-control` — `low`. The textarea keeps `resize: both`, so a drag can set a width and push the sheet past 360px. `min-height: 24px` is only a floor; the textarea's default rows and the select's own height are taller, so the line is not clipped at rest.
- `apps/web/src/canvas.tsx` `instructionText` — `false`. The card text and the inspector fields are taken from the loaded schema. A failed type list leaves that schema empty, and the stored config is left as it is.
- `apps/web/src/canvas.tsx` `save` — `low`, rejected. `setDocument(saved)` replaces edits that land while the request is in flight. That window is one local save, and closing it needs a merge or a lock.
- `apps/web/src/canvas.tsx` `onFieldKeyDown` — `false`. Tab moves to the next field and, on the last field, does not trap focus. The spec says Tab moves through the fields.
- `sprint-status.yaml` — `false`. The spec is `in-review` because this review step sets that, and the story is still `in-progress` from implementation. That is this step's state.
- `apps/runner/src/graphs.test.ts` enum round-trip and stylesheet assertions — `false`. `propertySatisfies` accepts every enum string, so `dialogue` and `corporate-letter` store. The node rule has the 600 face, 14px type, border, and IBM Plex. `store.save` does not create a table.
- `apps/web/src/canvas.tsx` focus effect — `low`, rejected. The effect runs after the commit that selects the node, and the fields are in that commit once the type list has loaded. Focus is not retried if Enter happens while the list is still in flight, which is before `/node-types` returns.
- `apps/web/src/canvas.tsx` `openInspector` already-selected branch — `false`. Enter on a selected node runs after the render that selected it. Place only selects a loaded type, so that render includes the fields.
- `apps/runner/src/server.ts` required keys — `medium`. A missing `kind` or `instruction` fails `configSatisfies`, and no test posts either omission. Removing the required-key loop would leave the bad-config test green. Filed disposition `patch`.
- `apps/web/src/canvas.tsx` Enter when selection is clear — `medium`. Enter on a node that is not selected arms `focusFields`, and the effect focuses the first field. The Enter test places the node first, so it only covers the already-selected branch. Removing the effect would leave the reopen path unfocused and that test green. Filed disposition `patch`.

## Design Notes

Check object, string, enum, required, and `additionalProperties: false` only. A schema that omits those keywords does not constrain config. Unregistered stays first. Instruction starts as `""`. String fields are multiline. The first node is `{ x: 0, y: 0 }`; each later node adds 32 to both axes. Tests round-trip the stored position. Kind starts as the first enum value, `lore`.

## Verification

**Commands:**
- `npm test` -- expected: the pack lists only `game.text`, a bad kind is not stored, a failed type list is not `[]`, and an unlisted id adds no node
- `npm run typecheck` -- expected: web, runner, contracts, core, and pack-game typecheck
