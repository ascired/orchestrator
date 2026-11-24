---
title: 'Leave needs decision'
type: 'feature'
created: '2026-11-24'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'c04140f58ac2454320c4db8c1459ab87e4c48a74'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** When a critic exhausts its bound, Tai can see `needs decision` but cannot reject the artifact, change the instruction or checklist and rerun, or raise the bound.

**Approach:** Add `decide`, `edit and rerun`, and `raise the bound` on the runner, and a needs-decision inspector cluster for Reject, Edit and rerun, and Raise the bound. Accept stays refused here.

## Boundaries & Constraints

**Always:** From a critic at `needs decision`, the inspector offers Reject, Edit and rerun, and Raise the bound. Accept is absent. Each control is ink on surface-raised with a 1px line, at least 24×24 CSS pixels, no accent or attention fill. The cluster has a 1px `#8A4B08` border. Tab reaches all three; Enter activates the focused one. No second role and no timer.

`decide` with `{ executionId, sha256, action: "reject" }` names the generative target that published `sha256` while its critic is `needs decision`. Append one `gate-decision` with `reject`, UTC time, run id, and checksum. That checksum is ineligible for export in this run; the blob stays stored. That target and its critic become `idle`. Canvas says "Returned to idle." Inspector returns to 360px. Past records are not rewritten. `action: "accept"` is refused with no append and no status change. A sha256 that is not that execution's output is refused. Sibling children and their critic clones stay as they are.

`edit and rerun` is `{ executionId, config, checklist? }` naming the generative target; a critic id is refused. `config` is a complete instance of that target's published schema and replaces that execution's config on the snapshot only. When `checklist` is present it is the full `{ itemId, text }[]` and updates the linked critic's snapshot checklist atomically before the target restarts; when absent, that checklist stays. Saved graph unchanged. Cache lookup skipped. Spent re-execution count is not reset. After the target publishes a new output ref, start that critic with cache lookup skipped.

`raise the bound` is `{ executionId, bound }` naming the critic; a target id is refused. `bound` is an integer ≥ 0 and becomes the absolute re-executions allowed after the first attempt. Attempts already spent still count. Saved graph unchanged. Re-execute the critic's target with cache lookup skipped; when it publishes a new output ref, start the critic with cache lookup skipped. A later miss uses the new bound and the old spent count. A non-integer or negative bound is refused with the snapshot unchanged.

At needs decision with the critic selected, the inspector also shows the linked target's instruction fields and the critic checklist and bound. Gate field edits seed from the run snapshot when available and are posted in the command body without writing the saved graph. Edit and rerun always sends the full current checklist from those controls. Raise the bound sends the bound field value.

Reuse `enqueueLaunch`, status events, `replaceSnapshot`, and the secondary-button / notice patterns from retry. Extend `openRunRecordSchema` / `RecordKind` with `gate-decision` (action, at, run id via the run, checksum in `sha256s`).

**Never:** No Accept UI, no waiting-for-approval gate, no export copy, no cache implementation, no new status word, no SQLite table, no Tailwind or UI kit. Do not fold these into `retry node`. Do not rewrite records. Do not reset spent on edit. Do not change the 1.10 judgment loop, status colors, or aggregation precedence.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Reject | Critic `needs decision`; target published sha256 | `gate-decision` reject; both idle; notice "Returned to idle."; inspector 360px; sibling untouched | Blob kept; records not rewritten |
| Accept refused | `decide` action accept at needs decision | No append; statuses unchanged | 400 envelope |
| Bad checksum | sha256 ≠ that target's output | Refused; no append; statuses unchanged | 400 envelope |
| Edit and rerun | Target id + full config + optional checklist | Snapshot config/checklist updated; target then critic rerun; spent kept; graph unchanged | Critic id refused |
| Raise the bound | Critic id + integer ≥ spent path | Snapshot bound updated; target then critic rerun; spent kept | Non-integer/negative refused; snapshot unchanged |
| Ineligible decide | Critic not needs decision, unknown ids | No state change | 404 or 400 envelope |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` -- add `decide`, `edit and rerun`, and `raise the bound` to `graphCommands` with path helpers and strict Zod bodies/results. Extend `openRunRecordSchema` / kind enum with `gate-decision` (action `reject`|`accept` for forward compat; this story only appends reject). Reuse `executionIdSchema`, `sha256Hex`, error envelope helpers.
- `apps/runner/src/runs.ts` -- add `gate-decision` to `RecordKind` / append shape (`sha256s` holds the checksum; store action on the entry). Keep append-only; no migration beyond kind support in the JSON payload. Reuse `setStatus`, `replaceSnapshot`, `reopen`, `enqueueLaunch` callers.
- `apps/runner/src/server.ts` -- register the three handlers. Reject: validate target↔critic `needs decision` and sha256, append, set both idle, push status events. Edit and rerun: refuse critic ids; validate config against plan schema; `replaceSnapshot` for that execution's config and optional critic checklist; launch like retry with cache skip and critic restart after new output; do not reset `spent`. Raise the bound: refuse target ids; validate integer ≥ 0; write critic bound on snapshot; same relaunch path. Reuse `enqueueLaunch`, `readSpent` / `spend`, `criticFor`, `launchTextRun` skip patterns — do not reuse `claimFailed` (failed-only).
- `apps/web/src/api.ts` -- mirror the three commands through `graphCommands`.
- `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` -- when `selectedGate` and aggregated status is `needs decision`, render the three-button cluster (not for `waiting for approval`). Tab/Enter like `.execution-retry`. On reject success set notice "Returned to idle." Gate width already uses `data-gate`; after idle, gate clears and inspector returns to 360px. Show linked target instruction + critic checklist/bound for command payloads without `commitConfig` on those gate edits. Seed from snapshot when `openRun` supplies it.
- Tests -- `apps/runner/src/graphs.test.ts` (matrix rows, siblings, spent retention, accept/checksum refusal), `apps/web/src/api.test.ts` (command table), `apps/web/src/canvas.test.ts` (cluster, no Accept, keyboard, notice, width). Do not weaken 1.10 critic tests.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- add the three commands, schemas, path helpers, and `gate-decision` record kind.
- [x] `apps/runner/src/runs.ts`, `apps/runner/src/server.ts` -- append gate decisions; implement reject idle transition; snapshot edit/raise; relaunch with spent kept and cache skipped.
- [x] `apps/web/src/api.ts`, `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` -- wire the needs-decision cluster, payloads, notice, and secondary styling.
- [x] `apps/runner/src/graphs.test.ts`, `apps/web/src/api.test.ts`, `apps/web/src/canvas.test.ts` -- cover every matrix row and the inspector AC.

**Acceptance Criteria:**
- Given a critic at `needs decision`, when the inspector opens, then Reject, Edit and rerun, and Raise the bound appear with the attention cluster border, Accept is absent, and Tab/Enter work on all three.
- Given Reject on a matching sha256, when the runner handles `decide`, then a `gate-decision` reject is appended, the pair is idle, the canvas says "Returned to idle.", and a sibling is unchanged.
- Given Edit and rerun or Raise the bound, when the command succeeds, then the snapshot updates as specified, the saved graph is unchanged, spent is not reset, and the target then critic run again with cache lookup skipped.

## Implementation Notes

- Runner validates edit-and-rerun config with `ajv` against the plan node's published schema.
- Reject notice uses `startNotice` with "Returned to idle."; gate drafts seed from `openRun` snapshot and update without `commitConfig`.

## Spec Change Log

## Review Triage Log

- **Decide/edit/raise reuse `invalid-graph` for bad JSON and body parse** (blind hunter, `server.ts` handlers) — `false`. Same envelope as `retryExecution`; changing only these commands would diverge from the existing run-command pattern.
- **`decideBodySchema` allows `accept`** (blind hunter, `graph.ts`) — `false`. Spec asks for reject|accept forward compat; this story refuses accept at needs decision and does not append.
- **Canvas never clicks Edit and rerun / Raise the bound** (blind hunter; verification-gap `canvas.test.ts`; pre-verified, disposition `patch`) — `medium`. Labels and Reject pass without wiring those two buttons. Route: `patch`.
- **Successful edit/raise leave `gateDraft` and critic at `needs decision`** (blind hunter `canvas.tsx`; edge-case hunter `server.ts` decide-after-edit) — `medium`. Admission queues the target but does not move the critic off `needs decision`, so decide can still idle the pair while relaunch runs, and the cluster stays clickable. Route: `patch`.
- **Gate `useEffect` rebuild can wipe in-progress edits** (blind hunter, `canvas.tsx`) — `low`, rejected. `selectedRunKey` only changes when the selected critic's run statuses change; everyday editing does not get mid-keystroke status churn, and a generation lock adds complexity.
- **Silent no-op when `sha256` or `bound` is missing** (blind hunter; edge-case hunter `admitReject`/`admitRaiseBound`) — `medium`. Buttons look active but return early with no notice. Route: `patch`.
- **Negative bound test runs after critic left needs decision** (blind hunter, `graphs.test.ts`) — `false`. `raiseTheBoundBodySchema` uses `nonnegative()`, so negatives are refused at parse regardless of status.
- **Optional `action` on every openRun record kind** (blind hunter, `openRunRecordSchema`) — `low`, rejected. Extra optional field is ignored on other kinds; tightening the schema is not a direct everyday fix.
- **Vision critic paths untested** (blind hunter) — `low`, rejected. Everyday product path is text; vision coverage would be a new fixture suite.
- **Runner `ajv` dependency missing from lockfile workspace entry** (blind hunter, `package-lock.json` `apps/runner`) — `medium`. `package.json` lists `ajv` but the lockfile workspace deps do not. Route: `patch`.
- **Cluster border hard-codes `#8A4B08`** (blind hunter, `styles.css`) — `false`. UX-DR10 / frozen AC require that attention border color.
- **Enter `onKeyDown` plus native button activation** (blind hunter, `canvas.tsx`) — `false`. Same pattern as `.execution-retry`; `pendingGate` guards double admission.
- **New Ajv instance per `configMatches`** (blind hunter, `server.ts`) — `low`, rejected. Caching compilers adds shared state for a rare edit path.
- **Concurrent reject can double-append** (edge-case hunter, `server.ts` decide) — `low`, rejected. One-operator product; an atomic claim API is new surface beyond a direct correction.
- **`openRun` failure hides decision controls with no notice** (edge-case hunter, `canvas.tsx` gate effect) — `medium`. Needs decision shows with no cluster when draft seed fails. Route: `patch`.
- **`openRun` never asserted with a `gate-decision` record** (verification-gap; pre-verified, disposition `patch`) — `medium`. Store append passes while Zod openRun parse of the new kind can still break. Route: `patch`.
- **edit-and-rerun invalid-config refusal untested** (verification-gap; pre-verified, disposition `patch`) — `medium`. Removing `configMatches` would still pass the happy path. Route: `patch`.

## Verification

**Commands:**
- `npm test` -- matrix, command-table, and canvas gate tests pass.
- `npm run typecheck` -- all workspaces pass.
