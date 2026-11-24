---
title: 'Accept or reject a passed artifact'
type: 'feature'
created: '2026-11-24'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'ef5d8109c8633fe9065f7b12297a08bf1bdfc1ec'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After a critic pass leaves `waiting for approval`, Tai can see the artifact and checklist but cannot Accept into the export set or Reject back to idle; Accept must stay impossible without a full pass.

**Approach:** Extend `decide` for `waiting for approval` with Accept (append-only) and Reject (idle + ineligible), add an Accept/Reject inspector cluster for that gate, and allow Edit and rerun from idle after a gate reject.

## Boundaries & Constraints

**Always:** The human gate is critic status `waiting for approval` after a recorded pass — not a placeable node. `list node types` still has no gate type. Inspector is 50% wide at that gate; corporate letter shows text with its letter exemplars in the existing inspector stack; dialogue is the text only (no bible tone/era parse). Passing `checklist-result` rows are visible. No identity score and no "Same person is your call." for text.

Accept and Reject are both offered. Accept is `#0E6B56` fill, `#FFFFFF` text, IBM Plex Sans 14px weight 600, 8px padding, 4px corners, ≥24×24 CSS pixels, focus ring outside the fill. Reject is beside Accept, ink on surface-raised with a 1px line, ≥24×24. Cluster has a 1px `#8A4B08` border. Enter activates the focused control. No second role and no timer that accepts.

`decide` with `{ executionId, sha256, action: "accept" }` names the generative target that published `sha256` while its critic is `waiting for approval` and this run has a `checklist-result` for that checksum with every item `met`. Append one `gate-decision` with `accept`, UTC time, run id, and checksum. A second accept for the same run id and checksum appends nothing (succeeds with no new row). Target stays `completed`; critic stays `waiting for approval` — no status word means accepted. Blob stays stored. Saved graph unchanged. Accept is refused with no append when the critic is `needs decision` or `idle`, when this run has no pass for that checksum, or when the latest `gate-decision` for that run id and checksum is `reject`.

`decide` with `action: "reject"` while the critic is `waiting for approval`: append `gate-decision` reject; that checksum is ineligible for export in this run (including after a prior accept); blob stays; target and critic become `idle`; Accept is removed; canvas says "Returned to idle."; inspector returns to 360px; a sibling child is not decided. Reject at `needs decision` stays as Story 1.11.

When the target is `idle` because this run rejected its checksum, Edit and rerun uses `{ executionId, config, checklist? }` on the generative target (critic id refused), same snapshot/cache-skip/spent rules as Story 1.11. Rejected checksum stays ineligible. A new output is not acceptable until its own critic records a pass in this run. A polite live region announces the move to `idle` without moving focus.

**Never:** No export file copy, no cache implementation, no new status word for accept or reject, no new SQLite table, no Tailwind or UI kit, no gate node type, no identity score UI. Do not change the 1.10 judgment loop, status colors, or aggregation precedence. Do not fold Accept into the needs-decision cluster. Do not reset spent on edit. Do not rewrite past records.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Accept | Critic `waiting for approval`; pass for sha256; no later reject | Append `gate-decision` accept; statuses unchanged; graph unchanged | Blob kept |
| Duplicate accept | Same run id + checksum already accepted | No new append; statuses unchanged | 200; no error |
| Accept refused | Critic `needs decision` / `idle`; no pass; latest decision is reject | No append; statuses unchanged | 400 envelope |
| Reject at approval | Critic `waiting for approval`; matching sha256 | Append reject; both idle; notice "Returned to idle."; inspector 360px; sibling untouched | Blob kept; checksum ineligible |
| Reject after accept | Prior accept, then reject same checksum | Append reject; both idle; checksum ineligible | Latest decision wins |
| Edit after reject | Target/critic idle after gate reject; target id + config | Snapshot update; target then critic relaunch; spent kept; rejected checksum still ineligible | Critic id refused |
| Needs-decision reject | Critic `needs decision` | Unchanged Story 1.11 reject path | Accept still refused there |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` -- `decideBodySchema` already allows `accept`|`reject`; `gate-decision` on `openRunRecordSchema`. No body-shape change expected; keep path helpers as-is.
- `apps/runner/src/server.ts` -- `graphCommands.decide` (~471–517): today requires critic `needs decision` and refuses all accept. Widen to `waiting for approval`: pass check = some `checklist-result` whose `sha256s` includes the checksum and `rows.every(r => r.result === 'met')`; latest `gate-decision` for that checksum must not be `reject`; accept appends only (no `setStatus`); reject reuses idle transition + events from 1.11. Keep needs-decision reject; keep refuse accept at needs decision. Helpers: `latestFinishedHash` (~1600), `criticForTarget` (~1315), `runs.append` / `setStatus` / `pushEvent`.
- `apps/runner/src/server.ts` -- `editAndRerun` (~519–586): today requires critic `needs decision`. Also allow when target+critic are `idle` after a `gate-decision` reject for that target's checksum in this run. Reuse `replaceSnapshot`, `enqueueLaunch` / `launchTextRun` skip+`restartCritic`, `configMatches`; do not reset `spent`.
- `apps/runner/src/runs.ts` -- `gate-decision` kind already supported; reuse append-only `sha256s` + `action`.
- `apps/web/src/api.ts` -- `decide` already types `accept`|`reject`; wire Accept through existing client.
- `apps/web/src/canvas.tsx` -- `selectedGate` already true for `waiting for approval` (~979). Add a waiting-for-approval cluster (Accept + Reject) separate from `selectedNeedsDecision` (~1736). Do not show needs-decision three-button cluster at approval. On reject success reuse notice "Returned to idle." After idle-from-reject, offer Edit and rerun (secondary) so instruction changes can post; seed config/checklist like gate drafts without `commitConfig` on the saved graph.
- `apps/web/src/styles.css` -- Add Accept accent control (match `.start` tokens: `--accent` / `--accent-foreground`, 14px/600, 8px pad, 4px radius, ≥24×24); keep Reject as `.decision-action`; reuse `.decision-cluster` attention border `#8A4B08`; focus ring already `outline` + `outline-offset` (~72). Inspector `data-gate` 50% already (~407).
- Tests -- `apps/runner/src/graphs.test.ts` (accept/reject/duplicate/refusal matrix; reject-after-accept; edit-from-idle; sibling; waiting-for-approval decide tests that currently expect 400 ~5207); `apps/web/src/api.test.ts`; `apps/web/src/canvas.test.ts` (Accept styling/presence at approval; no Accept at needs decision; cluster keyboard; notice; width; idle edit control). Do not weaken 1.10/1.11 suites.

## Tasks & Acceptance

**Execution:**
- [x] `apps/runner/src/server.ts` -- Widen `decide` for waiting-for-approval accept/reject rules; extend `editAndRerun` for idle-after-reject; keep 1.11 needs-decision reject and accept refusal.
- [x] `apps/web/src/canvas.tsx`, `apps/web/src/styles.css`, `apps/web/src/api.ts` -- Waiting-for-approval Accept/Reject cluster; Accept accent chrome; Reject secondary; idle-after-reject Edit and rerun; reuse notice and gate width.
- [x] `apps/runner/src/graphs.test.ts`, `apps/web/src/api.test.ts`, `apps/web/src/canvas.test.ts` -- Cover every matrix row and the inspector AC.

**Acceptance Criteria:**
- Given a critic at `waiting for approval`, when the inspector opens, then Accept and Reject appear with the specified chrome, checklist pass rows and artifact/exemplars are visible, and Enter works on both.
- Given Accept with a matching pass, when the runner handles `decide`, then one `gate-decision` accept is appended, statuses stay completed / waiting for approval, and a duplicate accept appends nothing.
- Given Reject at approval (including after a prior accept), when `decide` succeeds, then reject is appended, both go idle, the canvas says "Returned to idle.", Accept is gone, and a sibling is unchanged.
- Given idle after gate reject, when Edit and rerun succeeds, then the snapshot updates as in 1.11, the rejected checksum stays ineligible, and a new output needs its own pass before accept.

## Implementation Notes

## Spec Change Log

## Review Triage Log

- **Accept without a pass has no refusing test** (verification-gap; blind; edge claim; pre-verified, disposition `patch`) — `medium`. `hasPassForChecksum` can be deleted and every existing accept path still passes. Route: `patch`.
- **Idle-after-reject Edit control is never activated** (verification-gap; blind) — `medium`. Presence-only asserts; removing `onClick` still passes. Route: `patch`.
- **Waiting-for-approval Reject Enter is untested** (verification-gap; blind) — `medium`. Reject uses `.click()` only; deleting Reject `onKeyDown` still passes. Route: `patch`.
- **Returned-to-idle polite live region is unasserted** (verification-gap; blind) — `medium`. Text-only check; removing `aria-live="polite"` still passes. Route: `patch`.
- **Edit-after-reject “ineligible” only via checksum mismatch** (blind; verification-gap other) — `medium`. After rewrite, old hash fails `latestFinishedHash` first; same-content re-pass + reject ineligibility is never pinned. Route: `patch`.
- **Vacuous empty-row pass** (edge-case-hunter `hasPassForChecksum`) — `false`. Start refuses empty checklist; judgment always emits one row per item; empty `rows` at approval is unreachable.
- **Stale gate draft when `activeRunId` is null** (edge-case-hunter `canvas.tsx`) — `false`. `activeRunId` is cleared only on unmount; component teardown removes the controls.
- **`latest === 'reject'` while still `waiting for approval`** (verification-gap other) — `false`. Reject always idles the pair; that branch cannot run in product flow.
- **Accept chrome verified only via stylesheet source text** (verification-gap, disposition `defer`) — `low`. Runtime asserts `decision-accept` class; computed-style chrome pinning is heavier than this story’s matrix. Route: `defer`.
- **Artifact/exemplar/50% width unasserted in new approval test** (blind) — `low`, rejected. `selectedGate` / checklist / artifact paths already covered by prior gate tests; not an everyday regression unique to this diff.
- **`api.ts` task overclaims client work** (blind) — `false`. Code Map already said decide typed `accept`; no client change was required.
- **Sprint status vs spec `in-review`** (blind) — `false`. Sprint sync to review is a later workflow step, not a product defect.
- **Code Map still describes pre-change behavior** (blind) — rejected. Fix would edit this build’s spec.
- **IBM Plex `font-family` unasserted** (blind) — `low`, rejected. Cosmetic; family already inherited from shared type styles.

## Design Notes

- Corporate letter "beside" exemplars: keep the existing vertical inspector stack (artifact text + style exemplars), same as prior stories; do not add a two-column layout.
- Accept chrome: new class (e.g. `.decision-accept`) sharing Start accent tokens; Reject stays `.decision-action`; both sit in `.decision-cluster`.
- Duplicate accept: return 200 with the usual decide result and append nothing.
- Idle-after-reject UI: show Edit and rerun only (no Accept / Reject / Raise the bound); runner allows edit when critic is `needs decision` or when both are `idle` with a reject `gate-decision` for that target checksum in this run.
- Pass helper: scan append-only records for `checklist-result` covering the checksum with all `met`; latest `gate-decision` for run+checksum gates accept/reject eligibility.

## Verification

**Commands:**
- `npm test` -- matrix, command-table, and canvas gate tests pass.
- `npm run typecheck` -- all workspaces pass.
