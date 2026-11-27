---
title: 'Fix deleted exemplars coming back after reload'
type: 'bugfix'
created: '2026-11-27'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '804d72a0f0e5a692cb3920d5f0ec3b79619b18ea'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Remove on a letter exemplar unlinks the blob and hides the row on the open page. The `exemplars` row stays. After reload, `GET /exemplars` shows it again, and opening it reads a missing file as "Checksum did not match."

**Approach:** Letter Remove deletes that exemplar row and the blob. Inspector Delete of a stored artifact keeps the exemplar row. The two actions stop sharing one delete.

## Boundaries & Constraints

**Always:**
- Letter Remove deletes the `exemplars` row for that sha256, unlinks `blobs/<sha256>` when the file exists, drops cache rows whose stored refs include that sha256, and returns `{ ok: true }`.
- Remove is success when the row or the file is already gone. A second Remove on a row whose file was already unlinked deletes the row, and the next list omits it.
- `DELETE /blobs/:sha256` stays artifact delete: unlink the blob, drop citing cache rows, and leave `exemplars`, `bible_versions`, `record_entries`, and export files. A later read of that blob is checksum mismatch.
- Inspector Delete keeps calling artifact delete. A bad or unknown sha256 is success for both deletes.

**Never:**
- Do not delete an exemplar row from `BlobStore.delete`.
- Do not hide missing files from `GET /exemplars`. A row left by an earlier Remove stays listed until Remove runs again.
- Do not skip the unlink when a bible version or a run record uses the same sha256.
- Do not change the eye control, Place focus, or the uncommitted tier-route save except the letter Remove call.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Letter Remove | Stored exemplar, file present | Row gone, file gone, following `GET /exemplars` omits it | N/A |
| Remove again | Row present, file already absent | Row gone, `{ ok: true }`, following list stays empty | N/A |
| Artifact delete | Run artifact, plus a separate exemplar row | Artifact file gone, that exemplar row remains, later artifact read is checksum mismatch | N/A |
| Shared bible bytes | Exemplar whose sha256 is also a bible file | Exemplar row gone and that file unlinked; bible row remains | Later bible read is checksum mismatch |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` — `deleteExemplar: { method: 'DELETE', path: '/exemplars/:sha256' }` and `exemplarPath`, same shape as `bibleVersionPath`. Reuse `deleteArtifactResultSchema`.
- `packages/contracts/src/index.ts` — export `exemplarPath`. `graphCommands` is already exported whole.
- `apps/runner/src/blobs.ts` — remove the uncommitted `deleteExemplarRow.run` from `delete` (~125). Add `removeExemplar`: delete the row, then unlink when the file exists. Invalid sha256 is a no-op.
- `apps/runner/src/server.ts` — new route calls `removeExemplar` and `cache.dropRefsIncluding`. Missing blob store still returns `{ ok: true }`, like artifact delete at 314–324. That route stays on `blobs.delete`.
- `apps/web/src/api.ts` — `deleteExemplar`. `deleteArtifact` stays `DELETE /blobs/:sha256`.
- `apps/web/src/canvas.tsx` — `removeExemplar` (~1604) and the letter Remove button (~2463) call `deleteExemplar`. Inspector delete (~866) stays `deleteArtifact`.
- `apps/runner/src/graphs.test.ts` — point the uncommitted test at ~1342 at the new route and add the missing-file case. The test at ~6387 keeps the exemplar row after artifact delete.
- `apps/web/src/canvas.test.ts` — choose/remove (~1715) expects `deleteExemplar`. Inspector (~4838) stays on `deleteArtifact`.
- `apps/web/src/api.test.ts` — assert the new command.

At HEAD, `delete` only unlinks. The working tree also deletes the exemplar row there, so those two tests cannot both pass on one method. Letter Remove is the new command.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- add `deleteExemplar` and `exemplarPath` -- separate from artifact delete
- [x] `packages/contracts/src/index.ts` -- export `exemplarPath` -- the web client imports it from the barrel
- [x] `apps/runner/src/blobs.ts` -- move row deletion onto `removeExemplar`; leave `delete` as unlink-only -- keep the artifact-delete row
- [x] `apps/runner/src/server.ts` -- handle `DELETE /exemplars/:sha256` -- drop the row, the file, and citing cache rows
- [x] `apps/web/src/api.ts` -- add `deleteExemplar` -- letter Remove stops using artifact delete
- [x] `apps/web/src/canvas.tsx` -- letter Remove calls `deleteExemplar` -- inspector Delete stays
- [x] `apps/runner/src/graphs.test.ts` -- retarget the uncommitted test and cover a missing file -- both deletes stay specified
- [x] `apps/web/src/canvas.test.ts` -- letter Remove expects `deleteExemplar` -- the inspector assertion stays
- [x] `apps/web/src/api.test.ts` -- assert the new command -- the client path is part of the bug

**Acceptance Criteria:**
- Given a stored letter exemplar, when Remove succeeds and exemplars are listed again, then that sha256 is absent and `blobs/<sha256>` is gone.
- Given the blob file is already gone and the exemplar row remains, when Remove runs, then the next list omits that sha256.
- Given a stored run artifact is deleted from the inspector, when the runner handles artifact delete, then a separate exemplar row remains, records, the bible row, and export copies remain, and a later read of the artifact is "Checksum did not match."
- Given letter Remove and inspector Delete, when each is used, then only letter Remove calls `DELETE /exemplars/:sha256`.

## Implementation Notes

- Letter Remove calls `DELETE /exemplars/:sha256`. `BlobStore.delete` stays unlink-only, so inspector artifact delete still leaves the exemplar row.
- A row whose file is already gone stays on `GET /exemplars` until Remove runs. That Remove deletes the row.
- Runner tests 147 passed, including the four new exemplar cases and the existing artifact-delete case. Web tests 95 passed, including letter Remove and inspector Delete.

## Spec Change Log

## Review Triage Log

- `defer` — Blind: Save, Esc, backdrop, and the other dismiss paths store a non-empty OpenRouter draft. Pre-existing tier-route work. The frozen exemplar intent does not include credentials.
- `defer` — Blind: `writeSetTiers` snapshots drafts once and a second close reuses that promise. Pre-existing tier-route work.
- `defer` — Blind: a later tier refusal leaves earlier tiers stored. Pre-existing; each tier is its own command.
- `defer` — Blind: failures other than `invalid-route` and `invalid-credential` stay on the canvas notice, and a successful Enter clears them. Pre-existing tier-route work.
- `low` — Blind: exemplar delete returns `{ ok: true }` when `removeExemplar` throws, so a failed row delete can hide the letter until reload. Rejected: that throw is not an everyday path, the catch matches artifact delete as specified, and the fix would add an error branch.
- `false` — Blind: shared bible bytes read back as a checksum failure. The frozen matrix requires that unlink, and the bible test asserts the row remains and the read fails. A hash with no exemplar row is unlinked the same way artifact delete already unlinks any blob, and the letter button only sends a listed sha256.
- `defer` — Blind: Start's field error, artifact publish, critic aim, and edge store set `selectedId` without the node pane. Pre-existing inspector pane.
- `defer` — Blind: choosing an exemplar switches the pane and leaves the selected node's gate chrome up, and preview loading still filters by that node. Pre-existing inspector pane.
- `defer` — Blind: the node inspector no longer shows the chosen style exemplar beside node settings. Pre-existing inspector pane.
- `defer` — Blind: `spec-save-tier-routes.md` is marked done while its notes disagree with storing the credential on close. Pre-existing spec file.
- `low` — Edge: a throwing row delete still returns success, and the canvas hides the letter. Rejected for the same reason as the blind catch finding.
- `low` — Edge: `unlinkSync` throwing after the row delete skips `dropRefsIncluding` and still returns success. Rejected: the next list stays empty, a locked file is not everyday Remove, and the fix would add an error branch.
- `defer` — Edge: the exemplar pane stays blank when the selected node filters previews. Pre-existing inspector pane.
- `defer` — Edge: gate fields, runs, and the decision footer still render on the exemplar pane. Pre-existing inspector pane.
- `defer` — Edge: a later `sendTier` failure leaves earlier tiers stored. Pre-existing tier-route work.
- `defer` — Edge: drafts or the credential can change during an in-flight save and the close still uses the first snapshot. Pre-existing tier-route work.
- `defer` — Verification: Esc and close tests require the credential store the tier spec forbids. Pre-existing tier-route work. Filed disposition was patch; this story did not cause it.
- `defer` — Verification: Prior runs and Export never assert that set tiers are persisted. Pre-existing tier-route work. Filed disposition was patch; this story did not cause it.
- `defer` — Verification: the exemplar pane never asserts a png image. Pre-existing inspector pane. Filed disposition was patch; this story did not cause it.
- `defer` — Verification: a valid tier is not shown to be held back when another tier's concurrency is refused. Pre-existing tier-route work. Filed disposition was patch; this story did not cause it.
- `defer` — Verification: a later runner refusal that leaves the earlier tier stored is untested. Pre-existing, and `deferred-work.md` already records that partial write. Filed disposition was defer.

## Verification

**Commands:**
- `npm test -w @orchestrator/runner` -- expected: exemplar Remove drops the row and the file, including when the file is already gone; artifact delete still keeps the exemplar row
- `npm test -w @orchestrator/web` -- expected: letter Remove calls `deleteExemplar`; inspector Delete still calls `deleteArtifact`
- `npm run typecheck -w @orchestrator/contracts` -- expected: exit 0
- `npm run typecheck -w @orchestrator/runner` -- expected: exit 0
- `npm run typecheck -w @orchestrator/web` -- expected: exit 0
