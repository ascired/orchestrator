---
title: 'Export lineage'
type: 'feature'
created: '2026-12-03'
status: 'done'
route: 'dispatch'
baseline_commit: '19c5a04918eda1f142b7892973e4b84bfef6f9f9'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Export copies each accepted checksum. A downstream node such as `game.pixel` is the file the operator wants, and an intermediate accept must not be written beside it or in its place.

**Approach:** A lineage starts at one accepted execution and follows data-edge successors of any node type. Export copies only each resolved lineage's terminal output. The match is read from the stored run, not from a live scheduler.

## Boundaries & Constraints

**Always:**
- A follower is any execution reachable by data edges from the accepted execution. Critics are not followers and are not copied files. The copied file is the terminal output. An intermediate output is not a separate file.
- No followers: the accepted execution is the terminal. Copy that accepted checksum as today.
- The lineage resolves when every follower has finished and each recorded input checksum is the accepted checksum or the previous follower's output checksum in that lineage. A follower that returns its input bytes unchanged still resolves; the copied checksum equals the accepted checksum.
- A follower may finish before the upstream accept. Its output is the deliverable when its recorded inputs match the checksum the operator accepts.
- A follower with its own critic resolves only after the operator accepts the checksum that critic passed. While that critic is judging, waiting for approval, or in needs decision, and while that checksum is rejected, that lineage contributes no file. Do not copy the upstream judged file in its place. Other resolved lineages in the same export still copy. Export does not hold the request open.
- Two followers of one accepted execution are two branches, two terminal files. A join (more than one inbound data edge, such as `game.pixel` with `atlas`) exports only when every input traces to an accepted checksum. One rejected, missing, or undecided input leaves that join out. Do not copy the accepted input's file in its place. Other resolved lineages still copy. An ineligible join is not an unresolved lineage.
- Portrait children stay separate. The follower of an accepted child is that child's lineage. A sibling emotion is not an input unless the graph joins them.
- Unresolved: a follower is queued, running, failed, or finished from a different input checksum that is not the rejected, missing, or undecided case above. Copy nothing. The target directory is unchanged, including files for other accepted artifacts. The operator is told nothing was copied.
- Reject does not delete follower blobs. That output stays stored and stays ineligible.
- Rerunning the judged node in the same run (edit-and-rerun, or retry that queues it again) requeues every downstream follower, including a join that takes the new artifact as one input, and those followers are judged again when they have a critic. The previous follower output is not the copied file for the new accept. The next export copies the downstream output computed from the new accepted checksum. Raise-the-bound does not rerun the judged node. A new Start is a new run.
- New `node-finished` and `cache-hit` records store the input checksums that produced that output, in input order. A follower whose latest finish has no stored input checksums is unresolved. That lineage fails closed until the follower finishes again and the new record stores its inputs. The whole export copies nothing.
- Manifest rows describe the terminal execution whose bytes were copied: sha256, media type, that execution's node type, and meta. One row per resolved lineage, in accept order, then plan-edge order for branches. Reuse the current merge: one file per distinct sha256, skip a hash file already in the directory, write `manifest.json` last, leave prior files in place on failure.
- Zero resolved lineages, and nothing unresolved, uses the current empty-accept-set failure: `export-failed`, `Nothing was copied.`, directory unchanged.
- Unresolved uses that same response and does not call merge.

**Never:**
- Do not copy an intermediate and its terminal. Do not treat a critic edge or `targetNodeId` as a data successor.
- Do not delete blobs, change accept or reject, allow a second edge into one port, or hold export until followers finish.
- Do not replace in-directory `.tmp` merge with a sibling temp directory. Do not infer a follower's inputs from the live scheduler map.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| No follower | Accepted text or image, no data-edge successor | One file named with the accepted sha256; manifest row for that execution | N/A |
| Pixel terminal | Accepted image; `game.pixel` finished; recorded input equals that sha256 | Copy the pixel sha256 only | N/A |
| Passthrough | Follower output bytes equal its input | One file; checksum equals the accepted checksum; manifest node type is the follower | N/A |
| Two branches | Two finished followers of one accept, inputs match | Two terminal files | N/A |
| Own critic waiting | Follower finished; its critic has not accepted that checksum | That lineage omitted; other resolved lineages copied | N/A |
| Join | Atlas pixel; one input rejected, missing, or undecided | Join omitted; other resolved lineages copied; blobs remain | N/A |
| Unresolved | A follower queued, running, failed, or finished from a different non-rejected input checksum | Directory unchanged, including other accepted artifacts | `export-failed`, `Nothing was copied.` |
| Rerun | Edit-and-rerun or retry queues the judged execution | Downstream followers queued; their previous output is not copied for the new accept | N/A |
| No stored inputs | Follower's latest finish has no input checksums | Treated as unresolved | `export-failed`, `Nothing was copied.`, directory unchanged |

</frozen-after-approval>

## Code Map

- `apps/runner/src/server.ts` — `collectAcceptedExportEntries` (2127) copies the accepted execution's own sha256. Export handler (680) returns `Nothing was copied.` on `export-failed`. `latestFinishedHash` (2262) and `latestGateDecision` (2287) are the offline output and decision lookups. `onCompleted` (1605) appends `node-finished` / `cache-hit` with output `sha256s` only; `inputHashesByNode` (1248, 1387) exists in memory and is not stored. `editAndRerun` (720) queues the target and its critic only.
- `apps/runner/src/runs.ts` — `RecordEntry` (21) and `append` (278) whitelist persisted body fields. Add optional input checksums here.
- `apps/runner/src/export.ts` — `mergeAcceptedExport` (33). Reuse. Do not change the in-directory temp, hash skip, or manifest write.
- `packages/core/src/execution-plan.ts` — plan `edges` (145–181). `sourceCount > 1 && targetCount === 1` is the join. Read only.
- `packages/pack-game/src/index.ts` — `game.pixel` `join` is `atlas` (133). One image in, one image out. Read only.
- `packages/contracts/src/graph.ts` — `refusedDataEdge` (710) still rejects a second edge into one port. Do not change.
- `apps/runner/src/graphs.test.ts` — export tests from `export registers command and error code` (~6388) lock the no-follower case. Extend them; do not retarget a lone accepted file at a follower that is not there.
- `apps/web/src/canvas.tsx` — already shows `Nothing was copied.` for `export-failed` (~1262). Do not change.

## Tasks & Acceptance

**Execution:**
- [x] `apps/runner/src/runs.ts` -- Persist and reload optional `inputSha256s` on `node-finished` and `cache-hit` -- export has to match inputs after the scheduler is gone
- [x] `apps/runner/src/server.ts` -- Record those input checksums on every such finish; select resolved lineage terminals in `collectAcceptedExportEntries`; requeue downstream followers when edit-and-rerun or retry queues the judged execution -- this is the copy rule and the rerun rule
- [x] `apps/runner/src/graphs.test.ts` -- Cover the matrix, including pixel terminal, passthrough, branches, own-critic omit, atlas join, unresolved abort, and rerun requeue -- the no-follower export tests stay the accepted-file contract

**Acceptance Criteria:**
- Given a stored run whose scheduler is not in memory, when export runs, then eligibility comes from records and plan edges.
- Given an accepted portrait child, when a sibling emotion is not joined to that child's follower, then that sibling is not an input of that lineage.

## Implementation Notes

## Spec Change Log

## Review Triage Log

- **BH1** `medium` rejected as false. A diamond that reaches one join twice cannot be saved: a second edge into one port is refused, and one portrait child has one edge to the atlas. Two accepted parents each emitting the join is one row per lineage, which the spec requires. `walkFollowers` in `server.ts`.
- **BH2** `medium`. `tracedChecksum` keeps a join input only when that execution's latest finish is the accepted hash. A newer unaccepted finish omits a join whose stored `inputSha256s` are the checksums the operator accepted. `server.ts` `tracedChecksum`.
- **BH3** `medium` rejected as false. Suppressing an accepted descendant implements "do not copy an intermediate and its terminal." If that ancestor walk omits the lineage, the spec already contributes no file. `server.ts` suppression loop.
- **BH4** `medium` rejected as false. `inputMismatch` omits when any slot is rejected, missing, or undecided. The spec leaves that join out and still copies other lineages. A foreign accepted slot does not promote the join to a whole-export abort. `server.ts` `inputMismatch`.
- **BH5** `medium` deferred. `raiseTheBound` already queues the judged execution and launches it again on the baseline, and this change does not requeue followers there. The frozen text says raise-the-bound does not rerun the judged node, which the existing handler and its test contradict. Pre-existing.
- **BH6** `low` rejected. `recordFailure` appends `node-finished` without `inputSha256s`. Export already aborts on `failed` before it reads those inputs, and a later success appends a new finish. Threading inputs through every failure call is more than a direct correction for a case operators do not hit on export.
- **BH7** `medium`. After gate decisions, every other execution whose latest hash is an accepted checksum becomes a lineage root and its descendants are walked. The spec starts a lineage at an accepted execution. `server.ts` `collectAcceptedExportEntries`.
- **BH8** `low` folded into the verification-gap rows below. The missing pins are real; this row adds no separate defect.
- **EC1** `high`. An accepted join with no data successors is copied in `walkLineage` without checking inbound sources, so a rejected, missing, or undecided input still ships the join file. `server.ts` `walkLineage`.
- **EC2** `medium` rejected as false. Two accepted sources of one join are two lineages. One manifest row per lineage is the spec, and merge still writes one file per checksum. `server.ts` `walkFollowers`.
- **EC3** `high`. A follower with its own critic is copied when `latestGateDecision` accepts that checksum on any execution. A passthrough of an already accepted checksum skips that follower's critic. `server.ts` `walkFollower`.
- **EC4** `high`. `tracedChecksum` uses the same checksum-wide accept, so a join input with its own critic stays eligible when only an upstream execution accepted those bytes. `server.ts` `tracedChecksum`.
- **EC5** `low` rejected. Follower requeue is skipped when `storedSnapshot` returns null. That is a snapshot that does not parse, and everyday runs have a plan. Adding a new error return is more than a direct correction.
- **EC6** `low` rejected. Same claim as BH6, same evidence.
- **EC7** `low` rejected. Same claim as EC5, same evidence.
- **EC8** `medium` rejected as false. Queued, running, retrying, and failed are unresolved in the spec. Stored execution status is the run record, not the live scheduler map. `server.ts` `walkFollower`.
- **VG1** `medium` pre-verified. Dropping `running` from `unresolvedActivity` still leaves the queued and failed export test green, and a running follower can publish the other lineage or an older finish. `graphs.test.ts`.
- **VG2** `medium` pre-verified. Emitting the current follower and skipping the rest still passes every export test, because each new graph is one edge deep. A longer chain would publish the intermediate. `graphs.test.ts`.
- **VG3** `medium` pre-verified. Stopping `requeueDataFollowers` after the direct successor still passes the one-edge rerun tests. A grandchild would stay on the previous output. `graphs.test.ts`.
- **VG4** `medium` pre-verified. Turning a missing finish or a non-accept decision into `unresolved` still passes the atlas reject test and the foreign-accept abort test. A missing, rejected, or undecided input would then withhold lineages that should copy. `graphs.test.ts`.
- **VG5** `medium` pre-verified. The pixel `cache-hit` test never reads `inputSha256s` or exports. Removing those checksums from the cache-hit record would still pass, and export would copy nothing. `graphs.test.ts`.
- **VG6** `medium` pre-verified. No connected export accepts both ends. Deleting suppression would still pass, and accepting the icon and the pixel would append the pixel row twice. `graphs.test.ts`.
- **VG7** `medium` pre-verified. No test has accepts whose lineages are all omitted. Merging an empty entry list would still pass the no-accept 400 and the unresolved 500 tests, and would write `manifest.json`. `graphs.test.ts`.

## Design Notes

Eligible versus unresolved follows the contract's own split. A rejected, missing, or undecided input, and a follower whose own critic has not accepted that checksum, omit that lineage only. A follower that is queued, running, failed, or finished from some other checksum aborts the whole export so a partial folder is not published. `game.pixel` is not special: any data-edge successor is a follower. The join the graph can express is the plan edge fan-in (`atlas`), not a second edge into one port.

Input checksums belong on the finish record because `RecordEntry` is the stored run. The in-memory map dies with the process. A finish with no stored inputs is unresolved, not inferred from the upstream's latest output.

## Verification

**Commands:**
- `npm test -w @orchestrator/runner` -- expected: export lineage tests pass, including existing no-follower export cases
- `npm run typecheck -w @orchestrator/runner` -- expected: exit 0
