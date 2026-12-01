# Engineering record

Living notes for a reader who was not in the build. Each entry is a step that happened, the decision it locked, and what that choice is for. The product requirements stay in the PRD. This file does not copy them.

## 2026-11-18 — Build from specifications

**Step.** Planning documents were written before any product code.

**Decision.** Implementation follows those specifications. The blueprint `ai_orchestrator_pipeline.md` is background, not the source of truth.

**What this is for.** A later change has a document to obey, and a reader can see why the repository contains specs before it contains a running pipeline.

**Documents.**

- Requirements (final): `_bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md`.
- UX (final): `_bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/`.
- Architecture spine (final): `_bmad-output/planning-artifacts/architecture/architecture-orchestrator-2026-11-18/ARCHITECTURE-SPINE.md`.

Runtime, local model weights, which of the text, image, and vision tiers run locally, and the local adapter wire format are not chosen. They get their own entry when they are.
