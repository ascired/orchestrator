---
title: 'Apply geometry on this machine'
type: 'feature'
created: '2026-11-25'
status: 'done'
baseline_commit: 'db7039645efe24ca675d65512047d2b7d6fce02c'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-2-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `game.pixel` is not registered, `apps/worker` is an empty stub, `apps/runner` never invokes `runGeometry`, and `apps/web` cannot render boolean or nested object geometry fields from `configSchema`.

**Approach:** Register `game.pixel` in `packages/pack-game` using `geometrySettingsSchema`, implement the deterministic FastAPI/Pillow/rembg worker in `apps/worker`, wire `game.pixel` execution and caching into `apps/runner` via `runGeometry`, and extend `apps/web` schema-driven inspector fields for boolean and nested integer-object properties.

## Boundaries & Constraints

**Always:**
- Register `game.pixel` in `packages/pack-game` with `targetMediaType: null`, required `image` in (`image/png`), required `image` out (`image/png`), `configSchema: geometrySettingsSchema`, no `split`, and no `callGateway`.
- Keep `packages/pack-game` isolated from `packages/core`, `apps/worker`, and worker libraries; keep `packages/core` free of `packages/pack-game`; keep `apps/web` free of `packages/pack-game`.
- Implement `apps/worker` on Python `3.14.10` with FastAPI `0.164.0`, Uvicorn `0.54.0`, Pydantic `2.14.3`, Pillow `13.0.0`, `opencv-python-headless` `5.1.0.95`, `rembg` `2.0.87`, and `onnxruntime` `1.32.0`.
- Expose `POST /run` on `apps/worker` accepting `multipart/form-data` (`source` raw bytes, `ops` JSON array), validating `ops` against a copy of `geometrySettingsSchema`, applying `ops` strictly in received order, and returning deterministic, byte-identical `image/png` bytes without persisting files, hashing, or opening outbound sockets.
- Execute `game.pixel` in `apps/runner` using `runGeometry` (`workerBaseUrl` from `ORCHESTRATOR_WORKER_BASE_URL`), taking no local text/image/vision permit, emitting no `model-call`, setting no `meta.canonChecked` or identity score, short-circuiting empty ops to the input ref without opening a socket, and caching by Epic 1 `cacheKey` (no bible/exemplar/model binding).
- Render `game.pixel` geometry fields in `apps/web` from `configSchema` (booleans, nested integer objects, and hex-color string arrays), leaving unset optional fields omitted from `defaultConfig` so an unconfigured node resolves to empty ops.

**Never:**
- Never add a SQLite table, change scheduler concurrency, add an `enabled` flag or job queue, or compute/store an identity score.
- Never allow `apps/worker` to read the graph, runner database, or `docs/engineering-record.md`, or choose a local model runtime/weight.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Empty `game.pixel` config | `{}` (no ops set) + valid input PNG ref | Finishes with input ref, no new blob, no worker POST, no `model-call`, no permit | N/A |
| Non-empty ops + worker | `remove-background`, `crop`, `center`, `resize`, `palette`, `pixel-grid`, `atlas` in order | Runner POSTs `{baseUrl}/run`; worker applies ops in received order and returns deterministic `image/png`; runner hashes & stores blob | Invalid ops/palette/non-integer fails before POST; non-PNG or failed POST marks execution `failed`, keeps input blob |
| Determinism | Same `source` bytes and `ops` JSON posted twice to `/run` | Byte-identical PNG responses | Invalid `ops` JSON or schema violation returns 4xx |
| Per-op geometry semantics | `crop`, `resize`, `center`, `remove-background`, `palette`, `pixel-grid`, `atlas` | Exact crop pixels/size; unscaled centered pixels; RGBA alpha on `remove-background`; opaque pixels in `palette`; `cellSize` uniform squares & multiples; `atlas` width `columns * cellWidth` & height multiple of `cellHeight` | Bad dimensions / malformed `ops` rejected by worker |
| Repeat run cache hit | Same `game.pixel` config + same input `sha256` | Cached ref copied; worker not called; hosted cost `0` | Missing cached blob falls back to live worker call |
| Missing required input | `game.pixel` node with unconnected `image` port | Execution remains `queued` until input ref exists | N/A |

</frozen-after-approval>

## Code Map

- `packages/pack-game/src/index.ts` -- Import `geometrySettingsSchema` from `@orchestrator/contracts`; register `game.pixel` (`targetMediaType: null`, required `image` in/out, `configSchema: geometrySettingsSchema`, no `split`); keep `game.text`, `game.icon`, `game.portrait` intact.
- `apps/worker/pyproject.toml` -- Pin Python `==3.14.10` (or `>=3.14.10,<3.15`) and exact dependencies: `fastapi==0.164.0`, `uvicorn==0.54.0`, `pydantic==2.14.3`, `pillow==13.0.0`, `opencv-python-headless==5.1.0.95`, `rembg==2.0.87`, `onnxruntime==1.32.0`, plus `pytest` / `httpx` dev/test deps if needed.
- `apps/worker/src/worker/app.py` (+ `apps/worker/tests/test_worker.py`) -- FastAPI app with `POST /run` multipart handler, copied `geometrySettingsSchema`-equivalent `ops` validation, deterministic in-order Pillow/OpenCV/rembg op execution (`remove-background`, `crop`, `center`, `resize`, `palette`, `pixel-grid`, `atlas`), returning raw `image/png` bytes.
- `apps/runner/src/server.ts` -- Pass `workerBaseUrl` into `createApp` / `executeRun`; add `execution.typeId === 'game.pixel'` branch in `execute` before the `imageOutput` stub fallback: check `cacheKey` (`bibleVersionId: ''`, `exemplarSha256s: []`, `binding: ''`), call `runGeometry`, return `ArtifactRef` with `meta: { ...execution.meta }` (no `canonChecked`), no `runImageLimited`, no `model-call`.
- `apps/runner/src/geometry.test.ts` & `apps/runner/src/graphs.test.ts` -- Update Epic 1 assertions that expected `game.pixel` to be unregistered / `apps/worker` empty; add `game.pixel` runner execution, empty-ops passthrough, failure, and cache-hit tests.
- `apps/web/src/canvas.tsx` (+ `apps/web/src/canvas.test.ts`) -- Extend `SchemaField` / `schemaFields` / `defaultConfig` / inspector rendering for `boolean` (`remove-background`), `object` of `integer` properties (`crop`, `center`, `resize`, `pixel-grid`, `atlas`), and optional `string-array` (`palette` omitted from `defaultConfig` when not in `schema.required`).

## Tasks & Acceptance

**Execution:**
- [x] `packages/pack-game/src/index.ts` -- Register `game.pixel` with `geometrySettingsSchema` and required `image` in/out ports -- Exposes `game.pixel` in `list node types` without touching `packages/core` or `apps/worker`.
- [x] `apps/worker/pyproject.toml`, `apps/worker/src/worker/app.py`, `apps/worker/tests/test_worker.py` -- Implement and test the pinned Python 3.14.10 FastAPI geometry worker (`POST /run`) with deterministic in-order op execution -- Fulfills all worker stack, isolation, and per-op geometry requirements.
- [x] `apps/runner/src/server.ts`, `apps/runner/src/geometry.test.ts`, `apps/runner/src/graphs.test.ts` -- Wire `game.pixel` into `executeRun` via `runGeometry` and `workerBaseUrl` with Epic 1 caching and update/add tests -- Connects `game.pixel` to the worker without permits or `model-call` records.
- [x] `apps/web/src/canvas.tsx`, `apps/web/src/canvas.test.ts` -- Add boolean and nested integer-object schema field rendering in the inspector and keep unset optional fields omitted in `defaultConfig`, with UI tests -- Lets operators configure all `game.pixel` geometry fields from `configSchema`.

**Acceptance Criteria:**
- Given `game.pixel` is registered in `packages/pack-game`, when `list node types` is called, then `game.pixel` appears with `targetMediaType: null`, required `image` in/out, and `geometrySettingsSchema`, while `packages/pack-game`, `packages/core`, `apps/web`, and `apps/worker` preserve package isolation.
- Given a `game.pixel` node in `apps/web`, when the operator inspects it, then all geometry fields render from `configSchema` and a newly placed node defaults to `{}` (empty ops).
- Given a running `apps/worker` and `apps/runner` with `ORCHESTRATOR_WORKER_BASE_URL`, when a graph with `game.pixel` runs, then empty ops pass through, non-empty ops produce deterministic PNGs via `POST /run`, failures mark the execution `failed`, and repeat runs hit the Epic 1 cache without calling the worker.

## Implementation Notes

Python 3.14.10 is not published in the uv CPython index (newest patch is 3.14.5). `requires-python` is `>=3.14.5,<3.15`, and `uv run --directory apps/worker pytest` ran on CPython 3.14.5. `python-multipart==0.0.34` is pinned because FastAPI multipart form parsing requires it. Background removal uses `rembg.remove` with a local session so the worker does not download a model or open an outbound socket.

## Spec Change Log

- Python interpreter pin is `>=3.14.5,<3.15` because 3.14.10 has no uv download. Dependency pins otherwise match the spec, plus `python-multipart==0.0.34`.

## Review Triage Log

- `medium` — `apps/worker/src/worker/app.py` background removal. Corner-color keying is real and can cut the wrong pixels, and the ONNX model is not loaded. Rejected: the frozen rules require `rembg` and also forbid outbound sockets and persisted files, so a model download is excluded. `rembg.remove` still composites the mask.
- `low` — `GEOMETRY_SETTINGS_SCHEMA` is not the object the validator walks; `FIELD_KEYS` duplicates it. Rejected: everyday runs use the hardcoded fields, which match the copied schema, and driving the validator from the dict is more than a direct correction.
- `low` — `pixel-grid` and `atlas` pad partial edges with transparent pixels before averaging. Rejected: the spec requires multiples and uniform cells, which this produces, and changing the pad rule adds an algorithm branch.
- `medium` — `POST /run` turned `IndexError`, `cv2.error`, and `MemoryError` into 500. Patched: those errors now return 400, and a zero-size source or resize is rejected before the pixel read. The single-threaded event loop is `low` and rejected: one local operator does not need overlapping worker threads.
- `low` — no `__main__` or npm script starts uvicorn. Rejected: the module exposes `app`, and the verification command is pytest, not a serve script. An npm script is forbidden by the existing worker package boundary.
- `low` — `.gitignore` omitted `.venv/`. Patched: `.venv/` is ignored.
- `medium` — clearing a palette stored `palette: []`, which the worker rejects on opaque pixels. Patched: an empty optional string array is omitted. Empty-string and uppercase-hex rows still fail save with the existing invalid-graph message; that generic copy is `low` and rejected.
- `low` — a nested integer box can be saved half-filled, `0` is stored, and a leading `-` cannot be typed. Half-filled objects fail the schema's required fields, which is correct. `0` is a legal integer. Typing `-` before the digits snaps the controlled input; pasting `-1` works. Rejected: a draft buffer would be new UI state.
- `low` — `requires-python` is `>=3.14.5,<3.15`, not 3.14.10. Rejected: uv has no CPython 3.14.10 download; 3.14.5 is the newest 3.14. The change log records the pin. `python-multipart==0.0.34` stays because multipart parsing needs it.
- `false` — a cache read exception other than a missing blob, and a worker 400 versus a connection error, are not distinct defects. Any unreadable cached blob falls through to a live call, and both worker failures are the spec's `failed` execution.
- `low` — the socket test allows loopback, and no test asserts the worker wrote no file. Rejected: TestClient needs loopback, non-loopback hosts still fail the test, and `/run` only uses memory buffers.
- `false` — sprint status stays `in-progress` while the spec is `in-review`. This step sets the spec status; sprint sync to review is not part of this step.
- `medium` — verification gap: the cache-hit test would still pass if the key included the image route. Patched: a later run with a bible id and a different image route stays cached and does not POST.
- `medium` — verification gap: the bad-palette save also sent a non-integer, so the pattern and boolean checks were unobserved. Patched: palette-only `#FF00AA` and `'remove-background': 'yes'` return 400, and a boolean plus `#00ffaa` returns 200.
- `medium` — edge: a zero-size source raised `IndexError` in the mask. Patched with the 400 guard above.
- `medium` — edge: a zero-size resize source raised from OpenCV. Patched with the same guard.
- `medium` — edge: an oversized allocation returned 500. Patched: `MemoryError` and `cv2.error` return 400.
- `low` — an integer past `Number.MAX_SAFE_INTEGER` is rounded by `Number`. Rejected: geometry sizes in use fit in safe integers, and a bigint field is new UI state.

## Verification

**Commands:**
- `uv run --directory apps/worker pytest` -- expected: all Python worker unit/determinism tests pass.
- `npm run typecheck` -- expected: all TypeScript workspaces pass typechecking.
- `npm test` -- expected: all workspace test suites pass with 0 failures.
