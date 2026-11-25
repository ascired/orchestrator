---
title: 'Judge one character'\''s portraits together'
type: 'feature'
created: '2026-11-25'
status: 'done'
route: 'dispatch'
baseline_commit: '3ede7d71bfe770ca347a34080d5863e3dce01da1'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** When a `game.portrait` node splits into per-emotion children and a critic clone reaches `waiting for approval` or `needs decision`, the inspector only loads the first critic execution and shows one artifact at a time, preventing the operator from judging the character's consistency across all emotions together.

**Approach:** Extend `apps/web/src/canvas.tsx` and `apps/web/src/styles.css` so that opening a `game.portrait` parent's inspector (or any child's artifact link) while any child's critic is in `waiting for approval` or `needs decision` opens a 50%-width grouped portrait gate sheet displaying every child of that parent in child-index order alongside the image style exemplars once, with per-child image compare and per-child gate actions.

## Boundaries & Constraints

**Always:**
- Open the grouped portrait gate sheet (50% width, including when stacked below the canvas if space permits) when a `game.portrait` parent has at least one child's critic in `waiting for approval` or `needs decision` and the operator opens that parent's inspector or any of its children's artifact links.
- Render every child of that `game.portrait` parent in child-index order (`0, 1, ...`), excluding children of any other parent and keeping `game.icon` on the Story 2.1 single-image compare; keep execution delta on the canvas.
- Give each child an accessible name of `"{meta.emotion} artifact"` (e.g. `"calm artifact"`), render image style exemplars once in start order each named `"style exemplar"`, and display `"Same person is your call."` on the grouped gate sheet (omitted when no child is in `waiting for approval` or `needs decision`, and omitted on `game.icon`).
- For each child with an output ref, verify SHA-256 and PNG dimensions before rendering the Story 2.1 image compare (native size in IBM Plex Mono 13px weight 400, magnified view, `2x`/`4x`/`8x` controls >= 24×24 CSS px, `surface-raised`/`ink` chrome with 1px `line` border, 4px corners, no drop shadow, reduced-motion compliant, `"Not canon-checked."` when `canonChecked === 'no'`, and `"Checksum did not match."` on missing/corrupt bytes).
- For a child with no output ref yet, display that child's own status word and no image.
- Render gate controls per child checksum with no bulk or parent accept: `waiting for approval` shows that child's `checklist-result` rows plus `Accept` and `Reject` (keyboard `Tab`/`Enter`); `needs decision` shows `checklist-result` rows with missed reasons plus `Reject`, `Edit and rerun` (submitting `{ executionId, config, checklist? }` with that child's generative `executionId`), and `Raise the bound` (submitting that child's critic clone `executionId`), with `Accept` absent.
- When no child of the `game.portrait` parent is in `waiting for approval` or `needs decision`, opening a child's artifact link keeps the Story 2.2 single-image compare without `"Same person is your call."`.

**Never:**
- Never add any command, SQLite table, `packages/pack-game` code, `packages/core` code, or scheduler change.
- Never import `@orchestrator/pack-game` in `apps/web`.
- Never compute, store, or display an identity score or add any bulk/sibling-wide accept action.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Grouped gate open | `game.portrait` parent with 1+ child critic in `waiting for approval` or `needs decision`; parent or child artifact opened | 50%-width inspector sheet shows all children of that parent in child-index order, exemplars once in start order, `"Same person is your call."` | Other parents' children excluded |
| Child output states | Child A has valid PNG (`canonChecked: 'no'`); Child B has corrupt bytes; Child C has no output ref yet | Child A: Story 2.1 compare + `"Not canon-checked."`; Child B: `"Checksum did not match."` (no image); Child C: own status word (no image) | Corrupt/missing blob never shown as stored image |
| Per-child `waiting for approval` | Child 0 critic `waiting for approval` with passing `checklist-result`; Child 1 also `waiting for approval` | Child 0 shows its checklist rows, `Accept`, `Reject`; accepting Child 0 sends `decide` for Child 0's `targetExecutionId` and `sha256`, leaving Child 1 unchanged | Missing `sha256` surfaces `"That decision is not ready."` |
| Per-child `needs decision` | Child 1 critic `needs decision` with missed item reason | Child 1 shows checklist rows + reason, `Reject`, `Edit and rerun` (generative `executionId`), `Raise the bound` (critic clone `executionId`), no `Accept` | Sibling clusters unaffected |
| No active gate | No child critic in `waiting for approval` or `needs decision`; child artifact link clicked | Story 2.2 single-image compare; `"Same person is your call."` absent | N/A |

</frozen-after-approval>

## Code Map

- `apps/web/src/canvas.tsx` --
  - Types & state (`:50-108`, `:230-260`): generalize beyond singular `GateDraft` / `checklistRows` / `opened` to support a grouped portrait gate sheet (`PortraitGateChild[]` keyed by child `executionId`, holding child index, `emotion`, `status`, `targetExecutionId`, `criticExecutionId`, `targetConfig`, `checklist`, `bound`, `checklistRows`, `sha256`, `canonChecked`, and verified `OpenArtifact`-like image state).
  - Gate loading & actions (`:596-786`, `:1513-1640`): detect when `selected?.typeId === 'game.portrait'` has any child critic in `waiting for approval` or `needs decision` (via `openRun(runId)` `snapshot.plan.executions`, `executions`, and `records`), load & verify each child's PNG blob, and parameterize `admitAccept`, `admitReject`, `admitEditAndRerun`, `admitRaiseBound` to target a specific child's `targetExecutionId`/`criticExecutionId`/`sha256`.
  - Inspector rendering (`:2394-2880`): set `data-gate="yes"` when the grouped portrait gate sheet is active; render `.portrait-gate-sheet` with `"Same person is your call."`, shared `.image-compare-exemplars` once in start order, and per-child sections (`aria-label={`${emotion} artifact`}`) with Story 2.1 `.image-compare`, status fallback, `.checklist-result`, and per-child `.decision-cluster`.
- `apps/web/src/styles.css` --
  - Layout (`:160-165`, `:451-530`): allow `.main` to give `.inspector[data-gate="yes"]` 50% width (e.g. `.main:has(> .inspector[data-gate="yes"])`), and add `.portrait-gate-sheet` / `.portrait-gate-child` styles using `--raised`, `--ink`, `1px solid var(--line)`, `border-radius: 4px`, `box-shadow: none`, and `@media (prefers-reduced-motion: reduce)` parity.
- `apps/web/src/canvas.test.ts` --
  - Reuse `render`, `statusEvent`, `pngBytes`/`pngSha`, `openRun` mock patterns (`:3191-3794`, `:4729-5039`) to test grouped portrait gate opening, child-index ordering, single-parent isolation, `"Same person is your call."`, `"{emotion} artifact"` naming, once-rendered `"style exemplar"`s, corrupt/missing/un-canon-checked/no-ref child states, per-child `Accept`/`Reject`/`Edit and rerun`/`Raise the bound` targeting, keyboard `Tab`/`Enter`, and fallback to Story 2.2 single compare when no child is in a gate state.

## Tasks & Acceptance

**Execution:**
- [x] `apps/web/src/canvas.tsx` -- Add grouped portrait gate state, per-child blob verification, parameterized per-child gate actions (`Accept`, `Reject`, `Edit and rerun`, `Raise the bound`), and `.portrait-gate-sheet` JSX -- Enables judging all emotion portraits of one character on one gate sheet with per-child decisions.
- [x] `apps/web/src/styles.css` -- Update `.main` / `.inspector[data-gate="yes"]` to allocate 50% width (and height if stacked) and style `.portrait-gate-sheet` / `.portrait-gate-child` with flat `surface-raised` / `1px line` / `4px` radius / no shadow -- Satisfies UX-DR4, UX-DR8, UX-DR9, UX-DR20, and UX-DR21.
- [x] `apps/web/src/canvas.test.ts` -- Add UI tests covering all I/O matrix scenarios, 50% gate sheet layout attribute, keyboard `Tab`/`Enter`, and non-gate Story 2.2 fallback -- Verifies every Story 2.3 acceptance criterion.

**Acceptance Criteria:**
- Given a `game.portrait` parent has one child in `waiting for approval` and another in `needs decision`, when the operator opens the parent inspector or a child artifact link, then all children of that parent appear in child-index order on the 50% gate sheet with `"Same person is your call."` and style exemplars shown once, while each child exposes only its own valid gate controls.
- Given a `game.portrait` parent has no children in `waiting for approval` or `needs decision`, when the operator opens a child artifact link, then the Story 2.2 single-image compare is shown without `"Same person is your call."`.

## Implementation Notes

## Spec Change Log

## Review Triage Log

| Layer | Location | Verdict | Evidence |
|-------|----------|---------|----------|
| blind-hunter | `apps/web/src/canvas.tsx:2827-2998` | `low` | Rejected: Story 2.3 ACs only require submitting `{ executionId, config, checklist? }` and critic clone `bound` without per-child form editors in the grouped sheet, and adding them would add new UI surface. |
| blind-hunter | `apps/web/src/canvas.tsx:1750` | `high` | Verified: `selectedRuns` is a fresh array on every render, so including `selectedRuns` (and `nodeRuns`) in the `portraitGate` `useEffect` dependencies re-triggers `openRun` and `verifyPortraitPng` on every render/zoom change. Routed to `patch`. |
| blind-hunter | `apps/web/src/canvas.tsx:1630-1632` | `false` | Story 2.3 AC (`epics.md:1319-1322`) requires that when no child is in `waiting for approval` or `needs decision`, the grouped gate sheet is not shown and Story 2.2 single-image compare remains. |
| blind-hunter | `apps/web/src/canvas.tsx:2925-2941` | `high` | Verified: `Accept` renders unconditionally when `child.criticStatus === 'waiting for approval'`, even when `child.refused` is `true` or `child.sha256` is `null`. Routed to `patch`. |
| blind-hunter | `apps/web/src/canvas.tsx:1742-1746,2548` | `medium` | Verified: `openRun` `.catch()` clears `portraitGate` without setting `startNotice`, and `data-gate="yes"` is set before `portraitGate` loads or after it fails. Routed to `patch`. |
| blind-hunter | `apps/web/src/canvas.tsx:549` | `low` | Verified: `startGraph` clears `portraitGate` and `opened` but not `portraitZoom`. Routed to `patch` (1-line reset). |
| blind-hunter | `apps/web/src/canvas.tsx:1704-1708` | `false` | `createExecutionPlan` (`packages/core/src/execution-plan.ts:123-137`) always rewrites cloned critic `config.targetNodeId` to `${targetNodeId}.${index}` for split nodes; matching `parentNode.id` would risk duplicating a critic across siblings. |
| blind-hunter | `apps/web/src/canvas.tsx:2827-2998` | `low` | Rejected: duplicated `.image-compare` / `.decision-cluster` JSX is cosmetic/developer-only and refactoring into shared components is beyond a trivial patch. |
| blind-hunter | `apps/web/src/canvas.test.ts:5409-5463` | `medium` | Verified (same gap as `verification-gap`): `Reject` and `2x`/`8x` zoom clicks are not exercised in the grouped portrait gate test. Routed to `patch`. |
| edge-case-hunter | `apps/web/src/canvas.tsx:1742-1746` | `medium` | Verified: `openRun` `.catch()` clears `portraitGate` without setting `'Decision controls could not be loaded.'`. Routed to `patch`. |
| edge-case-hunter | `apps/web/src/canvas.tsx:1689-1690` | `low` | Verified: `!runId` returns without clearing stale `portraitGate`. Routed to `patch` (1-line fix). |
| edge-case-hunter | `apps/web/src/canvas.tsx:2925-2941` | `high` | Verified: `Accept` renders when `child.refused` is `true`. Routed to `patch`. |
| edge-case-hunter | `apps/web/src/canvas.tsx:1704-1708` | `false` | Same refutation as `blind-hunter`: `createExecutionPlan` rewrites split critic `targetNodeId` to `${targetNodeId}.${index}`. |
| edge-case-hunter | `apps/web/src/canvas.tsx:1697-1703` | `low` | Verified: `liveRun?.artifact?.meta.emotion ?? ...` treats empty string `""` as valid instead of falling back. Routed to `patch` (1-line fix). |
| edge-case-hunter | `apps/web/src/canvas.tsx:3564-3576` | `low` | Verified: when `executionId` has no numeric suffix and no emotion metadata exists, `String(index)` renders `'9007199254740991'`. Routed to `patch` (1-line fix). |
| verification-gap | `apps/web/src/canvas.test.ts:5409-5463` | `medium` | Pre-verified: per-child `Reject` button in `.portrait-gate-child` is never clicked or activated via `Enter` in tests. Routed to `patch`. |
| verification-gap | `apps/web/src/canvas.test.ts:5413` | `medium` | Pre-verified: per-child `.image-zoom-button` (`2x`/`8x`) in `.portrait-gate-child` is never clicked to verify `aria-pressed` and magnified `width`/`height`. Routed to `patch`. |

## Verification

**Commands:**
- `npm run typecheck` -- expected: all workspace typechecks exit 0.
- `npm test` -- expected: all workspace test suites pass with 0 failures.
