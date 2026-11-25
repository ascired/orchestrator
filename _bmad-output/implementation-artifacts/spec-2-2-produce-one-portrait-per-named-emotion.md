---
title: 'Produce one portrait per named emotion'
type: 'feature'
created: '2026-11-25'
status: 'done'
route: 'dispatch'
baseline_commit: '302ee88ab5a615ccdc2a3af958a030404322e086'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The graph canvas and runner cannot author or execute `game.portrait` nodes to produce one `image/png` portrait per named emotion on a single character.

**Approach:** Register `game.portrait` with `split` and `runGamePortrait` in `packages/pack-game`, extend `apps/runner` to execute and cache `game.portrait` children via the `image` tier, and update `apps/web` to edit string-array configs, render emotion lists on canvas nodes, and display image style exemplars for `game.portrait`.

## Boundaries & Constraints

**Always:**
- `game.portrait` has `targetMediaType: null`, optional `image` in port, required `image` out port, and JSON Schema draft 2020-12 (`additionalProperties: false`, `required: ['character', 'emotions']`) with `character` (`type: 'string'`, `minLength: 1`) and `emotions` (`type: 'array'`, `minItems: 1`, `items: { type: 'string', minLength: 1 }`).
- `split(config)` returns one `{ config: { character, emotions: [emotion] }, meta: { character, emotion } }` per entry in authored order without sorting or deduplicating.
- Child execution calls `callGateway` on tier `image` with `bibleSha256`, `image/png` exemplar `sha256`s in start order, and `parts` containing `{ text: character }`, `{ text: emotion }`, optional bible `{ sha256 }`, exemplar `{ sha256 }`s, optional connected input `{ sha256 }`, and any `misses` (each part has strictly one key: `text` or `sha256`).
- Runner copies `execution.meta` (`character`, `emotion`) and sets `meta.canonChecked` (`'yes'` or `'no'`) onto the published `image/png` ref, using the `image` local concurrency limit and Epic 1 cache key.
- Canvas node displays the authored emotion list (IBM Plex Sans 12px weight 600, line-height 1.3, letter-spacing 0.04em) with no checklist or retry bound; inspector renders `character` and `emotions` from `configSchema` and shows `"style exemplar"` previews for image-output nodes; child artifact links open the Story 2.1 image compare.

**Never:**
- Never register `game.pixel`, modify `game.text`/`game.icon` behavior, add SQLite tables, or change `createExecutionPlan`, scheduler, or critic cloning.
- Never import `@orchestrator/core` in `packages/pack-game`, `@orchestrator/pack-game` in `packages/core` or `apps/web`, or start `apps/worker`.
- Never compute/store an identity score or report geometry ops (`crop`, `resize`, `center`, `palette`, `pixel-grid`, `atlas`, `remove-background`).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Schema validation | Missing/empty `character` or `emotions`, or empty emotion string | Rejected; config not stored | Invalid graph / schema error |
| `split` order & duplicates | `{ character: "Kai", emotions: ["angry", "angry"] }` | 2 entries in authored order, both `meta.emotion === "angry"`, child configs valid against `configSchema` | Invalid split throws in `createExecutionPlan` |
| Child execution | 1-item `emotions`, optional `image` input, optional bible, `image/png` exemplars | Calls `callGateway` on tier `image` (`runImageLimited`), publishes 1 `image/png` ref with `character`, `emotion`, `canonChecked` | Gateway != 1 ref or non-image -> child `failed`; siblings unaffected |
| Cache hit vs miss | 2 children (`"calm"`, `"angry"`); rerun repeats `"calm"` inputs/route | `"calm"` hits cache (`cost: '0'`, pack not called); `"angry"` runs if its key misses | Missing/corrupt cached blob -> recompute |
| Inspector & canvas | Saved `game.portrait` node; child artifact link clicked | Node shows emotion list; inspector edits `character`/`emotions` & shows `"style exemplar"`s; artifact link opens Story 2.1 image compare | Corrupt/missing blob -> `"Checksum did not match."` |

</frozen-after-approval>

## Code Map

- `packages/pack-game/src/index.ts` -- Register `game.portrait` (`portraitSchema`, `splitPortrait`, `runGamePortrait`), sharing a gateway-part helper with `runGameIcon` (`:111-132`). Export `runGamePortrait`.
- `packages/pack-game/src/index.test.ts` -- Update `register` count assertion (`:15-74`) and add unit tests for `game.portrait` schema, `split` (order + duplicates), and `runGamePortrait`.
- `apps/runner/src/server.ts` -- Handle `game.portrait` alongside `game.icon` in `launchTextRun` (`:1270`), `onCompleted` cache put (`:1472-1480`), and `recoveredOutput` (`:2034`), invoking `runGamePortrait` under `runImageLimited`.
- `apps/runner/src/graphs.test.ts` -- Update existing tests asserting `game.portrait` is unregistered (`:501-506`, `:526-538`, `:806-811`, `:4914`) and add integration tests for `game.portrait` split, execution, sibling isolation, caching, and `core.critic-vision` cloning.
- `apps/web/src/canvas.tsx` & `apps/web/src/styles.css` -- Add `string-array` handling in `SchemaField`/`schemaFields`/`defaultConfig`/`fields.map` (`:100-104`, `:2445-2548`, `:2906-2937`), render `.node-emotions` on `GraphNode` (`:132-197`), and generalize `loadPreviews`/`selected?.typeId === 'game.icon'` (`:442-446`, `:2654`, `:2701`) to image-output nodes (via `ports` mediaType `image`, without importing `pack-game`).
- `apps/web/src/canvas.test.ts` -- Add UI tests for `game.portrait` placement, `emotions` editing/saving/reopening, canvas emotion list, `"style exemplar"` previews, and child artifact compare.

## Tasks & Acceptance

**Execution:**
- [x] `packages/pack-game/src/index.ts` & `packages/pack-game/src/index.test.ts` -- Register `game.portrait`, implement `split` and `runGamePortrait` (reusing image gateway helper), and add unit tests -- Enables pack-level portrait splitting and gateway execution without core imports.
- [x] `apps/runner/src/server.ts` & `apps/runner/src/graphs.test.ts` -- Route `game.portrait` child executions through `runGamePortrait`, `runImageLimited`, caching, and `recoveredOutput`, update unregistered-type assertions, and add integration tests -- Executes and caches `game.portrait` children with `meta.character`, `meta.emotion`, and `meta.canonChecked`.
- [x] `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` & `apps/web/src/canvas.test.ts` -- Support `string-array` schema fields for `emotions`, render emotion list on `GraphNode` (12px/600/1.3/0.04em), generalize image style exemplar loading/display to image-output nodes, and add UI tests -- Delivers `game.portrait` authoring, canvas display, and child image compare.

**Acceptance Criteria:**
- Given `packages/pack-game` registers, when `list node types` is read, then `game.text`, `game.icon`, and `game.portrait` are present, `game.pixel` is absent, and `game.portrait` is the only product type with `split`.
- Given `game.portrait` is saved with `character` and `emotions`, when reopened, then the graph retains the single parent node with the same `character` and `emotions` in authored order.
- Given a `core.critic-vision` node targets a `game.portrait` parent, when a run starts, then Story 1.8 clones the critic per child and Story 2.2 adds no critic code.

## Implementation Notes

## Spec Change Log

## Review Triage Log

| Layer | Location | Verdict | Evidence |
|-------|----------|---------|----------|
| blind-hunter | `apps/runner/src/server.ts:1270,1472-1480,2034` | `false` | `fixture.image` intentionally uses `testPng` for Epic 1 tests, and `game.pixel` (Story 2.4) is a geometry worker node, not a gateway image node. |
| blind-hunter | `apps/web/src/canvas.tsx:2550-2593` | `low` | Story 2.3 owns the grouped portrait gate sheet with per-emotion labels; Story 2.2 keeps the shared Epic 1 `.execution-row` list. |
| blind-hunter | `apps/web/src/canvas.tsx:1484-1488` | `low` | Cosmetic unreachable `if (gateDraft)` branch in `writeStringArray`; `editingGate` returns `null` before `string-array` renders. |
| blind-hunter | `apps/web/src/canvas.tsx:155-161,2545` | `false` | `key={index}` is required for plain-string inputs without stable IDs so typing does not unmount the `<input>` on every keystroke; empty string pill before typing is cosmetic. |
| blind-hunter | `apps/web/src/canvas.tsx:3146-3152` | `low` | `emotionList` picks the first `string-array` property without checking `item.key === 'emotions'`; trivial 1-line patch. |
| blind-hunter | `packages/pack-game/src/index.ts:29-62,189-196` | `false` | `epics.md` and the frozen spec specify `minLength: 1` without whitespace trimming, matching `game.text` and `game.icon`. |
| blind-hunter | `apps/runner/src/graphs.test.ts:6630-6850` | `medium` | `runGamePortrait` unit test covers `bible`, `inputs`, and `misses`, while runner integration tests omit pinned `bibleVersionId` (`canonChecked: 'yes'`) and retry with `misses`. |
| blind-hunter | `apps/web/src/canvas.test.ts:4887-5035` | `low` | `game.portrait` UI test exercises `.checklist-add` but not `.checklist-remove`; trivial test addition. |
| edge-case-hunter | `packages/pack-game/src/index.ts:52-62` | `false` | `createExecutionPlan` validates `node.config` against `portraitSchema` (`items: { type: 'string', minLength: 1 }`) before calling `splitPortrait`. |
| edge-case-hunter | `packages/pack-game/src/index.ts:189-196` | `false` | `splitPortrait` emits 1-element `emotions` arrays validated by `createExecutionPlan` against `portraitSchema` (`minItems: 1`). |
| edge-case-hunter | `apps/runner/src/server.ts:1350-1358` | `false` | `splitPortrait` always sets `meta: { character, emotion }` on every `SplitResult`, which `createExecutionPlan` copies onto `execution.meta`. |
| edge-case-hunter | `apps/web/src/canvas.tsx:2545-2569` | `false` | Including `item` in the React `key` of a controlled `<input>` unmounts the input on every keystroke; `key={index}` is intentional. |
| edge-case-hunter | `apps/web/src/canvas.tsx:3146-3152` | `low` | Same root cause as blind-hunter finding on `emotionList`: trivial 1-line `patch` to check `item.key === 'emotions'`. |
| verification-gap | `apps/runner/src/server.ts:2036` | `medium` | Pre-verified: `recoveredOutput` for `game.portrait` on downstream retry or runner restart has no test coverage in `apps/runner/src/graphs.test.ts`. |

## Verification

**Commands:**
- `npm run typecheck` -- expected: all workspace typechecks exit 0.
- `npm test` -- expected: all workspace test suites pass with 0 failures.
