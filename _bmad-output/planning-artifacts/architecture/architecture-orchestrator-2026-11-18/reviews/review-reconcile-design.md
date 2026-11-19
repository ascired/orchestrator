# Reconcile review — DESIGN.md against the architecture spine

Reviewer role: reconcile. The spine was not edited.

- Design: `_bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/DESIGN.md` (status: final)
- Spine: `_bmad-output/planning-artifacts/architecture/architecture-orchestrator-2026-11-18/ARCHITECTURE-SPINE.md` (status: draft)

DESIGN.md is the visual identity. This review reports only decisions in that file that, if left out of the spine, would make two implementers build incompatible product behavior. Color, type, radius, spacing, elevation, and hit-target size are out of scope. The spine is also checked for a wrongful freeze of visual tokens, fonts, Tailwind, or a named UI kit.

## Visual system

The spine does not freeze a visual system.

- No palette, IBM Plex, radius, spacing, shadow, or light-only rule appears in the invariants, the stack, or the seed.
- The stack pins the graph view library `@xyflow/react` as an assumption (AD-3) and says it is not the store. That is a canvas library, not a component kit and not a token set.
- Deferred names Tailwind and a UI kit among technologies this product does not adopt. They are not stack rows and they are not required.
- DESIGN.md’s own rule, “No named UI kit. This file is the visual identity,” still holds.

These DESIGN.md choices stay in the visual identity and are correctly absent from the spine: hex colors and which status uses which hue, accent reserved for the start and accept fills, attention reserved for the gate cluster, local and hosted reserved for the route words, IBM Plex Sans and IBM Plex Mono, the 4/8/12/16/24/32 scale, the 360px inspector and the 50% review width, stacking on a narrow window, light-only, flat elevation, 2/4/6px corners, the dashed stroke, the 2px focus ring, WCAG pairings, and the 24×24 CSS pixel minimum.

## Behavioral decisions the spine already keeps

Two implementers who follow the spine agree on these DESIGN.md behaviors:

| DESIGN.md decision | Where the spine keeps it |
| --- | --- |
| One operator, no login, no second role, game pack only | AD-1, AD-18 |
| Status words are exactly idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, failed | AD-9 and the naming convention |
| The short delta on a node is the critic reason; token counts are available to the canvas | State convention: `{ runId, nodeId, status, delta, tokenIn, tokenOut }` |
| “Checklist passed” is the waiting-for-approval state, so the canvas can say that from the status word without a second vocabulary | AD-9, AD-10 |
| Accept is only at waiting for approval; it is refused from needs decision; no timer and no second approver | AD-10 |
| At needs decision the operator can reject, edit and rerun, or raise the bound | AD-2 command set, AD-7, AD-10 |
| The operator does not draw the critic return; it exists when `targetNodeId` is set and it is not a data edge | AD-4 |
| Same-person and style match stay with the operator; the product stores no identity score | AD-10 |
| Tiers are text, image, and vision; each route is local or OpenRouter | AD-13 |
| The run record shows tier, local versus OpenRouter, and hosted cost, including 0 for local and cache hits | AD-8 |
| A generative node exposes instruction and emotions; a critic exposes checklist, bound, and `targetNodeId` | AD-11, AD-16 |
| Image compare and magnify exist once in the web app | AD-16 |
| One world-bible version is pinned, or none | AD-2, AD-12 |
| Export copies accepted artifacts; the engineering record is not a screen; model weights are not a product rule | AD-13, AD-17, AD-18 |

## Findings

### 1. High — Prior runs and the run record have no command

DESIGN.md `prior-run-row` is one prior run of a saved graph, and the row shows that run’s route and hosted cost. DESIGN.md `run-record` shows the tier of each generative call, local versus OpenRouter, and hosted cost.

AD-8 defines those fields on `model-call` entries. AD-2 closes the command set. That set has `list graphs` and `subscribe to status`. It has no command to list runs of a graph and no command to read a run record. The live stream is `{ runId, nodeId, status, delta, tokenIn, tokenOut }`, which has no tier, mode, or hosted cost.

The canvas may only render what a command returns, and `packages/contracts` is the one route table. Two implementers will each add a different read for the same screen.

**Fix:** Add two commands to the AD-2 set, and to the route table: `list runs` for a graph id, and `read run record` for a run id. Each prior-run row is one run. The record payload is the AD-8 entries already defined: time, artifact sha256s, tier, `local` or `openrouter`, hosted-cost decimal string, currency or null, token counts. It still omits the prompt, the bible text, and exemplar bytes. Do not add a second cost field on the graph document.

### 2. Medium — Dialogue tone and era have two incompatible readings

DESIGN.md `canvas` says the dialogue delta names tone and era when the world bible states them. DESIGN.md `image-compare` places a dialogue artifact beside that tone and era. The same file’s delta rule is otherwise the missed checklist reason, or that the checklist passed.

The spine sets `delta` to the critic reason or null. Deferred says a structured bible schema is out of scope and that tone, era, and letter voice are checklist items. AD-12 says the kernel does not parse the bible. Neither sentence tells the canvas what to show on a dialogue compare.

One implementer will parse tone and era out of the bible blob into new fields. Another will show only the critic reason and never name them. Those are different review surfaces for the same artifact.

**Fix:** Add one rule beside AD-12 and the state convention. Tone and era are not kernel fields and they are not parsed from the bible blob. On a dialogue artifact, the inspector compare shows the pinned bible text, when a version is pinned, beside the artifact. The canvas delta stays the critic reason, or is empty when the status is `waiting for approval` (that status is the pass). Checklist items the operator wrote for tone, era, or letter voice appear as checklist text and, on a miss, as the critic reason. Do not add a tone or era column.

### 3. Low — Full exemplar compare can land on the canvas or in the inspector

DESIGN.md’s do/don’t table and the canvas and inspector components split the review: the canvas shows the status word and the short delta; the full side-by-side, including native size and the magnified view, is the inspector. AD-16 puts text compare, image compare, and magnify in `apps/web` once. It does not say they are inspector views, so one web implementer can draw the full compare on the node.

The runner contract stays the same either way. This is a product-surface split inside the one web app, which is why it is low.

**Fix:** Add one sentence to AD-16. The canvas node shows the status word and `delta` only. Text compare, image compare, and magnify render in the inspector.

## Verdict

GAPS — critical 0, high 1
