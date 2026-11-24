---
title: 'Judge with a checklist until the bound'
type: 'feature'
created: '2026-11-24'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'ec488121e49c98692185c3377f1679b7dd73b5ff'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A finished text node never reaches its critic, so Tai never sees a checklist judgment or a stop when the bound is spent.

**Approach:** When a target publishes output, the kernel runs that critic up to the snapshot bound. A pass waits for approval. Exhaustion stops the pair. This story does not cache, accept, reject, edit, or raise the bound.

## Boundaries & Constraints

**Always:** Start the critic whose `targetNodeId` is that execution when the target first publishes output in this launch. The bound is the snapshot integer ≥ 0 and counts re-executions after the first attempt, one counter per critic. Spend one only when a miss or a model/network failure is followed by another attempt. Text critics call tier `text` with text refs and text exemplars; vision critics call tier `vision` with PNG refs and PNG exemplars. Neither calls `image`. The kernel parses the one returned text ref as `{ itemId, result, reason }[]`. The critic is `validating` during the call.

Store one row per snapshot item, in order, and do not rewrite it. Unknown item ids are ignored. An omitted item, or `missed` with a blank reason, is `missed` / `no judgment recorded`. `met` stores a null reason. Unparseable text and any other result store no row. Sha256s are the target refs. A miss sends one text part per `{ itemId, reason }`; an empty list sends none. Re-execution skips cache. Hold queued downstream until that pair reaches `waiting for approval` or `needs decision`, then start it once on the latest output. No output, or a `failed` target, leaves that downstream unstarted. A sibling chain is not held. A split clone judges only its child's refs. `retry node` does not start the critic. Persist `spent` on the snapshot. The critic `model-call` records tier, route, cost, and tokens, and omits the prompt.

`validating` and `retrying` are `#0E6B56` text on `#FFFFFF` with no accent fill. `waiting for approval` and `needs decision` are `#8A4B08` on `#FFFFFF`; the selected inspector is then 50% wide and lists `itemId`, `result`, and `reason`. The polite live region announces the status and a non-null delta without moving focus. A later null delta clears the old reason. The canvas does not show "checklist passed".

**Never:** No cache, gate control, `game.icon`, new status word, SQLite table, status-event field, Tailwind, or UI kit. Graph save, edge rules, queued Start, retry admission, and AD-9 precedence stay as they are.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Pass | All items `met` | `waiting for approval`; target `completed`; one result; delta null; calls stop | N/A |
| Miss with room | A miss below the bound | Rows stored; delta is the first miss reason; critic and target `retrying`, then target `running` | Same counter continues |
| Exhausted | Miss or counted failure at the bound | `needs decision`; calls stop; target `completed` only with refs | No gate controls or invented rows |
| Counted failure with room | Provider, network, or bad JSON below the bound | No new rows; target reruns with an empty miss list | Empty `node-finished` when the target has no ref |
| Outside the bound | Missing blob, unset route, context mismatch, missing credential | That execution `failed`; spent unchanged | No row and no rerun |
| Downstream | Pair stops, or the target is `failed` | Queued downstream starts once on the latest ref | No ref leaves it unstarted; a sibling chain is not held |
| Split, vision, retry | Clone `.0`, a test PNG, or `retry node` | `.0` and vision follow these rules; vision uses tier `vision` | `.1` and `retry node` leave the critic unchanged |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` -- delta is a non-empty string or null; add `checklist-result` rows; `misses` is `{ itemId, reason }[]`; the gateway tier allows `vision`.
- `packages/core/src/scheduler.ts` -- start `retrying` on the queued ready/permit path, then report `running`. Keep downstream queued while its upstream pair owes a call.
- `packages/core/src/gateway.ts` -- keep the text call. Vision uses the vision route, checks the bible and PNG exemplars, sends PNG parts as images, and stores one text blob.
- `packages/pack-game/src/index.ts` -- `runGameText` adds one text part per miss and none when empty.
- `apps/runner/src/server.ts`, `apps/runner/src/runs.ts` -- judge `config.targetNodeId` after permits are released; store rows in the record JSON; write `spent` on the snapshot; stay unsettled while a pair owes a call.
- `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` -- keep delta in `applyStatus`; color the status words; widen `.inspector` to 50% for the two gate statuses; list the matching `openRun` rows; announce from `.node-live`.
- Tests -- `packages/core/src/run.test.ts`, `packages/pack-game/src/index.test.ts`, `apps/runner/src/graphs.test.ts`, `apps/web/src/api.test.ts`, `apps/web/src/canvas.test.ts`.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- extend delta, checklist records, misses, and the vision tier.
- [x] `packages/core/src/scheduler.ts`, `packages/core/src/gateway.ts`, `packages/pack-game/src/index.ts` -- start `retrying` work, call vision, and attach miss parts.
- [x] `apps/runner/src/runs.ts`, `apps/runner/src/server.ts` -- run the bound loop, then release queued downstream once on the latest output.
- [x] `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` -- show the critic words, delta, half-width inspector, and rows.
- [x] `packages/core/src/run.test.ts`, `packages/pack-game/src/index.test.ts`, `apps/runner/src/graphs.test.ts`, `apps/web/src/api.test.ts`, `apps/web/src/canvas.test.ts` -- cover every matrix row.

**Acceptance Criteria:**
- Given the selected critic is `waiting for approval` or `needs decision`, when the inspector renders, then it is 50% wide, lists each stored row, and the polite live region announces the note without moving focus.

## Implementation Notes

- A critic failure outside the bound keeps downstream held. The pair releases it only at `waiting for approval` or `needs decision`.

## Spec Change Log

## Review Triage Log

- **Checklist text is absent from the critic request** (blind hunter, `judgeTarget` parts) — `false`. The frozen call is the target refs plus that tier's exemplars. The request is built that way, and the inspector lists `itemId`, `result`, and `reason`.
- **A later launch drops the downstream hold** (blind hunter; edge-case hunter `launchTextRun` `holding`) — `low`, rejected. A text critic shares the route that already succeeded, so it does not end `failed` with a completed target in everyday use. The product registers no image node. The fix is a cross-launch hold.
- **The critic call overlaps the next local text call** (blind hunter, `scheduler.ts` `finish`) — `medium`. `kick()` runs after the permit is returned and before `await afterPermit`, so a limit of 1 starts another local call while `judgeTarget` is in flight. Route: `patch`.
- **A stored test PNG is later read as text** (blind hunter; edge-case hunter `writeBytes` and `recoveredOutput`) — `low`, rejected. `read` defaults a non-exemplar blob to text, and recovery drops it. No registered node publishes an image, and the fix is a new media-type recovery path.
- **Every image output is one hardcoded PNG** (blind hunter, `execute`) — `low`, rejected. The story's vision target is a test PNG, and `game.icon` stays unregistered. Everyday use has no image node.
- **Opening a PNG is decoded as UTF-8** (blind hunter; edge-case hunter `openArtifact`) — `low`, rejected. The canvas has no product image artifact to open, and the fix is an image view.
- **The gate panel stays 360px on a narrow shell** (blind hunter, `.inspector`) — `low`, rejected. `flex-basis: 50%` exceeds the 360px minimum at ordinary desktop widths. The wrap appears when the shell is under about 720px, and the fix retunes the shell flex rules.
- **A split card can list the other clone's rows** (blind hunter; edge-case hunter `canvas.tsx` checklist effect) — `medium`. The gate keeps the last `checklist-result` among every execution of the node, while the card status is the aggregate. Route: `patch`.
- **A blank checklist id waits for approval** (blind hunter; edge-case hunter `checklistOf`) — `low`, rejected. The inspector mints a UUID for each new item. An empty id requires a hand-built graph, and the fix adds a new validation branch.
- **A non-string miss reason, a duplicate id, or a bad stored row is normalized** (blind hunter; edge-case hunter duplicate React keys) — `low`, rejected. A non-string reason is stored as `no judgment recorded`, matching a blank reason. The editor's ids are unique. Everyday use does not hand-write duplicate ids.
- **A throw in `afterPermit` is an unhandled rejection** (blind hunter, `finish`) — `low`, rejected. The judgment path catches gateway errors. A throw is a database failure, and the fix is a new failure policy.
- **Vision route-unset says the text route is unset, and a non-string vision reply is a counted failure** (blind hunter, `gateway.ts`) — `false`. The run does not show that sentence. A reply that is not one text string is the specified model failure.
- **`encodeBase64` grows with the square of the PNG** (blind hunter, `gateway.ts`) — `low`, rejected. The vision target in this story is the 1×1 test PNG. No product image is sent.
- **Vision parts are not pinned to the target and exemplar bytes** (verification-gap, `graphs.test.ts` vision run; pre-verified, disposition `patch`) — `medium`. Dropping either part still satisfies `every` image part. Route: `patch`.
- **A passed critic never opens the gate in a test** (verification-gap, `canvas.test.ts`; pre-verified, disposition `patch`) — `medium`. Removing `waiting for approval` from `selectedGate` still passes. Route: `patch`.
- **A critic HTTP failure below the bound is untested** (verification-gap, `judgeTarget`; pre-verified, disposition `patch`) — `medium`. Sending that arm to `recordFailure` still passes. Route: `patch`.
- **Unparseable critic text at the bound is untested** (verification-gap, `countedCritic`; pre-verified, disposition `patch`) — `medium`. Always requeueing would still pass the below-bound test. Route: `patch`.
- **An omitted checklist item's stored row is untested** (verification-gap, `judgmentRows`; pre-verified, disposition `patch`) — `medium`. Skipping the default fill still passes the tests that read rows. Route: `patch`.
- **A known item with another result is untested** (verification-gap, `judgmentRows`; pre-verified, disposition `patch`) — `medium`. Treating it as a miss would still pass. Route: `patch`.

## Verification

**Commands:**
- `npm test` -- matrix, canvas critic states, and retry tests pass.
- `npm run typecheck` -- all workspaces pass.
