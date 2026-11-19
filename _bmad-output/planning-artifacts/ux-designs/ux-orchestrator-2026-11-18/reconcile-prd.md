# PRD ↔ UX spines reconciliation

Sources: `prd-orchestrator-2026-11-18/prd.md` vs `DESIGN.md` + `EXPERIENCE.md`.  
Dropped = contradicts or omits operator-visible behavior. Rationale-only gaps are not dropped.

## Dropped

| PRD reference | Gap |
|---|---|
| **FR-1** (save Graph) | Saved graphs list and reopen are defined, but no save action or flow for the Operator to persist the Graph from the canvas. |
| **FR-1** (edge contracts) | No feedback when the Operator connects an edge the Core refuses because the upstream output does not satisfy the downstream input contract. |
| **FR-1** (registered Node types) | No palette or placement feedback when a Node type is not registered and cannot be placed. |
| **FR-1** (live Artifact links) | Canvas updates status and token progress, but not Artifact links on Nodes during the Run (text Artifacts are readable on the canvas; image/link behavior on the graph is unspecified). |
| **FR-2** / **UJ-1** (edge case) | After a model or network `failed` state (distinct from `needs decision`), gate-actions and state patterns do not define how the Operator starts that Node again on its own without discarding the rest of the Graph. |
| **FR-3** (no World Bible) | No UI marking that outputs from a Run without a World Bible are not canon-checked. |
| **FR-4** (Corporate Letter + letter exemplars) | Letter Style Exemplars are attachable, but only **image-compare** defines side-by-side exemplar presentation; Corporate Letters are not shown beside letter exemplars for voice and format judgment. |
| **FR-8** / **§8 Integrity** | No operator-visible treatment when an Artifact read-back does not match its checksum (failed read). |
| **§10** / **§6.2** (retention) | Artifacts remain until the Operator deletes them, but no delete or artifact-management behavior appears in the spines. |

## Landed (FR ids)

FR-1 (partial: author, connect, start Run, statuses, inspector inputs, token progress, list/open graphs), FR-2 (partial: cache, sibling durability, cache hosted cost), FR-3 (partial), FR-4 (partial: kinds readable on canvas pre-gate), FR-5, FR-6, FR-7, FR-8 (partial: export, folder choice), FR-9, FR-10, FR-11, FR-12 (v1 single Pack; no contradictory operator surface), FR-13 (out of product UI).

**UJ-1:** Landed except the `failed`-state recovery gap above.  
**§8 / §9 qualitative (UX-facing):** Landed for durability, critic bounds, deterministic geometry, route/cost visibility, style judgment at gates, single user, no login, no budget block, Corporate Letters as fiction, tier routing and credential clearing.