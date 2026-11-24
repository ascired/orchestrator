---
title: 'Rerun finished work from cache'
type: 'feature'
created: '2026-11-24'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '7a11b5e9ce29054108b82dd77523cbeed5db472c'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A later run with the same material always calls the model again, so Tai pays twice and can lose a finished sample he did not ask to resample.

**Approach:** Add a cross-run cache keyed per AD-6; generators replay as `cached` with no model call, critics replay a pass into `waiting for approval`, and explicit resample commands skip lookup for that execution only.

## Boundaries & Constraints

**Always:** The only new SQLite table is the cache table. Key material, in order: node type id, `config`, input sha256 list, bible version id or `""`, exemplar sha256 list that node receives, gateway binding or `""`. Input hashes follow the type's in-port order; absent optional ports are omitted. Portless critics use the judged target artifact sha256 as their sole input hash (not an empty list). Exemplar hashes follow start-run order, MIME-filtered for that node, not sorted. Binding is snapshotted tier, mode (`local`|`openrouter`), and target (local base URL or OpenRouter model id). Position, attempt, critic notes, miss list, concurrency, and run id are not material. Canonical JSON: UTF-8, keys sorted at every object level, arrays keep the order above, no insignificant whitespace, integers have no fraction. Config values are string, boolean, integer, array, or object. Key = lowercase hex SHA-256 of those bytes.

Non-critic `completed` stores output refs. Critic stores only on checklist pass, before the human gate: one AD-8 row per item. `needs decision`, `failed`, and reject write nothing for the critic. A skipped lookup still writes on success. Reject does not delete a pass entry.

Generator hit: copy refs, append `cache-hit` with amount `"0"` and currency `null`, set `cached`, no implementation/socket/`model-call`. Canvas: status `cached` in ink, "Cached. No model call.", and "Hosted cost 0." in IBM Plex Mono 13px. Replay even if its critic has not passed. Critic hit: append `checklist-result` of the copied judgment for this run's target checksum, then `cache-hit` with amount `"0"`/null currency, no model call; critic becomes `waiting for approval` (not `cached`). That pass is what Accept needs; export still needs a `gate-decision` in this run.

Skip lookup only for that execution on `retry node`, `edit and rerun`, `raise the bound`, and a critic's in-bound retry. Siblings may still hit. A new Start with the same material hits again. New samples come only from those skip commands.

**Never:** No export, no delete-blob cache GC, no run-record sheet UI, no Tailwind/UI kit, no new status words beyond existing `cached`, no prompt/bible bytes in the record. Do not change Accept/Reject, needs-decision, or judgment-loop semantics. Do not sort input or exemplar hashes. Do not skip write after a skipped lookup.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| First complete | Generator reaches `completed` | Write cache value = output refs | N/A |
| Critic pass write | Checklist all `met` | Write judgment rows before gate | Miss/fail/reject: no critic write |
| Generator hit | New Start; same key | Refs copied; `cache-hit` 0/null; status `cached`; no `model-call`/socket | Downstream sees output |
| Critic hit | Same critic key after generator ready | `checklist-result` then `cache-hit`; `waiting for approval`; no `cached` | Accept still needs pass in this run |
| Skip lookup | retry / edit / raise / in-bound critic retry | That execution misses lookup; may write new value | Siblings may hit |
| After reject | New Start; same material | Hit again (reject did not delete pass entry) | N/A |
| Skip then succeed | Lookup skipped; execution succeeds | Cache still written | Overwrites prior value for key |

</frozen-after-approval>

## Code Map

- `packages/core/src/cache.ts` (new) -- Pure key builder + types for stored generator refs / critic judgment. Export from `packages/core/src/index.ts`. No SQLite here (matches gateway/scheduler purity).
- `apps/runner/src/cache.ts` (new) -- SQLite cache table + get/put; wired beside `createRunStore` / `createBlobStore` in `server.ts` startup. Only new table in the DB.
- `packages/contracts/src/graph.ts` -- Add `cache-hit` to `openRunRecordSchema.kind` (~399). `cached` status and precedence already exist (~200–230). Reuse amount/currency fields like `model-call`.
- `apps/runner/src/runs.ts` -- Extend `RecordKind` (~6–12) with `cache-hit`; append path already stores optional amount/currency.
- `apps/runner/src/server.ts` -- `launchTextRun` (~989): before gateway in `execute` (~1150), lookup unless skip set; on hit return stored ref without `createGateway`/`model-call`. On `onCompleted` (~1236) put generator value. Pass skip when `claimedExecutionId` (retry/edit/raise) or `retries` (in-bound). Binding via `gatewayRoute` (~1720). Exemplars: existing `textExemplars` / `pngExemplars` filters (~1015–1020).
- `apps/runner/src/server.ts` -- `judgeTarget` (~1414): lookup before `gateway.call`; on hit append `checklist-result` then `cache-hit`, emit `waiting for approval`, no model. On live pass, put judgment before gate emit. Skip when restart/retry paths demand.
- `apps/runner/src/server.ts` -- `completedOutputs` / `latestFinishedHash` (~1597–1650): treat `cached` like finished for recovery; read sha from `cache-hit` or `node-finished` so mid-run relaunch keeps downstream inputs.
- `apps/web/src/canvas.tsx` -- On `cached`, show "Cached. No model call." (delta) and "Hosted cost 0." (mono 13px, reuse `.node-tokens`). Status text already raw.
- `apps/web/src/styles.css` -- `[data-status="cached"]` in ink `#1B1E23` (match completed); do not use attention/accent.
- Tests -- `packages/core` key canonicalization unit tests; `apps/runner/src/graphs.test.ts` matrix + sqlite_master allows cache table; `apps/web/src/canvas.test.ts` cached copy/chrome. Keep 1.10–1.12 suites intact.

## Tasks & Acceptance

**Execution:**
- [x] `packages/core/src/cache.ts`, `packages/core/src/index.ts` -- Canonical key + value types; unit-test ordering, omit-optional, unsorted exemplars, binding, no-fraction ints.
- [x] `apps/runner/src/cache.ts`, `apps/runner/src/runs.ts`, `packages/contracts/src/graph.ts` -- Cache table store; `cache-hit` record kind.
- [x] `apps/runner/src/server.ts` -- Lookup/write in `execute` and `judgeTarget`; skip flags; `cached` / approval emits; recover cached outputs.
- [x] `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` -- Cached ink status, notice, hosted-cost line.
- [x] `apps/runner/src/graphs.test.ts`, `apps/web/src/canvas.test.ts`, `packages/core` tests -- Cover every matrix row and canvas AC.

**Acceptance Criteria:**
- Given a finished generator, when a new Start shares its key, then status is `cached`, record has `cache-hit` with amount `0`/null currency, and no `model-call` or socket.
- Given a critic pass was stored, when a later run hits that critic key, then this run gets `checklist-result` then `cache-hit`, status `waiting for approval`, and Accept can use that pass.
- Given retry, edit and rerun, raise the bound, or in-bound critic retry, when that execution runs, then lookup is skipped for it only and success still writes the cache.
- Given the canvas shows `cached`, when the node renders, then ink status, "Cached. No model call.", and "Hosted cost 0." in IBM Plex Mono 13px appear.

## Implementation Notes

- Pure `cacheKey` in `packages/core`; SQLite `cache` store in runner. Generator hits emit `cached` + `cache-hit` (no `node-finished`/`model-call`); critic hits append `checklist-result` then `cache-hit` into `waiting for approval`. Skip via `claimedExecutionId` and in-bound `retries`. Canvas hardcodes notice/cost when status is `cached`.
- Verified: `npm test` (core/runner/web) and matrix rows covered by new graphs/canvas/core tests — all pass.

## Spec Change Log

## Review Triage Log

- **Canvas gate draft ignores `cache-hit` for target sha256** (verification-gap; confirmed `canvas.tsx` ~1081–1084) — `high`. Filter keeps only `node-finished`; after a cached generator Accept/Reject get null sha256. Route: `patch`.
- **Stale `cacheHits` after in-bound retry** (edge-case-hunter `server.ts` ~1197–1320) — `high`. Generator cache-hit then critic miss requeues the same id; live model run still has `cacheHits` and is recorded as `cached`. Route: `patch`.
- **Generator hit without blob existence check** (edge-case-hunter / blind) — `medium`. Missing bytes after a hit fail downstream reads. Route: `patch`.
- **`isCachedCriticValue` accepts missed rows** (edge-case-hunter) — `medium`. Corrupt/miss rows can still open `waiting for approval`. Route: `patch`.
- **`isCachedGeneratorValue` only checks sha256 string** (edge-case-hunter / blind) — `medium`. Incomplete refs can break status events. Route: `patch`.
- **`openRun` never parses a real `cache-hit`** (verification-gap) — `medium`. Store assertions pass if enum drops `cache-hit`. Route: `patch`.
- **Resume from `cached` lacks edged dependency test** (verification-gap) — `medium`. Code maps `cached`→completed but no edged relaunch asserts it. Route: `patch`.
- **edit/raise tests do not assert a later Start hits the new write** (blind) — `medium`. Skip is covered; write-through is not. Route: `patch`.
- **`.execution-status[data-status="cached"]` missing** (blind) — `low`. Split child rows can show `cached` without ink rule. Route: `patch`.
- **Local `route.model` omitted from cache binding** (blind) — `false`. Frozen AD-6/spec binding is tier, mode, and target only; local model is not key material.
- **Canvas hardcodes cached notice/cost** (blind) — `false`. Matches AC; status-driven copy is intentional.
- **Critic hits never show cached chrome** (blind) — `false`. Spec requires `waiting for approval`, not `cached`, for critic hits.
- **Weak “only new sqlite table” assertion** (blind) — `low`, rejected. Existence check is enough for this story; full inventory is heavier than the matrix needs.
- **Unbounded cache table growth** (blind) — `defer`. Spec Never excludes delete-blob cache GC; eviction belongs with Story 1.15.
- **Fractional/`NaN` config in canonicalize** (blind) — `false`. Published schemas constrain config; non-JSON values are unreachable for keyed nodes.

## Design Notes

- Scheduler stays unchanged: `execute` returns the cached ref; internal status stays `completed` so `ready()` unblocks downstream; runner emits DB/SSE status `cached`.
- Key JSON shape (implementer): a fixed ordered array or keyed object with sorted keys — must hash-stable; include binding as `{ tier, mode, target }` or `""`.
- Critic MIME exemplars: text critic → text exemplars; vision critic → png; `game.text` → text. Bible material is version id string, not blob sha. Critic key inputs = `[targetArtifactSha256]`.
- Skip set: any `claimedExecutionId` launch and every id in the in-bound `retries` set; clearing skip for fresh Start children only.
- Continuity from 1.12: do not touch `decide` / Accept chrome; critic cache-hit must still land on `waiting for approval` so the 1.12 cluster appears.

## Verification

**Commands:**
- `npm test` -- core key tests, runner cache matrix, canvas cached UX pass.
- `npm run typecheck` -- all workspaces pass.
