---
title: 'Open a prior run and delete a stored artifact'
type: 'feature'
created: '2026-11-24'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'a75279905759718569cb68b73eff49cf0c1d44c7'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Tai can finish and export a run, but he cannot reopen that run's history later, and he has no way to drop blob bytes he no longer wants while keeping the record readable.

**Approach:** Add Prior runs (list + open sheet via existing `openRun`) and a runner `delete artifact` that unlinks the blob and drops citing cache rows, leaving record/bible/exemplar/export copies untouched.

## Boundaries & Constraints

**Always:** Prior runs opens only when the canvas has a saved graph id. List is withheld until read (UX-DR14). Empty → "No prior Runs." Failed → "Couldn't read the list." (not empty). Each row: surface-raised, 1px line, 12px pad, 2px corners; title IBM Plex Sans 14px/400 ink; routes + hosted cost IBM Plex Mono 13px ink-muted. **Decision — row title:** first 8 hex characters of the run id, a space, then the pin `at` UTC ISO-8601 (e.g. `a1b2c3d4 2026-11-24T18:01:02.000Z`). Hosted cost on the row is a display sum of that run's stored decimal `amount` values from `model-call` and `cache-hit` entries; the record table has no total column (AD-8). Focus → first row; Enter opens that run; Esc closes and returns focus to Prior runs (UX-DR19).

`list runs` is `GET /graphs/:graphId/runs` for that graph only (AD-2). Newest first. Each summary carries run id, pin `at`, snapshotted `routes`, and the display-sum hosted cost string (title is composed from id + `at` as above). Routes on the row are the snapshotted tier routes as `{tier} {mode}` joined with ` · ` (e.g. `text openrouter · image local · vision openrouter`).

Opening a run uses existing `openRun` (`GET /runs/:runId`): snapshot, latest status per graph node and per execution, records in per-run order (AD-2, FR-9). Do not subscribe to the live status stream for that history. Sheet: surface-raised, 1px line, 16px pad, 2px corners, IBM Plex Mono 13px ink; secondary lines ink-muted (UX-DR12). Each `model-call` shows tier, `local`|`openrouter`, hosted cost; local and `cache-hit` show "Hosted cost 0." Bible named by label + version id via `blobs.bible`; null pin → "Not canon-checked." Each exemplar line is "style exemplar" + its sha256. No prompt, bible text, or exemplar bytes. Entries not editable/rewritten. Choosing an artifact reuses inspector/`readBlob`/canvas delta; bad read → "Checksum did not match." and is not the stored original.

`delete artifact` is `DELETE /blobs/:sha256` (AD-2, AD-5, NFR-12). Unlink `blobs/<sha256>`; leave every `record_entries` row, bible-version row, and exemplar row; drop every cache row whose stored JSON refs include that sha256; do not touch export target files. Already-missing blob is success (idempotent). Later read → checksum mismatch path. No retention job / auto-delete. Inspector Delete: ink on raised, 1px line, ≥24×24, beside "Run this Node again"; available when an artifact checksum is open; no confirm dialog (matches exemplar-remove). Toolbar Prior runs is non-accent; place after Graphs. Panel chrome matches Graphs list patterns (`listMessage`/`ListPhase`).

**Never:** No live-stream-as-history, no rewrite/delete of record entries, no delete of bible/exemplar DB rows, no wipe of export copies, no retention scheduler, no Tailwind/UI kit, no change to Accept/Reject/`decide`, judgment loop, export MERGE, or cache key material. Do not invent success chrome beyond closing/updating the sheet after delete. Do not present a missing blob as the stored original.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Open Prior runs | Saved graph id; ≥1 run | Withhold until ready; rows with title/routes/cost; focus first row | N/A |
| Empty list | Saved graph; 0 runs | "No prior Runs." | N/A |
| List fail | Runner/list error | "Couldn't read the list."; not empty chrome | N/A |
| No graph id | Untitled / unsaved | Prior runs does not fetch; list stays closed / inert | N/A |
| Open run | Enter on row | `openRun` sheet + statuses; no `subscribeRun` | 404 → notFound copy as applicable |
| Artifact open | Choose sha256 in sheet | Inspector text/delta; mismatch → "Checksum did not match." | Same as live readBlob |
| Delete present | DELETE sha256; file exists | Unlink blob; drop citing cache rows; records/bible/exemplar/export stay | N/A |
| Delete absent | File already gone | 200 success; still drop citing cache rows | N/A |
| Esc list | Prior runs open | Close; focus → Prior runs control | N/A |
| Esc sheet | Run sheet open | Close sheet; focus returns per opener chain | N/A |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` -- Add `runSummarySchema` `{ id, at, routes, hostedCost }`, `runListSchema` `{ runs }`, `deleteArtifactResultSchema` ok envelope. Extend `graphCommands` with `listRuns: { GET, '/graphs/:graphId/runs' }` and `deleteArtifact: { DELETE, '/blobs/:sha256' }` beside `readBlob` (~456) / `openGraph` (~450). Path helpers + exports in `index.ts`. Reuse existing `openRun*` schemas unchanged. Title is client-composed from `id` + `at`.
- `apps/runner/src/runs.ts` -- Add `list(graphId)` → rows newest-first (`ORDER BY rowid DESC` or pin `at` desc). Reuse `records` to sum `amount` on `model-call`/`cache-hit`; read snapshot JSON for `routes`. Do not alter append-only `record_entries` or `create`/`append`.
- `apps/runner/src/blobs.ts` -- Add `delete(sha256)`: validate hex; `unlinkSync` when file exists; no-op if missing; never touch bible/exemplar tables. Reuse `read` mismatch behavior for later reads.
- `apps/runner/src/cache.ts` -- Add `dropRefsIncluding(sha256)`: scan `cache` value JSON; delete keys whose generator `refs[].sha256` (or critic-stored refs if present) include that hash. Keep `get`/`put` semantics otherwise.
- `apps/runner/src/server.ts` -- Wire `listRuns` (404 graph → notFound or empty runs if graph missing per listGraphs patterns; prefer empty runs for unknown graph id only if graphs store disagrees — match `listGraphs`/`openGraph` notFound when graph absent). Wire `deleteArtifact` beside `readBlob` (~268). Reuse `openRun` handler (~750–774) unchanged for sheet data. Resolve bible label via `blobs.bible` when rendering is client-side from openRun + listBible — prefer client join: openRun already returns `bibleVersionId` on pin; web lists bible versions for label (same as World Bible control). Do not change `decide`/export/launch.
- `apps/web/src/api.ts` -- `listRuns(graphId)`, `deleteArtifact(sha256)` mirroring `listGraphs` / `readBlob`.
- `apps/web/src/canvas-model.ts` -- Extend or twin `listMessage` for prior-runs empty copy `"No prior Runs."` (keep Graphs copy intact).
- `apps/web/src/canvas.tsx` -- Toolbar Prior runs after Graphs (~1451); panel like Graphs (`ListPhase`, withhold, Esc/Enter, `data-prior-run-row`); open → `openRun` sheet (new panel) rendering records mono; artifact click → existing `openArtifact`/`readBlob`; inspector Delete control next to "Run this Node again" (~1934) calling `deleteArtifact` then clearing open bytes. Gate Prior runs on `document.id`. Do not call `subscribeRun` when opening history.
- `apps/web/src/styles.css` -- `.prior-runs-panel` / `.prior-run-row` / `.run-record` (raised, line, 16px/2px for sheet; row 12px/2px); `.artifact-delete` secondary like `.exemplar-remove` (~538).
- Tests -- `apps/runner/src/graphs.test.ts` list empty/fail/order/cost-sum/routes; delete unlinks + drops cache + preserves records/bible/exemplar; read after delete → checksumMismatch; export dir untouched. `apps/web/src/canvas.test.ts` withhold/empty/failed copy, focus/Esc/Enter, sheet chrome, Delete, non-accent. `api.test.ts` client methods. Leave 1.10–1.14 suites intact.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` (+ `index.ts`) -- `listRuns` / `deleteArtifact` commands, schemas, path helpers.
- [x] `apps/runner/src/runs.ts`, `blobs.ts`, `cache.ts`, `server.ts` -- list-by-graphId; blob unlink; cache drop-by-sha256; wire handlers; keep `openRun` as history API.
- [x] `apps/web/src/api.ts`, `canvas-model.ts`, `canvas.tsx`, `styles.css` -- Prior runs list + run sheet + inspector Delete; reuse openRun/readBlob/delta.
- [x] `apps/runner/src/graphs.test.ts`, `apps/web/src/canvas.test.ts`, `apps/web/src/api.test.ts` -- Cover every matrix row and list/sheet AC.

**Acceptance Criteria:**
- Given a saved graph with runs, when Tai opens Prior runs, then the list is withheld until ready, rows match chrome/type rules, cost is a display sum, focus/Enter/Esc behave per UX-DR14/19, and empty/failed copies are distinct.
- Given Tai opens a run, when the runner handles `open run`, then he gets snapshot, statuses, and ordered records without the live stream; the sheet matches UX-DR12; bible/exemplars/cost lines follow the Always rules; artifact open uses the inspector and checksum-mismatch copy.
- Given Tai deletes an artifact, when the runner handles `delete artifact`, then blob bytes are gone, citing cache rows are dropped, records/bible/exemplar/export copies remain, and a later read is a failed checksum read.

## Implementation Notes

- Contracts: `runSummarySchema` routes as display string; `listRuns` / `deleteArtifact` + path helpers.
- Runner: `runs.list` newest-first with route join + decimal cost sum; `blobs.delete` idempotent; `cache.dropRefsIncluding` scans `refs[].sha256`.
- Web: Prior runs after Graphs; title `id.slice(0,8) + at`; openRun hydrates `nodeRuns` without subscribe; history sheet shows inspector artifact even when node not selected; Delete secondary chrome.
- Verified: runner list/delete tests + web Prior runs / sheet artifact / Delete tests pass; typecheck deferred to full suite in review.

## Spec Change Log

## Review Triage Log

- **History sheet close leaves prior `nodeRuns` on canvas** (blind) — `medium`. Confirmed `closeHistorySheet` only nulls `historySheet`; hydrated statuses remain. Route: `patch`.
- **`openPriorRun` clobbers live `nodeRuns`** (blind) — `medium`. Same root as stash/restore; live subscribe state is overwritten with no restore. Route: `patch` (group with close).
- **`nodeRunsFromOpenRun` fabricates text MIME / lore meta** (blind) — `medium`. Confirmed hardcoded `textMediaType` / `byteLength: 0` / `kind: 'lore'`. Route: `patch` (omit artifact on hydrate).
- **`BlobStore.delete` leaves catalog orphan rows** (blind) — `false`. Generative blobs have no SQLite catalog; bible/exemplar rows are required to stay (NFR-12).
- **`DELETE` always returns ok** (blind) — `false`. Frozen intent requires idempotent success for missing blobs.
- **Delete leaves artifact chips openable** (blind) — `medium`. Confirmed `deleteOpenedArtifact` only `setOpened(null)`. Route: `patch`.
- **No loading affordance while Prior runs loading** (blind) — `false`. Same withhold/`listMessage` pattern as Graphs.
- **Stacked dialogs with Graphs/Export** (blind) — `low`, rejected. Unlikely everyday; pre-existing multi-panel pattern; exclusive-open adds complexity beyond a direct fix.
- **Esc sheet does not reopen list** (blind) — `false`. Matrix/ Esc return focus to Prior runs control; reopen is a second click.
- **Blank `at` when pin missing** (blind) — `low`, rejected. Every create writes a pin; unreachable in product paths.
- **Cost sum ignores currency** (blind) — `false`. Frozen Always requires a display sum of stored decimal amounts (AD-8).
- **`deleteArtifact` client maps bad body to `invalid-graph`** (blind) — `low`, rejected. Matches other command clients; no everyday harm.
- **`dropRefsIncluding` only top-level `refs`** (blind) — `false`. Matches 1.13 generator cache value shape; critic entries have no refs to drop.
- **Sprint status still `in-progress`** (blind) — `false`. Workflow sync is not a product defect in this change.
- **Missing tests for history restore / live clash** (blind) — covered by patch group + verification-gap rows.
- **Pin `sha256s` rendered as artifact buttons** (edge-case-hunter) — `medium`. Confirmed pin body duplicates exemplar hashes as buttons beside "style exemplar" lines. Route: `patch` (skip pin buttons).
- **Shared bible/exemplar content-addressed unlink** (edge-case-hunter) — `false`. AC requires blob unlink while bible/exemplar DB rows stay; content-addressed delete of those bytes is allowed.
- **Overlapping `listRuns` / `openRun` races** (edge-case-hunter) — `low`, rejected. Single-operator loopback; request generation guards add complexity Graphs also lacks.
- **Hydrate only first of multiple sha256s** (edge-case-hunter) — `low`, rejected. Epic 1 text nodes publish one output ref.
- **Corrupt record JSON fails entire list** (edge-case-hunter) — `medium`. Confirmed `JSON.parse` in `recordsFor` is uncaught during `list`. Route: `patch`.
- **`blobs` absent skips cache drop** (edge-case-hunter) — `low`, rejected. Production always wires blobs+cache together; unreachable everyday path.
- **Claim: leave exemplar copies forbids byte delete** (edge-case-hunter; claim) — `false`. Frozen text forbids deleting bible/exemplar *rows* and export files, not blob bytes for those hashes.
- **Prior-run sheet never asserts record copy** (verification-gap) — `medium`. Pre-verified; disposition `patch`.
- **Idempotent delete does not verify cache drop** (verification-gap) — `medium`. Pre-verified; disposition `patch`.

## Design Notes

- `listRuns` nests under `/graphs/:graphId/runs` so the graph id is in the path (AD-2 "list runs for a graph id"), matching `openGraph` rather than a query on `/runs`.
- `deleteArtifact` mirrors `readBlob` on `/blobs/:sha256` with DELETE; idempotent missing file avoids a second error code for an already-pruned blob.
- Cache drop scans stored JSON refs (generator `refs[].sha256`); no new index table (epic: one SQLite file, cache already exists from 1.13).
- Continuity from 1.14: do not touch export MERGE, Accept chrome, or `decide`; Prior runs toolbar sits after Graphs (history of the open graph), non-accent.
- No delete confirm: single-operator loopback; exemplar-remove and secondary inspector actions already mutate without a second dialog.

## Verification

**Commands:**
- `npm test` -- contracts/runner/web prior-runs + delete matrix and canvas panel tests pass.
- `npm run typecheck` -- all workspaces pass.
