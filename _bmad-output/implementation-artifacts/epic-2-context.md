# Epic 2 Context: Accept the character's icon and emotion portraits

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Enable the operator to generate, review, and export a character's icon and per-emotion portraits on the same graph canvas used for text, with optional deterministic local image geometry processing (background removal, crop, center, resize, palette, pixel-grid, and atlas packing). This completes the character asset pipeline by adding `game.icon`, `game.portrait`, `game.pixel`, the Python image worker (`apps/worker`), and grouped portrait review in the inspector.

## Stories

- Story 2.1: Produce one icon from an instruction
- Story 2.2: Produce one portrait per named emotion
- Story 2.3: Judge one character's portraits together
- Story 2.4: Apply geometry on this machine

## Requirements & Constraints

- **Icon & Portrait Generation**: Generate one `image/png` icon per instruction (`game.icon`) and one `image/png` portrait per named emotion for a character (`game.portrait`), using the pinned World Bible, image style exemplars (`image/png` MIME), and any connected optional image input.
- **No Automated Identity Scoring**: Same-person, face, costume, and style-exemplar consistency are the operator's judgment. Never compute, store, or display an identity score.
- **No Quality Modes**: Draft vs. production quality is not a control.
- **Deterministic Local Geometry**: Background removal, crop, centering, resize, palette quantization, pixel-grid, and atlas packing run only when explicitly configured on `game.pixel`, execute deterministically on the operator's machine (or configured worker host), and never invoke a model. Upstream generative nodes must not claim or report those operations as done.
- **Strict Package & Process Isolation**: `packages/pack-game` must not import `packages/core`, `apps/worker`, or worker libraries; `packages/core` must not import `packages/pack-game`; `apps/web` must not import `packages/pack-game` (the UI renders from published JSON Schema draft 2020-12 and media types).
- **No Second Store or Export Path**: Images use the existing blob store, SHA-256 checksum verification, per-checksum human gate, and export pipeline. Do not scan game directories, prescribe a game-folder layout, or add batch export.

## Technical Decisions

- **`game.icon` (`packages/pack-game`)**: Config schema (JSON Schema draft 2020-12) has `instruction` (string) only—no checklist, retry bound, emotions, geometry, quality, or route fields. Ports: optional `image` in, required `image` out (`image/png`). Does not implement `split`. Calls `callGateway` on tier `image` with `parts` containing `{ text: instruction }`, pinned bible `{ sha256 }` (if present), image exemplar `{ sha256 }` parts, and connected input `{ sha256 }` (if present). Fails if gateway returns anything other than 1 ref. Sets no custom `meta` keys (`meta.canonChecked` is set by the runner).
- **`game.portrait` (`packages/pack-game`)**: Config schema has `character` (string, minLength 1) and `emotions` (array of strings, minItems 1, each minLength 1, preserving authored order and duplicates). Ports: optional `image` in (copied to every child), required `image` out. Implements `split(config)` returning one `{ config: { character, emotions: [emotion] }, meta: { character, emotion } }` per entry in authored order without sorting or deduplicating. Child executions call `callGateway` on tier `image` with `{ text: character }`, `{ text: emotion }`, bible, image exemplars, and optional input, requiring exactly 1 output ref per child.
- **`game.pixel` (`packages/pack-game`)**: Uses the shared geometry JSON Schema from `packages/contracts`. Ports: required `image` in, required `image` out. No `split`, no `callGateway` call, no `meta.canonChecked`, no `model-call` record, and no local model concurrency permit.
- **Gateway & Routing**: Every `parts` entry in a gateway request must contain either `text` or `sha256`, never both. Local `image` routes hit the configured base URL, record hosted cost `0` with `null` currency, and count only against the `image` tier's local concurrency limit. OpenRouter `image` routes fail with `credential-missing` before opening a socket if no credential is set. Unset routes fail without guessing a host.
- **Python Geometry Worker (`apps/worker`)**: Python 3.14.10 with FastAPI 0.164.0, Uvicorn 0.54.0, Pydantic 2.14.3, Pillow 13.0.0, opencv-python-headless 5.1.0.95, rembg 2.0.87, and onnxruntime 1.32.0. Exposes `POST {baseUrl}/run` accepting `multipart/form-data` with `source` (raw bytes) and `ops` (JSON array of `{ op, ...settings }`), validated against a copy of the `packages/contracts` geometry schema.
- **Geometry Ops & Determinism**: Allowed ops in runner-emitted order: `remove-background` (included only when `true`), `crop` (`x, y, width, height`), `center` (`width, height`—keeps source pixels unscaled), `resize` (`width, height`), `palette` (list of `#rrggbb` lowercase hex strings; any other spelling fails), `pixel-grid` (`cellSize`), `atlas` (`columns, cellWidth, cellHeight`). The worker applies `ops` strictly in received order, returns raw `image/png` bytes, persists nothing, computes no hashes, and makes no callbacks. Identical `source` bytes and `ops` JSON must yield byte-identical output. An empty `ops` list skips the worker and returns the input ref.

## UX & Interaction Patterns

- **Node & Inspector Presentation**: `game.portrait` renders once on the canvas displaying the authored emotion list (IBM Plex Sans 12px weight 600, line-height 1.3, letter-spacing 0.04em) with no checklist or retry bound. Inspector exemplar lists for image nodes show only image exemplars, each labeled `"style exemplar"`.
- **Image Compare**: Keyed once by media type `image` in the inspector, showing the PNG at native size (IBM Plex Mono 13px weight 400) and magnified beside its image style exemplars. Uses flat `surface-raised` chrome, 1px `line` border, 4px corners, no drop shadow, controls at least 24×24 CSS px, and respects reduced-motion preferences. Corrupt/missing blobs display `"Checksum did not match."`; unpinned bible outputs display `"Not canon-checked."`.
- **Grouped Portrait Gate Sheet**: When any child of a `game.portrait` parent is in `waiting for approval` or `needs decision`, opening the parent's inspector or any child's artifact link opens a 50%-width sheet (including when stacked below the canvas if space permits) showing all children of that parent in child-index order, with image style exemplars shown once in start order. Each child's accessible name is `"{emotion} artifact"`, and the sheet displays `"Same person is your call."` (omitted outside those gate states and omitted on `game.icon`). Children without an output ref yet show their own status word and no image.
- **Per-Child Gate Actions**: Gate actions remain per-child checksum (no bulk accept). `waiting for approval` shows checklist rows with `Accept` and `Reject`. `needs decision` shows checklist rows with missed reasons plus `Reject`, `Edit and rerun` (targeting that child's generative `executionId`), and `Raise the bound` (targeting that child's critic clone `executionId`), with `Accept` absent.

## Cross-Story Dependencies

- **From Epic 1**: Relies on `split(config)` child expansion and `core.critic-vision` cloning, per-checksum human gate and export, canonical cache keying, tier-route snapshotting with per-tier local concurrency limits, the `packages/contracts` geometry schema, and the runner's empty-ops passthrough rule for `game.pixel`.
- **Within Epic 2**: Story 2.1 establishes the media-type-keyed image compare in `apps/web`, which Stories 2.2 and 2.3 reuse; Story 2.3 builds the grouped gate sheet on top of Story 2.2's `game.portrait` split children; Story 2.4 implements `apps/worker` and `game.pixel` against the geometry schema and worker-call contract.
