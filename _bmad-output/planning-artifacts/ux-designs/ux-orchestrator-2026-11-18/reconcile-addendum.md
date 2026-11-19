# Addendum ↔ UX spines reconciliation

Sources: `prd-orchestrator-2026-11-18/addendum.md` vs `DESIGN.md` + `EXPERIENCE.md`.  
Rule: addendum material counts as a **drop** only when the addendum states operator-visible behavior the spines omit or contradict **and** `prd.md` already states that capability in product language. Mechanism, stack, and explicitly non-binding notes go under **Kept out on purpose** (not drops).

## Real drops

**Count: 0**

The addendum’s operator-facing claims that the spines omit or contradict are either blueprint-only (Human Gate bundling export with zoom), implementation mechanisms (critic prompt fix, transport, cache, refs), or deferred non-goals (FinOps, mobile, BatchIterator, draft/production modes). Where the PRD requires operator-visible behavior the addendum restates—attach Style Exemplars and judge, World Bible version choice, critic checklist and bound, Human Gate accept/reject, magnified image compare, export to a chosen folder, tier routing—the spines land or intentionally follow `prd.md` over the blueprint. PRD-backed gaps that exist against the spines alone (for example save Graph, edge refusal feedback, letter exemplar side-by-side) are **not** stated in the addendum as operator UX; see `reconcile-prd.md`.

## Kept out on purpose

- Addendum opening rule: nothing here is a requirement unless `prd.md` already states the capability.
- Tai’s infrastructure layout: local runner, local generative runtimes, OpenRouter key, Ubuntu VPS, optional other cloud—implementation and deployment, not spine contracts.
- Blueprint stack table (§3): React, TypeScript, xyflow, Zustand, Tailwind, Node/Fastify/Hono, BullMQ, Redis, Python worker, PostgreSQL/pgvector vs SQLite, MinIO, monorepo app split.
- Live status over WebSocket or SSE (canvas row)—transport mechanism; spines specify live status without naming a channel.
- Langfuse and internal type contracts (`ArtifactRef`, `ExecutionContext`, `NodePluginDefinition`, `NodeRegistry`)—engineering record terrain, not operator screens.
- Model tier labels `fast`, `reasoning`, `vision`, `codegen`—gateway routing vocabulary, not v1 Tier UI (text, image, vision only).
- Content-addressed node cache, artifact references on the queue, Zod at the Pack boundary—FR satisfaction paths, not prescribed chrome or copy.
- Critic loop returning a suggested prompt fix after a defect list—blueprint retry shape; PRD/spines use checklist met/missed with a written reason and Human Gate.
- How letter or image exemplars reach the model (prompt text vs reference image on OpenRouter)—implementation choice; product rule (attach files, judge, no folder crawl) is in the spines.
- Separate blueprint `VisionCriticNode` and the noted text-vs–World-Bible check gap—architecture follow-up; PRD critic is operator-written checklist on text and image Nodes.
- `ImageGeneratorNode` Draft/Production modes—PRD non-goal; spines explicitly exclude draft/production controls.
- `Core.BatchIterator` and unrelated batch over a folder—out of v1; emotion list is one Run under FR-5 in the spines.
- Blueprint Human Gate art-director view that bundles zoom with export into the game folder—the spines separate Human Gate inspection from canvas export per FR-7/FR-8.
- `Core.Input` “idea or file” beyond the name—source unnamed; spines cover instruction, exemplar attach, and emotion list without adopting the blueprint node name.
- Deferred FinOps and native-mobile packs and their internal blueprint tensions—`prd.md` §5 non-goals; spines list them as not screens.
- Engineering record study list (§7)—seed for `docs/engineering-record.md`, not product UI (FR-13 out of product).
- §8 blueprint self-inconsistencies (finance/mobile naming, phase weekend sketch)—record only, not v1 operator behavior.