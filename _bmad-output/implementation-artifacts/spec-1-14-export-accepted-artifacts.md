---
title: 'Export accepted artifacts'
type: 'feature'
created: '2026-11-24'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '47e5aae6a5fdb50d9e75649b5370c77751791af7'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After Accept, Tai still has no way to copy those checksums into a folder the game can consume; blobs stay only in the runner store.

**Approach:** Add canvas Export (dialog + path confirm) and a runner `export` command that MERGEs accept-only blobs into the chosen directory via per-file temp+rename (manifest last), leaving prior non-export files and failing without a half-published manifest.

## Boundaries & Constraints

**Always:** Export opens only when the open run has at least one checksum whose latest `gate-decision` is `accept`. Dialog: surface-raised (`--raised` / `#FFFFFF`), 1px `--line`, 24px padding, 6px corners, no drop shadow. Confirm is ink on raised with a 1px line — not accent. Canvas Export control is also not accent (accent remains Start and Accept only). Focus moves to the first control on open; Tab/Enter choose the directory and activate confirm; Esc closes and returns focus to the Export control (UX-DR15, UX-DR19, UX-DR2).

Command body `{ runId, directory }`. Runner alone writes that directory (AD-17, FR-8); browser never writes the folder. Copy a blob only when the latest `gate-decision` for that same run id and sha256 is `accept`. Rejected, needs-decision, and undecided checksums are omitted. File name is sha256 + `.txt` for `text/plain; charset=utf-8` and `.png` for `image/png`. One sha256 → one file even if two accepted refs share it. `manifest.json` has one object per accepted ref, in decision order (not hash-sorted); each object lists sha256, media type, node type, and meta including `meta.kind` and `meta.canonChecked`. Layout is hash files + manifest only — no lore/dialogue/letter subfolders. Stored blobs stay in `blobs/`.

**MERGE atomicity (decision):** Create the target with `mkdir -p` if missing. Write each new hash file via temp-file + rename into the target; skip writing when a file with that exact hash name already exists. Write `manifest.json` last via temp-file + rename. Prior non-export names in the directory stay; old unreferenced hash files stay (no destructive delete). `manifest.json` therefore always names a complete, valid set of hash files once it appears/updates. Any failure mid-copy (including checksum mismatch on read, or unwritable path): leave already-published hash files and the previous `manifest.json` as they were (partial temp files removed); return `export-failed` (AD-17, NFR-1). Dialog shows "Nothing was copied."

Directory control is a path text field (absolute path on the runner host). Native browser folder pickers cannot supply a path the VPS runner can write; typing/pasting the path is the only shape that fits laptop and Ubuntu VPS.

**Never:** No delete-blob, no prior-runs sheet, no game-folder sublayout, no Tailwind/UI kit, no browser FS write, no change to Accept/Reject/`decide`, cache, or judgment-loop semantics. Do not sort manifest by hash. Do not invent success chrome beyond closing the dialog when the command succeeds. Do not wipe or replace the target directory; do not delete old hash files that the new manifest no longer lists.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Open with accepts | ≥1 checksum latest `gate-decision` = accept | Dialog opens; focus on first control | N/A |
| Open with none | No accept (or only reject / undecided) | Dialog does not open; nothing copied | N/A |
| Happy export | Confirm writable `directory`; accepted set non-empty | `mkdir -p`; each hash via temp+rename (skip if present); `manifest.json` last via temp+rename; blobs untouched | N/A |
| Merge into existing | Target already has other files / old hashes | Non-export names and unreferenced hashes stay; new hashes added; manifest replaced atomically | N/A |
| Omit ineligible | Mix of accept / reject / undecided / needs decision | Only accept-latest checksums copied and listed | N/A |
| Shared sha256 | Two accepted refs, same sha256 | One file; two manifest objects (decision order) | N/A |
| Read/checksum fail | `blobs.read` throws / mismatch mid-export | Prior published hashes + old manifest stay; partial temps removed; `export-failed`; "Nothing was copied." | Dialog stays open with that copy |
| Unwritable path | Runner cannot create/write target or temps | Same failure path as above | Same UI |
| Esc | Dialog open | Closes; focus returns to Export control | No command |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` -- Add `export-failed` to `errorCodes` (~7–21). Add `exportBodySchema` `{ runId, directory }`, result schema (ok / error envelope matching decide). Extend `graphCommands` (~433–454) with `export` path helper beside `decide` (~468–469).
- `apps/runner/src/export.ts` (new) -- MERGE export into `directory`: `mkdirSync(..., { recursive: true })`; for each hash, if final name missing write temp beside it then `renameSync`; skip when exact hash file exists; write `manifest.json` last via temp+rename. Verify bytes with `blobs.read` (NFR-1). On throw: remove this attempt’s temps only; do not delete prior hashes or the previous manifest; surface `export-failed`. Reuse `node:fs` from `blobs.ts` patterns; no whole-directory swap.
- `apps/runner/src/server.ts` -- Handler next to `decide` (~479–558): load run records + snapshot; collect sha256s whose `latestGateDecision` (~1795–1804) is `accept`, in accept-record order; resolve each accepted ref’s media type, node `typeId`, and meta (`kind`, `canonChecked`) from plan executions + finished/cache-hit hashes (mirror `recoveredOutput` ~1740–1767; extend for png MIME). Call export module. Do not change `decide`/gate helpers.
- `apps/runner/src/blobs.ts` -- Reuse `read(sha256)` (~103–111) only; do not change checksum rules or retention.
- `apps/web/src/api.ts` -- Add `exportRun` on `GraphClient` mirroring `decide` (~58–94).
- `apps/web/src/canvas.tsx` -- Toolbar Export control (Tab order with World Bible / Start / Save / Graphs / Tier routes — Export is listed in EXPERIENCE tab order). Gate open on `client.openRun` records: any latest accept. Dialog pattern like `.graphs-panel` / `.tier-routes-panel` (`role="dialog"`, opener ref, Esc return-focus ~215–239 / ~610–645). Path input + Confirm; on success close; on `export-failed` show "Nothing was copied."
- `apps/web/src/styles.css` -- `.export-dialog` / confirm / toolbar Export: raised, 1px line, 24px pad, 6px radius, no shadow; confirm ink+line; Export button not `.start` accent.
- Tests -- `apps/runner/src/graphs.test.ts` matrix (accept-only, omit reject/undecided, shared sha, merge/skip-existing-hash, checksum fail, unwritable); `errorCodes` / command table; `apps/web/src/canvas.test.ts` open/none, focus/Esc, chrome, failure copy, non-accent Export/Confirm. Keep 1.10–1.13 suites intact.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- Add `export-failed`, export body/result schemas, and `graphCommands.export`.
- [x] `apps/runner/src/export.ts`, `apps/runner/src/server.ts` -- Atomic accept-only export; resolve refs/meta; wire handler; reuse `latestGateDecision` + `blobs.read`.
- [x] `apps/web/src/api.ts`, `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` -- Export control, dialog, path confirm, failure copy, focus/Esc, non-accent chrome.
- [x] `apps/runner/src/graphs.test.ts`, `apps/web/src/canvas.test.ts` (+ api if needed) -- Cover every matrix row (incl. merge/skip-existing-hash) and dialog AC.

**Acceptance Criteria:**
- Given ≥1 accept on the open run, when Tai opens Export, then the dialog matches the chrome rules, focus is on the first control, and Esc returns focus to Export.
- Given no such accept, when Tai uses Export, then the dialog does not open and nothing is copied.
- Given confirm with a writable directory, when the runner handles `export`, then only accept-latest blobs are copied as `{sha256}.txt`/`.png`, `manifest.json` is decision-ordered with sha256/media type/node type/meta, blobs stay in `blobs/`, and failure leaves the target unchanged with `export-failed` and "Nothing was copied."

## Implementation Notes

- Contracts: `export-failed`, `exportBodySchema`/`exportResultSchema`, `graphCommands.export` + `exportRunPath`.
- Runner: `mergeAcceptedExport` MERGE publish; `collectAcceptedExportEntries` for accept-latest + shared-sha manifest rows; handler beside `decide`.
- Web: toolbar Export, `.export-dialog` path+confirm, failure copy, Esc→Export; `exportRun` client.
- Verified: export-named runner/web tests pass; `npm run typecheck` all workspaces pass.
- Review patches: fail collect on null accepted entry; byte-sniff PNG MIME; Export after Save; `exportConfirming` + captured `exportRunId`; empty-path failure copy; tests for PNG, mid-merge preserve, decision order, empty-accept, `exportRun` API, success close, Enter confirm.

## Spec Change Log

## Review Triage Log

- **Silent omit of unreadable accepts at collect** (blind; edge-case-hunter; verification claim) — `high`. Confirmed `exportManifestEntry` returns null on read fail and collect continues, so a mixed readable/unreadable accept set can MERGE a subset and return 200; frozen matrix requires `export-failed`. Route: `patch`.
- **PNG branch unreachable via `blobs.read` mediaType** (edge-case-hunter; verification-gap other; blind) — `high`. Confirmed `blobs.read` defaults non-exemplar bytes to text MIME (`blobs.ts` ~109–110), so `writeBytes` PNG outputs never hit the `.png` path. Route: `patch`.
- **PNG / `.png` export untested** (verification-gap) — `medium`. Pre-verified; export suite is text-only. Route: `patch`.
- **Export toolbar after Graphs/Tier routes** (blind) — `medium`. EXPERIENCE tab order is World Bible → Start → Save → Export; button is after Tier routes. Route: `patch`.
- **Double Confirm / no in-flight guard** (blind; edge-case-hunter) — `medium`. Confirm `onClick` plus parent Enter on `.export-confirm` can invoke `confirmExport` twice with no pending lock. Route: `patch`.
- **Empty/whitespace path is a silent no-op** (blind) — `medium`. `confirmExport` returns without failure copy when `directory === ''`. Route: `patch`.
- **`activeRunId` can change while dialog open** (edge-case-hunter) — `medium`. Confirm rereads `activeRunId.current` instead of the run opened for the dialog. Route: `patch`.
- **Mid-export failure does not pin prior publish** (verification-gap) — `medium`. Pre-verified; blob-missing test never enters `mergeAcceptedExport` with a prior pack. Route: `patch`.
- **Web `exportRun` client untested** (verification-gap) — `medium`. Pre-verified; `api.test.ts` has no `exportRun` case. Route: `patch`.
- **Successful export dialog close untested** (verification-gap) — `medium`. Pre-verified; canvas only mocks `export-failed`. Route: `patch`.
- **Enter on path/confirm untested** (verification-gap) — `medium`. Pre-verified; confirm uses `.click()` only. Route: `patch`.
- **Distinct-hash decision order untested** (verification-gap) — `medium`. Pre-verified; shared-sha and single-entry cases cannot catch a hash sort. Route: `patch`.
- **Empty-accept runner refusal untested** (verification-gap) — `medium`. Pre-verified; canvas gates before the command. Route: `patch`.
- **`openExport` silent catch / no-run** (blind) — `false`. Withholding the dialog when the record cannot be read matches the no-accept withhold pattern; lists are the surfaces that require distinct failure copy.
- **Export validation reuses `invalid-graph`** (blind) — `low`, rejected. Same envelope pattern as other run commands; changing codes is more than a direct fix for everyday use.
- **Relative `directory` accepted** (blind) — `false`. Frozen text describes the path field as absolute for VPS/laptop; it does not require rejecting relative host paths.
- **Sprint status `in-progress` vs spec `in-review`** (blind) — `false`. Workflow sync is not a product defect in this change.
- **Missing trailing newline in `export.ts`** (blind) — `low`, rejected. Cosmetic; no everyday user/developer harm worth a dedicated fix cycle.
- **Non-`export-failed` errors show "Nothing was copied."** (blind) — `low`, rejected. Operator still gets failure feedback; distinct copy is not required by frozen intent.
- **Re-accept after newer finish drops export** (edge-case-hunter) — `false`. Same-run newer finish for an already-accepted execution is unreachable without reject/edit first, which updates latest gate decisions so the collect walk still sees the current accept.
- **TOCTOU between `existsSync` and rename** (edge-case-hunter) — `low`, rejected. Single-operator loopback; exclusive-create guards add complexity beyond everyday use.
- **Mid-failure leaves newly published hashes** (edge-case-hunter claim) — `false`. Frozen MERGE decision explicitly keeps already-published hashes and the previous manifest on failure.

## Design Notes

- Path field, not `showDirectoryPicker`: runner writes on its host (AD-17/AD-18); VPS means the browser cannot hand a usable OS path.
- Accepted refs: walk `gate-decision` accepts in record order; keep a sha256 only if its latest decision is still `accept`. For each kept accept, emit one manifest object per generative finished/cache-hit ref that published that sha256 (same hash → one file, N objects). Node type = `plan.executions[].typeId`; meta rebuilt like `recoveredOutput` (`kind` from config, `canonChecked` from pinned bible).
- Per-file temps live beside the final name inside the target (e.g. `{sha}.txt.tmp` / `manifest.json.tmp`); rename is the publish step. Crash mid-hash leaves prior hashes + old manifest; crash after hashes but before manifest rename leaves new hashes without an updated manifest (old manifest still valid if present).
- Continuity from 1.12/1.13: do not touch `decide`, Accept chrome, or cache; eligibility is read-only over existing `gate-decision` rows.

## Verification

**Commands:**
- `npm test` -- contracts/runner/web export matrix and canvas dialog tests pass.
- `npm run typecheck` -- all workspaces pass.
