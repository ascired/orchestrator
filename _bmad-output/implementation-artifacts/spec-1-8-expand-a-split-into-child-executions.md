---
title: 'Expand a split into child executions'
type: 'feature'
created: '2026-11-22'
baseline_commit: 'e562ccebb2b8ea257c0ee0036621efb8f29483da'
status: 'done'
route: 'dispatch'
review_loop_iteration: 1
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A node declaring several results still has one execution, preventing independently tracked portrait emotions.

**Approach:** Expand registered splits into an immutable per-run execution plan. Preserve the saved graph, track children separately, and aggregate their statuses for presentation.

## Boundaries & Constraints

**Always:** A type may supply `split(config)` returning `{ config, meta }[]`. Configs must satisfy its published schema and meta values must be strings. Empty/malformed results, non-string meta, or invalid configs refuse Start as `invalid-graph` before minting a run id or row. `game.text` has no split; `game.icon`, `game.portrait`, and `game.pixel` stay unregistered. Only tests register the two-result fixture.

Child ids are `{parentGraphNodeId}.{zeroBasedIndex}`; split generators have no bare parent execution. Incoming edges reach every child. A downstream `game.text` runs once per child as `{downstreamGraphNodeId}.{sameIndex}`, receiving only that child's output ref. Child configs come from the split result. Copy child meta strings onto its output ref unchanged alongside `kind` and `canonChecked`, without reading their keys.

Clone a critic targeting the parent once per child as `{criticGraphNodeId}.{index}`, preserving checklist and bound and omitting the bare parent execution. Record and announce clones `idle`; never call their models here. Unsplit nodes retain UUID execution ids. Snapshot the original document and expanded plan; never save child nodes or edges.

Events retain the parent `graphNodeId` and child `executionId`, including initial idle critic events. Draw original canvas nodes once. Aggregate several child statuses by first match: `failed`, `needs decision`, `waiting for approval`, `retrying`, `validating`, `running`, `queued`, `cached`, `completed`, `idle`. The inspector lists every execution id, its own status, and its artifact control. Preserve unsplit artifact/token behavior.

Add `open run` as `GET /runs/:runId`, returning the frozen snapshot, graph-node statuses using that aggregation, execution statuses, and ordered records. Unknown runs are `not-found`. SSE remains the live mechanism.

**Never:** No Character, World, or Emotion entities, folder batch, or `ArtifactRef[]` port. No product split type, critic judgment, retry, cache, export, run-list screen, worker call, Tailwind, or UI kit. Do not register image types, change gateway routing, or compute statuses outside the shared aggregation rule.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Split start | Two valid test entries | `.0`/`.1` use child configs; saved graph and parent event id unchanged | Invalid result/config/meta: `invalid-graph`, no run id/row |
| Fan-out | Input/output edges and downstream text | Children share upstream input; each downstream child gets only its counterpart's output | One failed child blocks only its downstream counterpart; siblings stay completed |
| Critic clone | Critic targets split parent | Two idle clones retain checklist/bound, with no model call | Existing critic Start validation runs first |
| Presentation | Different child statuses | One parent shows AD-9 winner; inspector lists each execution status/artifact | No child canvas nodes |
| Open run | Finished split run or unknown id | Snapshot, aggregate and execution statuses, ordered records | Unknown id: `not-found` |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` -- allow dotted execution ids, string catch-all artifact meta, shared AD-9 aggregation, and typed `openRun` command/response/path. Export from `index.ts`.
- `packages/core/src/registry.ts` -- add optional `split` to `NodeTypeDefinition`; preserve it through registration. Keep kernel registrations unchanged.
- `packages/core/package.json` -- add the Ajv draft 2020-12 validator used for published split config schemas; update the lockfile through npm.
- `packages/core/src/scheduler.ts` -- schedule expanded execution ids and cloned edges rather than assuming canvas node ids or one output per canvas node. Reuse existing permits and failure behavior.
- `packages/core/src/execution-plan.ts` -- new pure expansion plan: call split once, require JSON-compatible plain-object results, validate the exact returned configs with Ajv against the complete published schema, create child configs/meta, propagate indexed fan-out transitively, and clone critics. Broadcast only a single execution; zip equal non-one cardinalities; refuse unequal non-one cardinalities before run creation. Export from `core/src/index.ts`; do not import the game pack.
- `packages/pack-game/src/index.ts` -- extend the registrar typing only; do not add split to `game.text` or register other product types.
- `apps/runner/src/server.ts` -- build the plan before minting a run, execute child configs, merge child meta, emit parent/child ids, and serve `openRun`. Use `extraPack` only for test fixtures. Scope status updates by run id.
- `apps/runner/src/runs.ts` -- atomically migrate `executions` to `PRIMARY KEY (run_id, id)` without losing old rows, and scope updates by run id so deterministic child ids can repeat across runs. Expose ordered open-run data.
- `apps/runner/src/graphs.test.ts` -- add the test-only split type and cover the full matrix, repeated split runs, old-schema migration, transactional recovery, complete-schema refusal, non-JSON results, multi-hop fan-out, incompatible cardinalities, snapshot immutability, meta, records, and open-run aggregation.
- `apps/web/src/api.ts` -- add `openRun` through the shared command table; existing SSE parsing must accept child ids.
- `apps/web/src/canvas.tsx` -- key live runs by execution id, clear prior executions on a successful Start, aggregate per parent, and render stable per-execution inspector rows without adding flow nodes. Ignore stale asynchronous artifact reads.
- `apps/web/src/canvas.test.ts` -- cover every adjacent AD-9 precedence pair, competing active statuses, consecutive runs, stable child ordering, stale artifact reads, unchanged parent count, and unsplit regressions.

## Tasks & Acceptance

**Execution:**
- [x] Contracts and registry -- add split/execution-plan types, dotted ids, open-run schema, and shared aggregation
- [x] Core plan and scheduler -- validate and expand transitively, reject incompatible cardinalities, and preserve concurrency and sibling completion
- [x] Runner store and server -- atomically migrate to run-scoped execution keys, refuse invalid splits before creation, execute children, and implement open run
- [x] Web API and canvas -- isolate consecutive runs, aggregate parent status, and show stable per-execution rows with race-safe artifact controls
- [x] Runner/core/web tests -- exercise every matrix row, review regression, and existing unsplit behavior

**Acceptance Criteria:**
- Given a test-only type splits into two results with an upstream edge, downstream text node, and targeted critic, when Start completes, then both generator children and both indexed downstream children receive only their own refs, both critic clones stay idle, and output meta is unchanged.
- Given those children hold different statuses, when the canvas and open-run response are read, then both report the same AD-9 parent status and every execution status while the saved graph remains unchanged.

## Implementation Notes

- `createExecutionPlan` is a pure expansion pass: it calls each registered split once, validates JSON-compatible results and exact child configs with Ajv draft 2020-12, propagates indexed execution ids and edges (including a single-child fan-out), and creates idle critic clones without model calls. The existing generic scheduler already operates on execution ids and supplied edges, so it remains unchanged.
- The runner snapshots both the original graph and expanded plan, merges child meta into output refs, and stores executions under a transactionally migrated `PRIMARY KEY (run_id, id)`. `GET /runs/:runId` returns ordered records and parent statuses computed with the same shared AD-9 aggregator used by the canvas.
- The canvas retains only original graph nodes, keys run state by execution id, preserves first-seen inspector order and artifact/token selection, resets state on successful consecutive Starts, and ignores stale run events and artifact reads.

## Spec Change Log

- Review loop 1: Triggered by B1, B4/E1, B5/E3, and B6. Amended the Code Map and Design Notes to require run-scoped persistence, complete draft 2020-12 config validation, transitive indexed expansion, and explicit refusal of unequal non-one edge cardinalities. This avoids second-run primary-key collisions, schema-breaking children, downstream sibling fan-in, and silently dropped edges. KEEP the single validated split call, original graph snapshot, child config/meta propagation, idle critic clones with no model call, shared AD-9 aggregator, ordered open-run records, and existing unsplit behavior. Re-derivation must also resolve patch groups G2, G3, G7, G8, G9, G10, and G11 from the Review Triage Log.

## Review Triage Log

| ID | Source finding | Verdict | Evidence and route |
|----|----------------|---------|--------------------|
| B1 | Blind: deterministic child ids collide on a second split run | high | `executions.id` is globally primary-keyed while child ids repeat for every run; the second insert is refused. Group G1: `bad_spec`. |
| B2 | Blind: prior canvas runs contaminate later aggregation and inspector rows | high | `startGraph` never clears or scopes `nodeRuns`; old UUID executions remain and a stale failure wins AD-9. Group G2: `patch`. |
| B3 | Blind: execution-table migration is not atomic | medium | Create/copy/drop/rename are separate autocommit statements, so interruption can orphan or lose rows. Group G3: `patch`. |
| B4 | Blind: split configs receive only partial JSON Schema validation | high | The custom validator ignores published constraints such as `minLength`, `maximum`, unions, and `$ref`, allowing schema-breaking children. Group G4: `bad_spec`. |
| B5 | Blind: fan-out stops after one downstream hop | medium | `expandCount` checks only direct split sources; a second downstream node receives all indexed outputs in one execution. Group G5: `bad_spec`. |
| B6 | Blind: unequal expanded cardinalities silently drop edges | medium | `Math.min` truncates pairings and can leave required-input children queued forever. Refuse incompatible indexed plans. Group G6: `bad_spec`. |
| B7 | Blind: split children ignore `isRunnable` and execute unsupported types | false | The only permitted split is the test text fixture, which must be queued and executed through the text path despite its fixture type id; product split types are explicitly unregistered. No group. |
| B8 | Blind: event recency reorders inspector rows and changes card artifact/tokens | low | `seq` is replaced on every event, so row order and the selected latest run change during routine updates. Group G7: `patch`. |
| B9 | Blind: competing artifact reads can display an earlier selection | medium | Reads have no request identity; a slower earlier read overwrites the later choice because `OpenArtifact` tracks only the shared node id. Group G8: `patch`. |
| B10 | Blind: open-run snapshot and records are weakly typed | low | Consumers would need casts, but there is no production open-run UI consumer and adding detailed public schemas is not a direct correction. Rejected as unlikely everyday harm with a non-trivial fix. |
| B11 | Blind: verification evidence and regression coverage are incomplete | low | The Verification section still says expected rather than recording the passing runs; named missing cases are tracked in their own groups. Group G9: `patch`. |
| E1 | Edge: minLength, maximum, minItems, and unions bypass config refusal | high | Same validator branch as B4 confirms invalid children can create runs. Group G4: `bad_spec`. |
| E2 | Edge: Date/class instances bypass malformed-result refusal | medium | `isPlainObject` accepts any non-array object; a Date with no enumerable keys passes and is later serialized into a different value. Group G10: `patch`. |
| E3 | Edge: chained downstream nodes fan sibling outputs together | medium | Same direct-only expansion branch as B5. Group G5: `bad_spec`. |
| E4 | Edge: interrupted migration can hide or orphan migrated rows | medium | Same non-atomic rebuild as B3. Group G3: `patch`. |
| E5 | Edge: a second canvas run retains stale execution keys | high | Same missing reset as B2. Group G2: `patch`. |
| V1 | Verification-gap: no consecutive-run canvas test; stale failure survives a completed rerun | high | Pre-verified by the layer's caller and test search; the existing tests mount one run per view. Group G2: `patch`. |
| V2 | Verification-gap: tests do not distinguish competing active AD-9 statuses | low | Pre-verified: current cases pair active statuses with completed/idle or use the same aggregator as the assertion, so adjacent-order regressions escape. Group G11: `patch`. |
| B12 | Blind: retained split result objects can be mutated after validation | high | `checked` retains callback-owned objects while later split callbacks still run, so shared or retained results can change the live plan after validation. Group G12 with E7: `patch`. |
| B13 | Blind: child meta named `kind` or `canonChecked` is overwritten | false | The frozen contract requires runner-owned `kind` and `canonChecked` alongside child meta without reading meta keys. Keeping those authoritative after the spread is the only key-agnostic behavior; arbitrary other child meta is unchanged. Rejected with E9. |
| B14 | Blind: the parent card selects a first-seen child with no artifact while a sibling has one | low | This can leave the parent artifact summary blank during partial completion, but every completed child remains available in the inspector and no parent artifact-selection rule is required. Rejected: a new selection policy is more than a direct correction for a negligible presentation issue. |
| B15 | Blind: open-run snapshot uses `z.unknown()` and requires consumer casts | low | Carried B10: the snapshot schema is unchanged, there is no production open-run UI consumer, and detailed public plan/snapshot schemas remain a non-direct addition. Rejected on the existing verdict. |
| B16 | Blind: open-run record hashes accept arbitrary strings | low | `openRunRecordSchema.sha256s` uses `z.string()` instead of the existing `sha256Hex`, so malformed successful responses can pass validation. Group G13 with B22: `patch`. |
| B17 | Blind: corrupt persisted open-run data produces an unstructured failure | low | The throw is reachable only with corrupted or incompatible internal storage; no ordinary API input can produce it. Rejected because defining a new controlled error contract is not a direct correction for this unlikely developer-only condition. |
| B18 | Blind: initial status publication repeatedly scans the execution array | medium | `executions.find` inside the plan loop makes Start quadratic for large valid fan-outs. Group G14: `patch`. |
| B19 | Blind: canvas render repeatedly scans all executions per node | medium | Each status event can trigger per-node full scans, including a second scan for the selected node, producing quadratic work for large fan-outs. Group G15: `patch`. |
| B20 | Blind: split-to-split and mixed broadcast/zip diamonds lack direct coverage | low | Test search found equal-input and transitive linear cases but no second split or diamond; the current plan logic supports both, leaving regression exposure only. Group G16: `patch`. |
| B21 | Blind: migration coverage uses one in-memory old row | low | The atomic rollback and repeat-id paths pass, but multi-row order and file-backed reopen are unverified. Group G17: `patch`. |
| B22 | Blind: open-run client tests omit malformed successful responses | low | The existing test covers success and 404 but not invalid execution ids or malformed record hashes; those are the validated boundary covered by G13. Snapshot detail remains rejected under B10/B15. Group G13: `patch`. |
| E6 | Edge: two split types sharing a schema `$id` are refused | medium | One Ajv instance compiles every schema, so Ajv treats a second identical `$id` as a duplicate even though each type owns an independent schema. Group G18: `patch`. |
| E7 | Edge: a later split can mutate an earlier returned config | high | Same retained-object branch as B12; cloning each checked result before the next callback removes the mutation window. Group G12: `patch`. |
| E8 | Edge: non-enumerable config/meta properties bypass JSON validation | medium | `Object.values` and `Object.keys` ignore hidden properties, allowing invalid values that disappear from the JSON snapshot. Group G19: `patch`. |
| E9 | Edge: reserved output meta silently replaces split-supplied values | false | Same claim as B13; the frozen no-key-inspection rule and mandatory runner-owned output fields disprove the claimed defect. Rejected. |
| E10 | Edge: unsplit idle executions have no initial inspector event | low | The behavior is real, but the baseline already suppressed every non-queued initial event; this story adds only the required idle critic-clone events. Pre-existing, group G20: `defer`. |
| V3 | Verification-gap: split record execution ids are not asserted | low | Pre-verified by record-append tracing and whole-repo test search; changing non-pin records to parent/null ids would pass all existing tests. Group G21: `patch`. |
| V4 | Verification-gap: no old artifact read remains pending across consecutive Start | low | Pre-verified: removing Start's request invalidation leaves both current race tests passing while allowing an old read to republish. Group G22: `patch`. |

## Design Notes

The execution plan is created once and snapshotted so scheduling never calls `split` again. Split results must be JSON-compatible plain objects, arrays, and values; class instances, non-JSON values, and cycles are malformed. Validate the exact returned configs with Ajv in draft 2020-12 mode rather than a keyword subset.

Existing SQLite rows survive one atomic table rebuild that replaces both the old global execution-id key and `UNIQUE (run_id, graph_node_id)` with `PRIMARY KEY (run_id, id)`. Execution ids are unique within a run, not across runs. A failed migration leaves either complete old schema/data or complete new schema/data, never an orphaned temporary table.

Expansion propagates through downstream nodes in graph order. An edge from one execution broadcasts to every target child; equal non-one cardinalities zip by index; unequal non-one cardinalities refuse Start as `invalid-graph` before a run id or row. The runner and canvas import the same status aggregator to prevent divergent parent states.

A successful Start clears prior canvas executions and any stale opened artifact. Inspector order is assigned when an execution is first seen and does not change on later events. Artifact reads carry a request identity so only the latest selection can update the inspector. Tests cover every adjacent AD-9 precedence pair and a canvas parent with simultaneous running and queued children.

## Verification

**Commands and results:**
- `npm test` -- passed: 144 tests total (web 56, runner 69, core 15, pack-game 4), including split refusal, repeated runs, single-child and transitive fan-out, split-to-split and diamond plans, incompatible-cardinality refusal, critic clones, meta, snapshot/result immutability, independent schema ids, hidden-property refusal, critic-first validation, atomic and file-backed migration, consecutive canvas runs, artifact race handling, AD-9 precedence, open-run records and validation, and all prior tests.
- `npm run typecheck` -- passed for contracts, core, pack-game, runner, and web workspaces.
