---
title: Universal AI DAG Orchestrator — addendum
status: final
created: 2026-11-18
updated: 2026-11-18
parent: prd.md
---

# Addendum: Universal AI DAG Orchestrator

Material that is true and useful, and that does not belong in the PRD's requirement narrative. The PRD is `prd.md` in this folder. Source blueprint: `ai_orchestrator_pipeline.md`. Extract used while drafting: `extract-pipeline.md`.

## 1. Why this file exists

Tai wants to understand every technology in the product and be able to rebuild this kind of system from a customer's requirements. The hiring-facing writeup is the engineering record in the product repository (PRD FR-13), not this file. This addendum keeps the blueprint stack, the deferred packs, and the mechanism notes so a later architecture pass can accept, swap, or drop them. Nothing here is a committed requirement unless `prd.md` already states the capability in product language.

## 2. Infrastructure Tai named

- A local machine for the runner, for deterministic steps (crop, resize, background removal), and for whichever local models fit there.
- Local generative models, stood up during implementation, for one or more tiers of the game pipeline (PRD FR-10, SM-4). Runtime and weights are an implementation choice, recorded in the engineering record. The PRD does not pick them.
- OpenRouter for every generative tier that is not assigned to a local endpoint. The blueprint names no model vendor. This key is Tai's.
- An Ubuntu VPS, available when a worker or a local model needs a server.
- Other cloud hosting, allowed only when neither the local machine nor the VPS can do the job.

Options left open for the local runtime, to be chosen in implementation rather than in the PRD: a local OpenAI-compatible server, Ollama, or another process that exposes an endpoint the Gateway can call. Image tiers and text tiers may differ. A tier that stays on OpenRouter is a valid outcome. A game pipeline in which every generative tier is hosted is not.

## 3. Blueprint stack (proposal, not a requirement)

The blueprint presents this as the chosen implementation. Several rows are still alternatives inside the source.

| Layer | Blueprint choice | Note |
| :--- | :--- | :--- |
| Canvas | React, TypeScript, `@xyflow/react`, Zustand, TailwindCSS | Live status over WebSocket or SSE. |
| Runner | Node.js, TypeScript, Fastify or Hono, BullMQ, Redis, Zod, Vercel AI SDK | Fastify versus Hono is unresolved in the source. |
| Deterministic worker | Python 3.12, FastAPI, Pillow, OpenCV, Rembg | Image geometry. Pandas, Polars, OpenPyXL, and ReportLab are for the deferred finance pack. |
| Data | PostgreSQL with pgvector, or SQLite with sqlite-vec | Source allows either. Binaries on local disk or S3-compatible storage (MinIO is named). v1 attaches the World Bible to the Run in full (PRD FR-3). The vector columns have no v1 job. |
| Observability | Langfuse, plus an internal audit log | The audit capability is FR-9. Langfuse is a blueprint tool choice. |
| Repo shape | Monorepo: `packages/core-types`, `packages/nodes-gamedev`, `apps/web`, `apps/bff`, `apps/python-worker` | `packages/nodes-finops` and `packages/nodes-mobile` are the deferred packs. |

Contracts the blueprint already sketches, still technical: `ArtifactRef` (id, mime, storage URI, SHA-256, optional meta), `ExecutionContext`, `NodePluginDefinition`, `NodeRegistry`. Model tiers in the source are `fast`, `reasoning`, `vision`, and `codegen`. No vendor names.

## 4. Mechanisms the architecture pass should keep in view

These are the blueprint's answers to the PRD's quality bars. They are one way to satisfy the FRs, recorded so the rationale is not lost.

- **Content-addressed Node cache.** Cache key is a hash of the Node's inputs. Unchanged inputs replay stored outputs. This is how FR-2 and the "zero hosted cost on a cache hit" consequence can be met.
- **Artifact references on the queue.** Nodes pass `ArtifactRef`, not file bytes, so the queue is not the blob store. This is how FR-8's "bytes stay out of the queue" consequence can be met.
- **Schema at the Pack boundary.** The blueprint uses Zod schemas on inputs and outputs, and rejects duplicate or unknown Node types at registration. This is a candidate implementation of FR-1 and FR-12.
- **Critic loop.** The game critic in the blueprint (`VisionCriticNode`) returns `passed`, a defect list, and a suggested prompt fix, then the generator runs again. The PRD adds a bound and a Human Gate, which the blueprint does not specify.
- **Domain injectors.** The blueprint's game node `LoreInjectorNode` supplies canon, palette, and tone. The PRD generalizes that to a World Bible version pinned on the Run (FR-3), covering text and image Nodes.
- **Style exemplars.** Tai already has letters and art in the game, and new outputs must keep that style (PRD FR-3, FR-7). The architecture pass chooses how those files reach the model. For letters, the likely shape is including the exemplar text in the prompt. For images, the likely shape is a reference-image input on the OpenRouter image call. Neither technique is chosen here. The product requirement is that the Operator attaches the files and judges the result. The product does not crawl the game folder.

## 5. Game Pack nodes worth carrying into architecture

Useful mapping from the blueprint's game catalog to v1 outputs. Names are source names, not PRD terms.

| Blueprint node | v1 role |
| :--- | :--- |
| `LoreInjectorNode` | Supplies the World Bible to the Run. |
| `PromptCompilerNode` | Turns an idea plus canon into structured text and a visual prompt. v1 Artifacts are lore, dialogue, and Corporate Letters. Biography and stats are not v1 Artifacts. The visual prompt can stay an internal step of image generation. Corporate Letters are a text kind the blueprint does not name. |
| `ImageGeneratorNode` | Icons and portraits. The source names Draft and Production modes. The PRD leaves those modes out of v1. |
| `PixelProcessorNode` | Deterministic background removal, crop, resize, centering, and, only when the Operator sets them, palette lock and sheet packing. |
| `VisionCriticNode` | Critic for icons and portraits. Text needs a check too. The blueprint's critic is visual. A text check against the World Bible is a gap for the architecture pass. |
| `Core.HumanGate` | Accept or reject. The blueprint's art-director view (zoom, export into the game folder) is the only view v1 needs. |
| `Core.Input` | Entry of an idea or a file. Behavior beyond the name is unspecified in the source. |
| `Core.BatchIterator` | Out of v1. Emotion lists are one Run under FR-5, not this node. |

## 6. Deferred packs (rationale, not scope)

Tai's first use is the game. The blueprint's other two packs are recorded here so a later architecture or a customer-shaped Pack does not have to re-read the blueprint from scratch. They are non-goals in `prd.md` §5.

**FinOps pack.** Ingest from a folder or from mail: PDF invoices, act scans, and 1C/CSV statements. A vision model extracts an invoice to a strict schema. Deterministic code checks line arithmetic and VAT and flags price anomalies against history. Outputs are a spreadsheet and a tax-declaration file. The source's examples are Russian documents (УПД, 1C, kopecks). Jurisdiction is not decided. The overview says the finance critic automatically sends rejects back for rework, in the same sentence as the other critics. The later catalog never draws that return edge and never gives finance a suggested fix. Human approval of the discrepancy table is also stated. Both are in the source. The return loop is not specified.

**Native mobile pack.** One screen specification becomes parallel SwiftUI and Jetpack Compose branches. Design tokens and an architecture standard (the source says "for example MVI or KMP" and does not pick) are injected first. Deterministic packaging builds `Assets.xcassets` and Android densities. Compilers (`swiftc`, `kotlinc`) send errors back to the codegen branch without a person. Headless screenshots (Paparazzi or Roborazzi on the JVM for Android, a macOS worker for iOS) then go to a vision critic that can target only the branch that drifted. The source disagrees with itself about whether a Git pull request opens automatically or only after a mobile-lead review.

Both packs are why FR-12 exists. Building either one before the game pipeline exports accepted files is the counter-metric SM-C1.

## 7. Study list for the engineering record

FR-13 requires the Engineering record at `docs/engineering-record.md` in the product repository. That file, not this addendum, is what Tai walks in an interview. As each technology is actually adopted, the record gets the step, the decision, and a plain explanation. The list below is a seed, not an instruction to adopt every row.

Technologies named by the blueprint or by Tai's infrastructure:

- Graph UI: React Flow, a client store, a live status stream.
- Orchestration: a TypeScript HTTP service, a durable queue, retries isolated per Node, schema validation at plugin edges.
- Models: a gateway with tiers, structured output, at least one local endpoint in the game pipeline, OpenRouter for the other tiers, per-Run cost. The runtime and the weights are chosen during implementation and written into the engineering record.
- Files: content-addressed blobs, checksums, references instead of inline bytes.
- Deterministic media: Python image processing for crop, resize, and background removal.
- Audit: an append-only run log keyed by run id and checksum.
- Deferred, learn when a customer asks: spreadsheet and PDF generation, compiler-in-the-loop codegen, headless UI snapshots.

## 8. Source tensions left unresolved on purpose

The blueprint conflicts with itself in a few places. v1 does not need them settled. They are recorded so a later edit does not "fix" the PRD by picking a side silently.

- The finance report node has two names (`ReportAndTaxBuilderNode` and `TaxAndReportBuilderNode`).
- The mobile compiler is one node in prose and two nodes in the diagram.
- Critic screenshot filenames differ between prose and the diagram (`ios_screen.png` versus `ios_preview.png`).
- The finance critic is `MathReconciler` in the overview and `MathAndAnomalyReconcilerNode` later.
- Phase order in the blueprint is core, then game, then finance, then mobile, over six weekends. That sequence is a build sketch, not the PRD's scope cut. The scope cut is Tai's: game outputs first.
