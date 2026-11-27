# Epic 3 Context: Leave a record a reader can follow

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

A reader who was absent from the build follows `docs/engineering-record.md` from an empty repository to a run that meets the accepted character text and the accepted character images. Each entry states the step, the decision, and what each technology the running pipeline actually uses is for. The file is what Tai walks through in a hiring conversation. This epic is complete only after Epic 1 and Epic 2 have produced that run.

## Stories

- Story 3.1: Record the step, the decision, and what it is for
- Story 3.2: Follow the record to the game run

## Requirements & Constraints

Keep the record at `docs/engineering-record.md` in the product repository, so a reader opens it there. Keep it separate from the PRD. `addendum.md` explains why the blueprint was set aside and is not a requirement source. `ai_orchestrator_pipeline.md` stays background. The reader reaches the run from this file alone.

Append each later decision after the entries already present. Give every entry a date, the step taken, the decision made, and what that choice is for. Name a technology only when the running pipeline uses it, and say what it is for. Naming components the pipeline does not use does not count as success.

Leave the local runtime, the weights, and which of text, image, and vision is local unchosen until implementation makes the choice, then append that choice. The run this record leads to still has at least one of those three tiers on a local endpoint, and every OpenRouter call on that run carries its hosted cost. The experience draft's laptop defaults — text and vision on OpenRouter, image local — are not a decision until implementation records one.

The destination run is one character: an accepted lore artifact, an accepted dialogue artifact, and an accepted corporate letter, judged by Tai as matching the existing letter style and exported; and an accepted icon plus an accepted portrait for every emotion Tai named, judged as matching the existing art and exported. The path is exemplars Tai attached, text and image steps, named emotions, a retry bound, accept and reject, and a folder Tai chooses. A later run with the same inputs returns completed nodes from cache. When an OpenRouter call fails, nodes that already completed stay completed, and the failed work retries up to the bound and then waits.

Keep this file distinct from the run record. The run record stays the append-only log of one run. This file does not store the prompt, the bible text, or exemplar bytes.

## Technical Decisions

The record is a repository file. It sits with the product tree and is outside the runner data directory. The SQLite file and the blob directory move together; this file does not. The running product does not read or write it. This epic adds no route, no table, and no product code that opens the file.

When implementation chooses them, record which tiers are local, the runtime, the weights, and the local adapter's wire format. The adapter stays inside the gateway. Packs keep calling the gateway port. The only tier names are text, image, and vision. Each route is a local endpoint or OpenRouter, never both, and never a second hosted provider.

Leave out anything the running pipeline does not use. Deferred, and absent unless a later entry records that the pipeline adopted it: BullMQ, Redis, PostgreSQL, pgvector, Langfuse, the Vercel AI SDK, Fastify, Tailwind, a UI kit, and `node:sqlite`. The same exclusion covers a FinOps pack, a native-mobile pack, a second product pack, a batch iterator, and login. The hiring proof is this record plus a domain-agnostic core that a pack registers onto, not an extra domain shipped now.

## UX & Interaction Patterns

The product has no screen for the engineering record. The reader follows the markdown file in the repository. Login, a second approver, FinOps, native mobile, a game-engine importer, and sending a corporate letter are also absent from the product.

## Cross-Story Dependencies

Story 3.1 opens the file and the append-only entry shape. Story 3.2 appends the path from an empty repository to the character run, after those entries, and only once Epic 1 has produced the accepted text and Epic 2 has produced the accepted icon and portraits. Choices about runtime, weights, and which tier is local are written here when those epics make them. This epic does not build the canvas, the gate, export, or the image worker.
