---
title: 'Retry one failed node'
type: 'feature'
created: '2026-11-23'
status: 'done'
route: 'dispatch'
review_loop_iteration: 1
baseline_commit: 'dc1224bb3ca9156f6ceba3367a33a34500614bb4'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A failed execution leaves downstream work queued with no way to continue the run. Tai needs to retry it without losing completed siblings or changing the saved graph.

**Approach:** Add a retry command and failed-execution inspector action. Resume the frozen plan from persisted state, then schedule work made ready by the new output.

## Boundaries & Constraints

**Always:** `retry node` takes `{ executionId }` for an existing run. Only stored `failed` executions are eligible. Unknown runs/executions return `not-found`; other statuses return the standard error envelope without state, event, record, or provider changes. Success preserves the run and execution ids, graph, snapshot, critic statuses, and prior records. It calls the gateway again without cache lookup and appends the attempt's `node-started`, applicable `model-call`, and `node-finished` entries.

Retry only the requested split child. Reuse its snapshotted config and meta; never call `split` again or mint replacement ids. Unaffected executions keep their statuses. A failed retry remains retryable and leaves downstream work queued. A successful output starts only queued downstream executions, including a transitive chain; completed downstream work never reruns.

Recover completed upstream inputs from durable run data, including after a runner restart. Use the snapshot's text route, model, bible, exemplars, and local concurrency limit despite later route edits. A retry requested during active work must not exceed that limit.

If a completed upstream output cannot be rebuilt from its latest successful `node-finished` hash and verified blob bytes, finish the admitted attempt as failed. Append an empty `node-finished`, leave downstream queued, do not call the provider, and allow another retry.

The inspector shows **Run this Node again** only on a `failed` execution row. It is keyboard-focusable, Enter activates it, and it uses ink on surface-raised, a 1px line border, no accent fill, and minimum 24 by 24 CSS pixels. Retry updates the existing row and AD-9 parent status; completed siblings stay completed and no canvas nodes are added.

**Never:** No new run, graph edit, cache, critic judgment/retry, gate decision, export, SQLite table, or image type. Do not restart the graph, reset siblings, rewrite records, use live routes, add a status word, Tailwind, or a UI kit.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Recovery | Failed upstream, completed sibling, queued downstream | Fresh call; queued downstream chain follows; sibling unchanged | New attempt records append |
| Unverifiable input | Completed upstream blob missing or checksum fails | Admitted attempt finishes `failed`; downstream stays queued; no provider call | Empty `node-finished` appends; a later retry is accepted |
| Repeated failure | Provider fails again | Target `failed`; downstream queued; later retry allowed | Empty-output finish appends |
| Split recovery | `.0` failed; `.1` branch completed | Only `.0` and downstream `.0` run; critics untouched | Parent follows AD-9 |
| Ineligible | Unknown/malformed/non-failed request | No call, event, status change, or record | Unknown: 404 `not-found`; others: 400 envelope |
| Active local work | Retry during launch with snapshot limit 1 | Retry queues until a permit is available | No second permit pool |
| Settled stream | Retry after run settled | Client receives old buffer and new lifecycle events | Same run subscription |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts`, `index.ts` -- add strict retry schemas and `POST /runs/:runId/retry` with path helper. Reuse `executionIdSchema`; use `invalid-state` for non-failed retries.
- `packages/core/src/scheduler.ts` -- let `runTextNodes` accept optional initial statuses/output refs, defaulting to current Start behavior. Existing readiness, failed-upstream blocking, and permits then resume only eligible queued work.
- `apps/runner/src/runs.ts` -- atomically claim a `failed` execution and reopen settled runs for events. Preserve run-scoped keys and append-only records; no migration.
- `apps/runner/src/server.ts` -- add retry admission and a per-run launch tail that serializes initial/retry schedulers. An earlier launch must not settle the run once a later launch is queued. Reuse the frozen plan/routes; never re-plan. Seed each completed execution's latest successful output from its `node-finished` hash, verified blob bytes, plan meta/config kind, and canon flag. If the claimed execution still lacks a required completed input, finish it with the existing empty `node-finished` failure path and do not call the gateway. Preserve indexed edges and artifact meta.
- `apps/web/src/api.ts` -- add `retryExecution(runId, executionId)` through the shared command and error handling.
- `apps/web/src/canvas.tsx`, `styles.css` -- add the failed-row action, keep the pending guard until that row leaves `failed` or the request fails, and replace the settled subscription after admission. Reuse `applyStatus`, row order, aggregation, notices, secondary-button sizing, and focus styles.
- Tests -- extend `packages/core/src/run.test.ts`, `apps/runner/src/graphs.test.ts`, `apps/web/src/api.test.ts`, and `apps/web/src/canvas.test.ts` for every matrix row, including an unverifiable upstream blob. Also cover input recovery, record ordering, duplicate refusal, concurrency, SSE replay, keyboard activation, siblings, the pending guard after the POST returns, and a launch-tail case where the run stays unsettled while the retry call is in flight and an events stream opened during the first launch still receives the retry's `running` and `completed` events.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts`, `packages/core/src/scheduler.ts` -- add the command and resumable seed without changing Start semantics.
- [x] `apps/runner/src/runs.ts`, `apps/runner/src/server.ts` -- implement atomic admission, durable ref recovery, serialized snapshot launches, unverifiable-input failure, and retry SSE replay.
- [x] `apps/web/src/api.ts`, `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` -- wire the failed-row action with required styling and keyboard behavior.
- [x] `packages/core/src/run.test.ts`, `apps/runner/src/graphs.test.ts`, `apps/web/src/api.test.ts`, `apps/web/src/canvas.test.ts` -- cover the matrix, no re-split, repeated retries, restart recovery, and prior regressions.

**Acceptance Criteria:**
- Given Story 1.8's failed split child, when `.0` retries successfully, then the same run records a fresh model call, `.0` and downstream `.0` complete, and `.1`, its downstream, and critic clones retain their statuses and history.
- Given a retry that fails again, when the run is read, then only that attempt's entries were appended, downstream remains queued, and another retry is accepted.
- Given a non-failed execution or duplicate concurrent request, when retry is submitted, then it is refused without a model call or record append.
- Given a completed upstream whose blob is missing or fails checksum, when its failed downstream is retried, then that attempt appends an empty `node-finished`, the execution is `failed`, downstream stays queued, the provider is not called, and another retry is accepted.
- Given failed and completed child rows, when Tai clicks or presses Enter on the failed row's button, then only that execution is submitted and events update the existing rows and parent aggregation.

## Implementation Notes

## Spec Change Log

- Trigger: review found an admitted retry stuck `queued` when a completed upstream blob could not be verified. The human chose to finish that attempt as failed.
- Amended: frozen recovery rule and matrix row; runner code map fails the claimed execution instead of leaving it queued; canvas guard stays until the row leaves `failed`; tests lock the unverifiable blob and the launch-tail settle.
- Avoids: a 200 retry that never runs and cannot be submitted again.
- KEEP: atomic `failed`→`queued` claim, frozen snapshot routes, serialized launch tail, split-child ids, and empty `node-finished` records on failure.

## Review Triage Log

- **Unverifiable completed output leaves the admitted retry queued** (blind hunter; edge-case hunter `apps/runner/src/server.ts` `completedOutputs`) — `high`. If the latest `node-finished` hash is missing, `blobs.read` throws, the kind is not text, or the rebuilt ref fails parsing, that completed execution is omitted. `ready` then withholds every dependent. Admission has already changed the target from `failed` to `queued`, the launch settles, and a later retry is `invalid-state`. Route: `intent_gap`. The frozen recovery rule does not choose among failing the attempt, refusing before admission, or leaving the row queued.
- **A stored `running` row is not started by a later launch** (blind hunter; edge-case hunter `apps/runner/src/server.ts` initial statuses) — `false`. The next launch reads statuses only after the previous scheduler returns, and that scheduler writes `completed` or `failed` before it returns. A `running` row remains only if the process dies or `onRunning` throws after `setStatus`, which already stuck that row.
- **Claim, a following 404, or a rejected launch sticks the row at `queued`** (blind hunter, `apps/runner/src/server.ts` retry handler and `enqueueLaunch`) — `false`. `claimFailed` returning `claimed` means the row `executions()` reads was updated, so the following 404 is unreachable. A stored run has a snapshot plan and routes, so launch does not reject before the scheduler. `execute` failures call `onFailed` and set `failed`. Claim-before-launch is the specified admission order.
- **Restart drops the event buffer and does not resume a crashed admission** (blind hunter, `apps/runner/src/runs.ts` live map) — `low`, rejected. After a process restart the in-memory buffer is empty and a `queued` row left by a crash is not scanned. Everyday use does not hit this, and the fix is a durable event log plus a startup scanner. The frozen restart rule is input recovery, which reads the snapshot and records.
- **A missing bible or exemplar row still calls the model** (blind hunter, `apps/runner/src/server.ts` `launchTextRun`) — `low`, rejected. A deleted bible or exemplar blob becomes a null canon flag and a shorter prompt. Everyday use does not delete those blobs, and the fix is a new failure policy rather than a direct correction.
- **The pending-retry guard clears while the row still says failed** (blind hunter; edge-case hunter `apps/web/src/canvas.tsx` `admitRetry`) — `medium`. `retryExecution` returns at admission, `subscribeRun` applies events later, and `finally` drops the guard immediately. A second click in that window gets `invalid-state` and replaces the notice, or starts another attempt if the first already failed. Route: `patch`, not applied — moot once the intent gap is resolved and the code is re-derived.
- **Reload has no failed row and no retry button** (blind hunter, `apps/web/src/canvas.tsx` `nodeRuns`) — `medium`. Rows come only from the live event stream. Route: `defer`, not applied. The canvas already discarded run rows on reload before this story.
- **Focus is not moved when the retry button unmounts** (blind hunter, `apps/web/src/canvas.tsx`) — `false`. The button is removed because the row is no longer failed, which is the specified visibility rule. The spec does not name a next focus target.
- **A non-request retry failure says the graph could not be saved** (blind hunter, `apps/web/src/canvas.tsx` `noticeFrom`) — `low`. A failed fetch is not a `GraphRequestError`, so the shared fallback sentence is the save sentence. Route: `patch`, not applied — moot on this loopback.
- **Sprint status and the untracked 1.10 spec disagree with this spec** (blind hunter, sprint file) — `false`. Story 1.9 is `in-progress` because review sync has not run. `spec-1-10-judge-with-a-checklist-until-the-bound.md` was already untracked and is not this change.
- **The launch-tail settle guard is untested** (verification-gap, `apps/runner/src/server.ts` `enqueueLaunch`; pre-verified, filed disposition `patch`) — `medium`. Removing `launchTails.get(runId) === current` would still pass the overlap and replay tests. An events stream opened during the first launch could then close before the retry's `running` and `completed` events. Route: `patch`, not applied — moot on this loopback.

Grouped: the unverifiable-output findings are one `high` `intent_gap`. No other group is processed.

Second pass:

- **Pending guard stays set when a burst ends on `failed`** (blind hunter; edge-case hunter `apps/web/src/canvas.tsx` `applyStatus`; verification-gap canvas guard, pre-verified, disposition `patch`) — `high`. `readStatus` applies every frame in one chunk. Each frame bumps one canvas-wide epoch, and the only microtask that runs clears the guard only if the latest status is not `failed`. An unverifiable retry replays `queued` then `failed`, so the button stays up and further clicks do nothing. A later event for another row cancels the clear for this one. Route: `patch`.
- **Start during an in-flight retry replaces the new run's stream** (blind hunter; edge-case hunter `apps/web/src/canvas.tsx` `admitRetry`) — `medium`. After the POST, the code always aborts `stopRun` and subscribes to the captured run id. If Start has already moved `activeRunId`, that tears down the new run's stream. Route: `patch`.
- **A successful retry leaves the previous notice up** (blind hunter, `apps/web/src/canvas.tsx` `admitRetry`) — `low`. The success path never calls `setNotice(null)`. Route: `patch`.
- **A settled retry's new event stream is not held open in a test** (verification-gap, `apps/runner/src/runs.ts` `reopen`; pre-verified, disposition `patch`) — `medium`. Deleting `reopen` still passes the replay test, because that test reads events after the retry has settled. The canvas opens the stream after the POST, while the call is in flight. Route: `patch`.
- **Snapshot concurrency after a live route edit is not observed** (verification-gap, `apps/runner/src/server.ts` `localLimit`; pre-verified, disposition `patch`) — `medium`. The chain and overlap tests cannot see two downstream calls overlap. Reading the live limit would still pass them. Route: `patch`.
- **A dropped status stream freezes the inspector** (blind hunter; edge-case hunter `apps/web/src/canvas.tsx`) — `low`, rejected. `readStatus` returns without a notice, and the old subscription is already aborted. Everyday use does not drop the stream in that window, and the fix is stream-error handling rather than a direct correction.
- **Claim, a thrown listener, or a corrupt snapshot can leave `queued`** (blind hunter, `apps/runner/src/server.ts`) — `low`, rejected. A crash after claim, or `JSON.parse` throwing on a corrupt snapshot, leaves the row unretryable. Everyday use does not hit this, and the fix is a startup scan plus a try/catch around the snapshot read.
- **`invalid-graph` on a malformed retry body** (blind hunter, retry handler) — `false`. Malformed bodies use the existing 400 `invalid-graph` envelope. `invalid-state` is for a stored row that is not `failed`.
- **Restart recovery is untested because `middle` returns 500** (blind hunter, restart test) — `false`. The retry call's content includes `OUT:upstream`, `BIBLE-TEXT`, and `EXEMPLAR-TEXT` on a new process, using the frozen URL and model.
- **Button focus, shared name, and live region** (blind hunter, canvas button) — `false` for focus, carried: the spec removes the button when the row leaves `failed` and does not name a next target. The label `Run this Node again` is the specified name. No live region is required.
- **Non-request errors say the graph could not be saved** — `low`, carried. The shared `noticeFrom` fallback is unchanged.
- **A missing bible or exemplar still calls the model** — `low`, carried. A deleted pin is still omitted and the call proceeds.
- **Reload has no failed row** — `medium`, carried. `nodeRuns` still comes only from the live stream.
- **A stored `running` row is not resumed** — `false`, carried. A finished launch does not leave `running`; a crash leftover stays `running`.
- **Sprint status is `in-progress` while the spec is `in-review`** — `false`, carried. Review sync has not run.

Grouped for patch: the guard findings are one `high` defect; Start-during-retry, the stale notice, the settled-stream test, and the snapshot-concurrency test are separate patches. Carried rows are not patched again.

## Design Notes

Admission atomically changes `failed` to `queued`, rejecting duplicates and emitting a lifecycle event. Each serialized launch reads persisted statuses when it begins, preventing stale restoration. If that launch cannot seed a completed input the claimed execution needs, finish the claimed execution with the empty `node-finished` failure before settle. Reopen the run before publishing events. A client whose settled stream closed resubscribes for buffered history; retry keeps `activeRunId` and `nodeRuns`.

## Verification

**Commands:**
- `npm test` -- all workspaces pass, including runner API retry flows and canvas interactions.
- `npm run typecheck` -- all workspaces pass.
