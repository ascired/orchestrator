---
title: 'Save and reopen a graph'
type: 'feature'
created: '2026-11-19'
status: 'done'
baseline_commit: '52ff982d6cbebdd20e6544f154a1f8f33b3e28d1'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing can save a character pipeline. The repo has no canvas, runner, or graph table.

**Approach:** Seed the six packages and let Tai save an empty graph as Untitled, then rename and reopen it from the list. The runner is the only writer. The canvas renders the document it gets back.

## Boundaries & Constraints

**Always:** npm workspaces and the pinned stack: Node.js 26.13.1, TypeScript 7.0.2, React 19.3.1, React DOM 19.3.1, Vite 8.3.8, `@xyflow/react` 13.0.2, Zod 4.6.7, Hono 4.13.19, `@hono/node-server` 2.1.9, better-sqlite3 13.2.0. Web depends on `packages/contracts` only. The runner binds loopback, allows one origin, and keeps one SQLite file in a configured data directory. The only table is `graphs`. A document is `schemaVersion` 1, a lowercase UUID `id`, `name`, `nodes`, and `edges`. The runner mints `id` on first save and replaces that row on the next save. List order is name, then id. The opener reads "Graphs". The canvas has no name field. A missing or blank name is stored as Untitled. Rename on the row edits that name; Enter in the field saves the same id, and Esc there cancels. Enter on the row still reopens. Tokens: surface `#F3F4F6`, raised `#FFFFFF`, ink `#1B1E23`, muted `#5E6772`, line `#767C88`, accent `#0E6B56`, accent foreground `#FFFFFF`. UI text is self-hosted IBM Plex Sans 14px / 400 / 1.45. Light, flat, English. Save is ink on raised, 1px line, at least 24 by 24 CSS pixels, not an accent fill. Focus is a 2px ink ring outside the control. The canvas is first, beside an empty 360px inspector that stacks underneath when it will not fit. Commands: `POST /graphs`, `GET /graphs`, `GET /graphs/:id`. A failure is `{ "error": { "code", "message" } }`.

**Never:** Login, or any route that touches `docs/engineering-record.md`. Tailwind, a UI kit, or xyflow as the store. Node types, a worker socket, image ops, a second table, blobs, runs, a bible, Start, Export, or tier routes. An allow-all origin. A model log line.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| First save | Save with no name | One row named Untitled: schemaVersion 1, new lowercase UUID, empty nodes and edges | N/A |
| Rename | Enter in the row field | Same id, that name, still one row | A blank name is stored as Untitled |
| Bad document | Bad schema, non-UUID id, or nodes/edges not arrays | No write | `invalid-graph` and a message |
| Unknown id | Open a missing id | Canvas unchanged | `not-found` and a message |
| List loading | Read not back | List withheld; no empty sentence and no run | N/A |
| List empty | Success, no rows | "No saved Graphs." | N/A |
| List failed | Read fails | "Couldn't read the list." and it does not look empty | Error body |
| Reopen | Enter on a focused row | That document replaces the canvas | N/A |
| Close list | Esc | List closes; focus returns to Graphs | N/A |

</frozen-after-approval>

## Code Map

- No application source exists. Do not load planning markdown at runtime.
- `docs/engineering-record.md` — product must not read or write it.
- `_bmad-output/planning-artifacts/epics.md` lines 239–299 — this story only.
- `ARCHITECTURE-SPINE.md` AD-2, AD-3, AD-18 — writer, document, bind. Do not build scheduler, cache, gateway, or record.

## Tasks & Acceptance

**Execution:**
- [x] `package.json` -- workspaces for the six packages; Node.js 26.13.1
- [x] `packages/contracts/src/graph.ts` -- document schema, command paths, error envelope
- [x] `packages/core/src/registry.ts` -- empty registry; reject a duplicate type id; import no pack
- [x] `packages/pack-game/src/index.ts` -- register adds no types
- [x] `apps/worker/pyproject.toml` -- name only; no server and no image dependency
- [x] `apps/runner/src/graphs.ts` -- graph table only; upsert by id
- [x] `apps/runner/src/server.ts` -- three commands, loopback, one origin
- [x] `apps/web/src/canvas.tsx` -- empty xyflow view, Save, Graphs, and row rename, from runner state
- [x] `apps/web/src/styles.css` -- tokens, type, 1px line, outside focus ring
- [x] `apps/runner/src/graphs.test.ts` -- Untitled save, rename, invalid, missing, empty, and failed list

**Acceptance Criteria:**
- Given a new checkout, when the workspace is installed, then the six packages exist, web does not depend on core or pack-game, and the worker has no listen script and no image dependency.
- Given the runner starts, when the browser opens its one origin, then there is no login, the bind is loopback, and a cold canvas shows no run while the list is unread.
- Given Save has focus, when Tai presses Enter, then the runner saves, and a failed request returns `error.code` and `error.message`.
- Given a row has focus, when Tai presses Enter, then that document is on the canvas; Esc from the list returns focus to Graphs.

## Implementation Notes

## Spec Change Log

## Review Triage Log

- verdict: medium — defer
  finding: Blind — `epic-1-context.md` drops cache order, decimal cost, accept-after-reject, encryption, the success check, reduced motion, and IBM Plex Mono.
  evidence: Those sentences are absent from the working copy. The file was already modified before implementation, and save/reopen does not use it at runtime.
- verdict: false
  finding: Blind — the spec is `in-review` while sprint status is `in-progress`.
  evidence: Step 4 sets the spec to `in-review` and does not sync sprint status. `in-progress` is the status written when implementation started.
- verdict: low — rejected
  finding: Blind — a SQLite throw after a valid parse becomes `invalid-graph`, and a corrupt row opens as `not-found`.
  evidence: Both catches exist in `server.ts`. The writer only stores schema-valid JSON, so a user does not meet a corrupt cell. The fix would add new error branches.
- verdict: low — rejected
  finding: Blind — `noticeFrom` labels a non-envelope failure, including a failed reopen or rename, as a failed save.
  evidence: The fallback string is real. Envelope failures already keep their code and message. The misleading case is a thrown `fetch` on reopen or rename, and the fix adds an operation parameter.
- verdict: medium — patch
  finding: Blind — `start()` leaves the database open when listening fails, and leaves the socket up when the address is not TCP. The process entry only sets `exitCode`.
  evidence: `waitUntilListening` has no `finally`. The non-TCP branch closes the database and not the server. A failed bind can keep `runner.sqlite` locked.
- verdict: low — patch
  finding: Blind — `portFrom` tells a port above 65535 that it must be an integer, and it accepts `0`.
  evidence: The out-of-range message is wrong. Port `0` is the ephemeral port `start({ port: 0 })` already uses, so that part is not a defect.
- verdict: false
  finding: Blind — the page always calls `127.0.0.1:8787`, so a non-default runner port never receives Save.
  evidence: The design notes set that bind, port, and origin as the defaults. The client targets those defaults. A non-default port is not the specified setup.
- verdict: low — rejected
  finding: Blind — `./data` follows the process cwd, so `npm start` writes `apps/runner/data` instead of the repo root.
  evidence: npm runs the workspace script in the package directory, so one `npm start` still has one file. The split appears only if the runner is also started from another cwd. Fixing it means resolving a new absolute root.
- verdict: low — rejected
  finding: Blind — an open list can be overwritten by an older read, a hung save swallows later Enter presses, and a second Enter during a save is silent.
  evidence: There is no request token, and `saving` drops a second call until the first settles. On loopback those overlaps are not everyday. The fix adds sequence and timeout guards. The empty-list lie after Save is tracked as its own finding.
- verdict: low — patch
  finding: Blind — `.react-flow` has no height while its container is absolute, and a node is 12px rather than 14px IBM Plex.
  evidence: The published stylesheet sets `.react-flow__container` to `position: absolute; height: 100%` and `.react-flow__node-default` to `font-size: 12px`. `.flow` only has `min-height: 480px`. The attribution link stays; the library requires it.
- verdict: false
  finding: Blind — the page ignores `prefers-reduced-motion` and still runs xyflow's `dashdraw`.
  evidence: This story's CSS has no animation, and the canvas does not mark edges animated, so `dashdraw` does not run. The dropped epic sentence is the deferred context finding.
- verdict: low — rejected
  finding: Blind — the Graphs dialog does not trap focus, the failed-list sentence is not an alert, and the panel padding does not match a 24px raised dialog.
  evidence: Esc closes the list and returns focus to Graphs, which is what the spec requires. The frozen spec does not require a focus trap, `role="alert"`, or 24px padding. A trap would be new behavior.
- verdict: false
  finding: Blind — after the list closes, the canvas does not show the graph name, so a saved empty graph looks like a cold canvas.
  evidence: The spec says the canvas has no name field. Both states have no nodes. The name lives on the row.
- verdict: false
  finding: Blind — POST stores duplicate ids, a dangling edge, a second edge into one port, and a cycle.
  evidence: `graphSaveSchema` accepts those documents. The matrix's bad-document row is schema, non-UUID id, and non-array nodes or edges. This story's canvas cannot author nodes.
- verdict: low — patch
  finding: Blind — a path outside the three commands returns Hono's default 404 body.
  evidence: `createApp` never sets `notFound`. The specified failure body is `{ error: { code, message } }`. The fix is one handler.
- verdict: low — patch
  finding: Blind — `register.mjs` imports `rolldown/experimental`, which `apps/web/package.json` does not declare. The Node pin has no `engine-strict`.
  evidence: The import resolves only because Vite already depends on rolldown, and the tests passed that way. `engines.node` is already `26.13.1`; missing `engine-strict` does not remove that pin.
- verdict: low — rejected
  finding: Blind — tests skip a corrupt cell, a store throw, list order after rename, a down runner, port `0` and `65536`, and a laid-out node. The stylesheet test checks strings.
  evidence: The demonstrated gaps are the verification-gap findings below. These extras are more suites, not a single correction, and the corrupt-cell path is not one a user reaches.
- verdict: medium — patch
  finding: Edge — a listening error leaves the SQLite handle open.
  evidence: Same missing `finally` as the blind startup finding. Grouped with it.
- verdict: medium — patch
  finding: Edge — a null or pipe address leaves the server listening with no close handle.
  evidence: That branch closes the database, throws, and does not call `server.close()`. Grouped with the startup cleanup.
- verdict: low — rejected
  finding: Edge — `close()` throws if the database is already closed.
  evidence: `db.close()` is unconditional. Callers close once. The fix is an extra guard on a path this story does not hit.
- verdict: low — patch
  finding: Edge — an unmatched method or path has no error code.
  evidence: Same missing `notFound` as the blind 404 finding. Grouped with it.
- verdict: false
  finding: Edge — a runner that is not on `127.0.0.1:8787` never receives Save, list, or open.
  evidence: Same as the hardcoded-URL finding. The specified default is that address.
- verdict: low — rejected
  finding: Edge — an older list response can replace a newer one.
  evidence: `openList` applies whichever response returns last. Loopback reads do not overlap in everyday use. The fix is a generation token.
- verdict: false
  finding: Edge — a list request that never settles leaves the panel blank.
  evidence: The matrix says a read that is not back withholds the list and shows no empty sentence and no run. A request that has not returned is that state.
- verdict: low — rejected
  finding: Edge — a slow save can replace a graph the user already reopened.
  evidence: `save` always calls `setDocument(saved)`. The window is one localhost round trip. The fix is a save generation guard.
- verdict: low — rejected
  finding: Edge — a save that never settles makes later Enter presses return without saving.
  evidence: `saving` stays true until the promise settles. A hung localhost request is not everyday, and the fix adds a timeout.
- verdict: medium — patch
  finding: Edge — Save while the list is open does not add the new row, so an empty list can still say "No saved Graphs."
  evidence: `save` updates the canvas document and not `graphs`. `listMessage('ready', 0)` is still "No saved Graphs." The toolbar stays usable while the panel is open.
- verdict: low — rejected
  finding: Edge — a slower open can show a graph the user already left.
  evidence: `reopen` always calls `setDocument`. Same localhost race as the slow save. The fix is another generation guard.
- verdict: low — rejected
  finding: Edge — an earlier rename response can write an older name over a newer one.
  evidence: `rename` applies the response with no token. Same class of overlap, and the fix is a generation guard.
- verdict: medium — patch
  finding: Edge — rename updates the label in place, so the open list is no longer ordered by name, then id.
  evidence: The `setGraphs` map does not sort. The specified list order is name, then id. Grouped with the open-list update.
- verdict: low — rejected
  finding: Edge — Escape during an in-flight rename still stores the cancelled name.
  evidence: `cancelRename` restores the draft and does not abort the request, so the response writes the name back. The fix adds cancellation. On loopback the request has usually finished.
- verdict: false
  finding: Edge — two nodes or two edges with one id draw as one node.
  evidence: The schema does not require unique child ids, and the matrix does not call that `invalid-graph`. This canvas does not author nodes.
- verdict: medium — patch
  finding: Verification gap — a later Save is only checked as an empty first save.
  evidence: Pre-verified. `saveBody` keeps id, name, and nodes, but the tests never post that second body. A regression would insert another empty Untitled row. Filed disposition: patch.
- verdict: medium — patch
  finding: Verification gap — no test submits an edge object.
  evidence: Pre-verified. Store and schema copy `edges`, and every passing test sends `[]` or a non-array. Filed disposition: patch.
- verdict: medium — patch
  finding: Verification gap — the browser client never reads the runner error envelope.
  evidence: Pre-verified. `errorFrom` copies code and message, and the canvas test throws `GraphRequestError` itself. Filed disposition: patch.
- verdict: medium — patch
  finding: Verification gap — a failed list is never parsed by the client the canvas ships with.
  evidence: Pre-verified. The panel test stubs a thrown `Error`, and the runner test checks the HTTP body only. `list()` returning `[]` on a 500 would show "No saved Graphs." Filed disposition: patch.
- verdict: medium — patch
  finding: Verification gap — the Save preflight is never sent.
  evidence: Pre-verified. CORS allows POST, and the origin test only sends GET. A browser POST with `Content-Type: application/json` preflights. Filed disposition: patch.
- verdict: low — patch
  finding: Verification gap — clicking Save or a row is never exercised.
  evidence: Pre-verified. Both controls have `onClick`, and the tests only dispatch Enter, except the Graphs button. Filed disposition: patch.
- verdict: low — rejected
  finding: Verification gap, other — a failed reopen or rename that is not a `GraphRequestError` is labeled as a failed save.
  evidence: Same fallback as the blind `noticeFrom` finding. Rejected for the same reason.

## Design Notes

Omit `id` on first save and keep the returned document. `GET /graphs` returns `{ "graphs": [{ "id", "name" }] }` or the error envelope, never `[]` on failure. Defaults: bind `127.0.0.1`, port `8787`, data `./data`, origin `http://127.0.0.1:5173`.

## Verification

**Commands:**
- `npm test` -- expected: invalid documents are refused and a failed list is not `[]`
- `npm run typecheck` -- expected: web, runner, contracts, core, and pack-game typecheck

**Manual checks (if no CLI):**
- Save an empty canvas, confirm the row is Untitled, rename it, and reopen it.
