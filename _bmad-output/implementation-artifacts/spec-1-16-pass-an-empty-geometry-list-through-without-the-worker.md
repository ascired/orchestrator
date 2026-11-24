---
title: 'Pass an empty geometry list through without the worker'
type: 'feature'
created: '2026-11-24'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '631f0972a40ddf22312c7ea9c9244a53828d59b3'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic 2 needs a runner-owned geometry path, but nothing yet turns config into an ops list, skips the worker when empty, or POSTs when ops exist — and Pillow must not land in the TypeScript runner.

**Approach:** Put one geometry JSON Schema in `packages/contracts`. On the runner, resolve config → ordered ops; empty → return the input image ref unchanged; non-empty → `POST {workerBaseUrl}/run` multipart and store the PNG response as the output ref. Do not register `game.pixel` or start `apps/worker`.

## Boundaries & Constraints

**Always:** One draft-2020-12 JSON Schema in `packages/contracts` for geometry settings; runner is the only caller (AD-14). Worker base URL is `RunnerConfig` / `ORCHESTRATOR_WORKER_BASE_URL` (process env), never a graph field, never a new SQLite table. Op order when present: `remove-background`, `crop`, `center`, `resize`, `palette`, `pixel-grid`, `atlas`. Include `remove-background` only when its value is `true`. Unset ops omitted. Numbers are integers. Palette colors are `#` + six lowercase hex digits; any other spelling or a non-integer fails before a socket opens. Empty ops list → finish with the input ref, no new blob, no fetch. Non-empty → `POST {baseUrl}/run` as `multipart/form-data` with part `source` (raw input bytes) and part `ops` (JSON array). Each ops element is `{ op, ...settings }`: object settings flattened (`crop`/`center`/`resize`/`pixel-grid`/`atlas`); `palette` → `{ op: "palette", colors: [...] }`; `remove-background` → `{ op: "remove-background" }` only. Accept raw `image/png` bytes; hash + `blobs.writeBytes`; that hash is the output ref (`pngMediaType`). Missing/blank base URL, non-PNG body, or failed POST → fail the call; leave the input blob. Test stub via injected `fetch` may answer the POST; stub persists nothing, does not hash, does not call the runner back. Geometry takes no local text/image/vision permit (AD-15). No `enabled` flag, no job queue.

**Never:** Do not register `game.pixel`. Do not make `apps/worker` listen or implement ops. Do not import Pillow into the runner. Do not add a SQLite table. Do not put worker URL on the graph document. Do not take a gateway/local permit for geometry. Do not change scheduler concurrency, tier routes, cache keying, or web UI. Do not wire geometry into `execute` for a live node type yet (Story 2.4).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Empty ops | Config sets no operation | Return input ref; no blob write; fetch not called | N/A |
| `remove-background: false` | Only that flag false / unset | Op omitted; same as empty if no other ops | N/A |
| Happy POST | Valid ops + base URL + PNG response | Multipart `source`+`ops` in order; store PNG; output ref = new hash | N/A |
| Bad palette | e.g. `#FF00GG` / `#abc` / uppercase | Fail before fetch | Error; input blob stays |
| Non-integer | e.g. crop width `1.5` | Fail before fetch | Same |
| Missing base URL | Non-empty ops; env unset/blank | Fail; no fetch | Same |
| Non-PNG / POST fail | Stub returns text or network error | Fail; input blob stays; no output write | Same |
| Stub contract | Injected fetch answers `/run` | Stub does not persist, hash, or callback | N/A |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` (+ `index.ts`) -- Export `geometrySettingsSchema` as one draft-2020-12 object (`$schema` = existing `jsonSchemaDialect` ~81): optional `remove-background` boolean; `crop` `{x,y,width,height}` integers; `center`/`resize` `{width,height}` integers; `palette` array of `#`+6 lowercase hex; `pixel-grid` `{cellSize}` integer; `atlas` `{columns,cellWidth,cellHeight}` integers; `additionalProperties: false`. Reuse `pngMediaType`. Do not add graph commands or error codes unless a shared code already fits failures (throw from the module is enough for 1.16).
- `apps/runner/src/geometry.ts` (new) -- `resolveGeometryOps(config)` → ordered ops array or throw on invalid settings. `runGeometry({ config, inputRef, readBytes, writeBytes, baseUrl, fetchImpl })` → empty list returns `inputRef`; else POST multipart and write PNG. Reuse `blobs.read` / `writeBytes` shapes; do not touch gateway permits.
- `apps/runner/src/server.ts` -- Extend `RunnerConfig` + `resolveConfig` (~82–96) with `workerBaseUrl` from `ORCHESTRATOR_WORKER_BASE_URL` (default `''`). Do not register pixel; do not call `runGeometry` from `execute` yet.
- `apps/runner/src/geometry.test.ts` (new) -- Cover every matrix row with synthetic PNG bytes + injected `fetchImpl` (mirror `fetchImpl` injection style from `createApp` / gateway tests in `graphs.test.ts` ~1880+). Assert no fetch on empty; assert URL `{baseUrl}/run`, FormData parts, and stub non-persistence on non-empty.
- `apps/worker` / `packages/pack-game` -- Leave stub / `game.text`-only. Confirm tests still show `game.pixel` absent and worker not listening.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` (+ `index.ts`) -- Add and export `geometrySettingsSchema`.
- [x] `apps/runner/src/geometry.ts`, `apps/runner/src/server.ts` -- Resolve ops + empty pass-through + multipart POST; add `workerBaseUrl` to runner config.
- [x] `apps/runner/src/geometry.test.ts` -- Cover every matrix row; assert no `game.pixel` registration and worker still does not listen.

**Acceptance Criteria:**
- Given geometry settings, when this ships, then contracts holds one schema, runner is the only caller, `game.pixel` is unregistered, worker does not listen, and there is no `enabled` flag, job queue, permit, or new SQLite table.
- Given no ops, when the runner resolves and runs geometry, then the input ref is returned, no blob is stored, and no socket opens.
- Given valid ops, when the runner POSTs, then order and shapes match the frozen rules, PNG bytes become the output ref, and missing URL / bad palette / non-integer / non-PNG / failed POST fail before or without storing a new blob.

## Implementation Notes

- Contracts: exported `geometrySettingsSchema` (draft-2020-12) from `graph.ts` / `index.ts`.
- Runner: `geometry.ts` with `resolveGeometryOps` + `runGeometry`; `RunnerConfig.workerBaseUrl` from `ORCHESTRATOR_WORKER_BASE_URL`.
- Tests: `geometry.test.ts` 11/11 pass; `graphs.test.ts` resolveConfig expectation updated; typecheck all workspaces pass.
- Not wired into `execute` / `game.pixel` (Story 2.4).
- Review patches: trailing-slash URL join; stub-contract test rewritten; `isPng` non-PNG body case; unknown-key/extra-field/wrong-kind fail-before-fetch tests; schema integer type pins.

## Spec Change Log

## Review Triage Log

- **Zero/negative integers accepted** (blind) — `false`. Spec and AD-14 require integers only, not positivity; worker (2.4) owns geometric validity.
- **Empty `palette: []` posts** (blind) — `false`. Unset means omitted; an empty array is set and correctly becomes a palette op.
- **Input mediaType/PNG not verified before POST** (blind; edge-case-hunter) — `false`. Frozen contract validates the worker response as PNG; source is “raw input bytes,” not a preflight PNG check.
- **`workerBaseUrl` unused by `start`/`createApp`** (blind) — `false`. Spec Never forbids execute wiring; config is intentionally unused until Story 2.4.
- **Trailing slash yields `//run`** (blind) — `low`. Confirmed `` `${baseUrl}/run` `` with trailing slash. Route: `patch`.
- **No fetch timeout** (blind; edge-case-hunter) — `low`, rejected. Unlikely in everyday stub use; timeout value is a design choice not settled by the spec.
- **Generic HTTP errors / `assert.rejects` label** (blind) — `low`, rejected. Node treats a string second arg as the assertion message; generic errors do not hurt everyday operators of this library path.
- **Vacuous stub-contract test** (blind; verification-gap) — `medium`. Confirmed flags forced false inside stub then asserted. Route: `patch`.
- **Missing unknown-key / nested-field / wrong-kind tests** (blind; verification-gap) — `medium`. Confirmed only palette/non-integer fail-before-fetch coverage. Route: `patch`.
- **No shared ops schema in contracts** (blind) — `false`. Frozen intent requires one settings schema only; ops wire is Design Notes / runner types.
- **`config` null/non-object** (edge-case-hunter) — `low`, rejected. Typed as `Record`; everyday callers pass objects; guard adds complexity for TS-unreachable input.
- **Empty/blank `inputRef`** (edge-case-hunter) — `low`, rejected. Callers supply sha256; empty-ref guard is speculative.
- **Non-PNG input posted** (edge-case-hunter) — `false`. Same as input-PNG finding above.
- **`isPng` response path untested when Content-Type is image/png** (verification-gap) — `medium`. Confirmed existing non-PNG cases fail earlier on content-type/status. Route: `patch`.
- **Schema test does not pin integer field types** (verification-gap) — `medium`. Confirmed schema test never reads nested `.type`; `integerSchema` can drift green. Route: `patch`.

## Design Notes

- Ship as a runner library (`geometry.ts`), not a node type: Story 2.4 registers `game.pixel` and calls this path from execute. Keeps AD-14 “runner calls the worker” without a fake type in Epic 1.
- Ops wire example: config `{ "remove-background": true, "resize": { "width": 32, "height": 32 }, "palette": ["#00ffaa"] }` → `[{ "op": "remove-background" }, { "op": "resize", "width": 32, "height": 32 }, { "op": "palette", "colors": ["#00ffaa"] }]`.
- Validate while resolving ops (hand-rolled against the schema rules) so invalid config never reaches `fetch`; avoid adding a JSON Schema runtime dependency.

## Verification

**Commands:**
- `npm test -w apps/runner -- geometry` -- geometry matrix tests pass.
- `npm run typecheck` -- all workspaces pass.
