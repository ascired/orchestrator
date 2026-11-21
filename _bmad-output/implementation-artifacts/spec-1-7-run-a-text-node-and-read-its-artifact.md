---
title: 'Run a text node and read its artifact'
type: 'feature'
created: '2026-11-21'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '1816939bdd0e03dff1ac407316c4703d378e36d8'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Tai can author a text graph, pin a bible and exemplars, and store a tier route, and he still cannot start that graph or read the words it produces.

**Approach:** Start copies the saved graph, the pin, and the tier routes into a run. The runner schedules `game.text`, calls the gateway, and streams status. The canvas shows those words and opens the text in the inspector. Cache lookup, retry, critic judgment, split, and export stay out.

## Boundaries & Constraints

**Always:** `POST /runs` takes `{ graphId, bibleVersionId or null, exemplarSha256s }`. The runner loads the saved document and does not accept nodes in the body. It mints a lowercase UUID run id and one lowercase UUID execution id per graph node. The snapshot copies the graph document, the bible version id or none, the exemplar sha256s in the given order, every stored tier route including each local concurrency limit and each local model string, and each critic bound. A local tier route stores that model string beside its base URL. The Tier routes panel shows the field on the text, image, and vision rows when the mode is local. A blank or omitted value is trimmed and stored as `local`. Every local text call sends the snapshotted string. An OpenRouter route keeps its model id as `target` and stores no second model field. A later save does not change that snapshot. Hashes are not sorted. An unknown graph, bible version, or exemplar sha256 is `not-found`, and no run id is minted. An empty checklist is `checklist-missing` and "Checklist needs an item." A missing bound is `bound-missing` and "Retry bound is missing." Checklist is reported before bound. The `nodeId` is the first offender in document order. Both mint no run id, and the canvas shows the sentence on that field without moving focus. A bound of 0 is present. A graph with no critic starts. A critic that has a checklist and a bound is snapshotted, left `idle`, and not called.

An execution starts once every required input has a ref. `game.text`'s text input is optional, so an unconnected input does not block. A connected input waits for that upstream ref. Only `game.text` is scheduled. A local text call does not start above the snapshotted text limit and does not wait on the image or vision limit. An OpenRouter call does not take a local permit. An unset text route fails the execution and opens no socket.

The canvas shows only the status words the runner sends. This story sends `queued`, then `running`, then `completed` or `failed`. The status type also contains `idle`, `validating`, `retrying`, `cached`, `waiting for approval`, and `needs decision`, and this story does not emit them. `running` is `#0E6B56` text on `#FFFFFF` with no accent fill. `queued` is `#5E6772`. `completed` is `#1B1E23`. `failed` is `#8E2A2A` text. The canvas does not say "Queued. The GPU is on another image." Token progress is IBM Plex Mono 13px, ink-muted, `in N` and `out N` for whichever counts are integers. A polite live region announces the status word and that token line without moving focus. A failed execution uses an assertive live region, without moving focus. Completed siblings stay `completed`. A downstream node waiting on the failed output stays `queued` and is not run. This story does not start the failed node again.

`game.text` receives `config`, `inputs`, `bible`, `exemplars`, `misses`, `readBlob(sha256)`, and `callGateway(request)`. `inputs` are the artifact refs in port order, and an absent optional input is omitted. `exemplars` are the pinned exemplars whose MIME is `text/plain; charset=utf-8`, in start order. `misses` is empty. The gateway request is `tier` `text`, `bibleSha256` or null, those exemplar sha256s, and `parts`. The parts are `{ text: instruction }`, then each input `{ sha256 }` in port order, then the pinned bible `{ sha256 }` when present, then each text exemplar `{ sha256 }`. A part does not contain both `text` and `sha256`. The pack does not parse the bible and does not import `@orchestrator/core`. The gateway rejects the call before building a provider payload when `bibleSha256` or `exemplarSha256s` differ from the context. The gateway is the only component that opens a provider socket or sees a provider payload. The pack returns `meta.kind` as `lore`, `dialogue`, or `corporate-letter`. The runner sets `meta.canonChecked` to `no` when the pin is null and `yes` otherwise. The output is one ref, `{ sha256, mediaType, byteLength, meta }`, with `mediaType` `text/plain; charset=utf-8`. Any other model result fails the execution and publishes no output ref.

A local call POSTs to `{base}/chat/completions` with `model` set to the snapshotted string, does not contact OpenRouter, and its model-call amount is `0` with a null currency. A missing OpenRouter credential returns `credential-missing` before any socket, and the prompt, bible, and exemplars stay on the machine. A present credential stores tier `text`, mode `openrouter`, the hosted-cost amount as a decimal string, the currency string or null, and token counts as integers or null. Each status event is a server-sent event named `status` with `runId`, `executionId`, `graphNodeId`, `status`, `delta`, `artifacts`, `tokenIn`, and `tokenOut`. `delta` is null. `artifacts` is empty until the output ref exists, and then holds that ref only. Token fields are null when the provider sends none. A log line does not include the prompt, the bible text, the exemplar bytes, or the credential.

The first record entry stores the bible version id or null and the exemplar sha256s in snapshot order. Later entries are `node-started`, `node-finished`, and `model-call`, ordered by a per-run integer and never updated. Each stores the UTC ISO-8601 time, the execution id, and the artifact sha256s it concerns. The record does not store the prompt, the bible text, exemplar bytes, or a computed total. The new tables are the run, the execution, and the record entry.

Start is the accent fill, at least 24 by 24 CSS pixels, and sits immediately before Save. Enter on Start sends the command. With no saved graph id, Start does not call the runner and says "The graph is not saved." The node shows an artifact link in IBM Plex Mono 13px, ink-muted, once a ref exists. Opening it shows the text in the inspector before any human gate. A corporate letter is shown beside its text exemplars, each named "style exemplar". A dialogue artifact is the text, with no tone or era parsed out of the bible. `meta.canonChecked` `no` is "Not canon-checked." A read whose bytes are missing or whose hash does not match says "Checksum did not match." and is not presented as the stored text. Nothing offers to send the corporate letter.

**Never:** Cache lookup, retry, critic judgment, split, export, or a run-record screen. A worker call. Tailwind or a UI kit. A route into `docs/engineering-record.md`. The pack importing `@orchestrator/core`, or the kernel importing the pack. A prompt, bible text, exemplar bytes, or credential in the record or on stdout. A GPU-queue sentence, a budget stop, or a send control. Sorting hashes. The canvas computing a status the runner did not send. An endpoint, model id, credential, or tier on the saved graph. CORS methods other than GET and POST. Output rows inserted into the exemplar list.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Start | Saved `game.text` graph; bible id or null; exemplar sha256s in order | One run id and one execution id per node. Snapshot keeps that order and ignores a later save | Unknown graph, bible, or exemplar: `not-found`, no run row |
| Critic gate | Empty checklist, missing bound, or a critic with both, or no critic | Empty checklist and missing bound mint nothing. A ready critic stays `idle` and is not called. No critic starts | `checklist-missing` or `bound-missing`, with that `nodeId` |
| Schedule | Two `game.text` nodes, the second connected; local text limit 1; an OpenRouter text node beside a saturated local limit | The unconnected node runs. The second waits for the upstream ref. The second local call waits. The OpenRouter call does not. Image and vision limits do not block text | Upstream failure leaves the downstream node `queued` and unrun. The completed sibling stays `completed` |
| Gateway | Local base URL with a model string, a blank model, OpenRouter with and without a secret, or an unset text route | Local POSTs `{base}/chat/completions` with the stored model, or `local` when the field was blank. It does not contact OpenRouter and records amount `0`, currency null. OpenRouter records tier, mode, amount, currency, and tokens | Missing secret: `credential-missing`, no socket, execution `failed`, no output ref. Unset route: `failed`, no socket. A result that is not one text string publishes no ref |
| Context | Pinned bible and a text exemplar, or a mismatched gateway request | Parts are instruction, input refs, bible, then text exemplars. `misses` is empty. `canonChecked` is `no` only when the pin is null | Mismatched `bibleSha256` or `exemplarSha256s` fails before a provider payload |
| Events and record | A run that finishes one node | SSE `status` carries the named fields, `delta` null, and the ref only after it exists. Entries stay in per-run order | The record and stdout omit the prompt, bible text, exemplar bytes, and credential |
| Read | A completed lore, dialogue, or corporate letter | Inspector shows the text. A letter sits beside "style exemplar" paragraphs. Dialogue does not gain tone or era labels. The link and token line are IBM Plex Mono 13px, `#5E6772` | Missing or mismatched bytes: "Checksum did not match." The bytes are not shown. `canonChecked` `no`: "Not canon-checked." |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` — add `startRun` `POST /runs` and `subscribeRun` `GET /runs/:runId/events` to `graphCommands`. Add `checklist-missing`, `bound-missing`, and `credential-missing` to `errorCodes`. Extend `errorBodySchema` with optional `nodeId`. Add the status-word union, the start body, the status event, the artifact ref, and the execution context. Add optional `model` on `tierRouteSetSchema` and a string-or-null `model` on `tierRouteSchema`. Leave `graphSaveSchema`, `refusedDataEdge`, and `refusedCriticTarget` alone.
- `packages/contracts/src/index.ts` — export the new symbols. Web and the pack import this package only.
- `packages/core/package.json` — depend on `@orchestrator/contracts`. Change `test` from `src/registry.test.ts` to `src/` so the new test runs beside the registry test.
- `packages/core/src/gateway.ts` — new. The only socket. Inject `fetch`, blob read, and blob write. Refuse a mismatched bible or exemplar list before a payload. Missing OpenRouter secret returns `credential-missing` and does not call `fetch`. A local call POSTs `{base}/chat/completions` with the snapshotted model.
- `packages/core/src/scheduler.ts` — new. Schedules `game.text` only. Holds the per-run local text permits. Does not import the pack.
- `packages/core/src/run.test.ts` — mismatched context, missing credential, unset route, local versus OpenRouter host, and the permit.
- `packages/core/src/index.ts` — export the gateway and scheduler. Leave `registerKernel` and the critic definitions unchanged.
- `packages/pack-game/src/index.ts` — export `runGameText`. Keep `register` and the `game.text` schema. Do not import `@orchestrator/core`.
- `packages/pack-game/src/index.test.ts` — the part order and an empty `misses` list. The type test stays.
- `apps/runner/src/blobs.ts` — `createBlobStore` gains a text write that stores bytes under `data/blobs/{sha256}` and does not insert an exemplar row. `read` returns a file whose hash matches, including that output. Exemplar list and bible list stay as they are.
- `apps/runner/src/tier-routes.ts` — add `model` to `tier_routes`. Local stores the trimmed string, or `local` when it is blank. OpenRouter stores null. Existing rows gain the column with `local` for local and null for OpenRouter.
- `apps/runner/src/runs.ts` — new `createRunStore`: run, execution, and record-entry tables. Not created by `createGraphStore`.
- `apps/runner/src/server.ts` — `createApp` takes an optional run store, as it takes `tierRoutes`. `start` constructs it beside `createBlobStore` and wires `runGameText` plus the gateway. CORS stays GET and POST. Replay buffered `status` events on subscribe.
- `apps/runner/src/graphs.test.ts` — extend here. Keep `the only table is graphs` and the tier-route tests that reject `fetch`. New cases use a mocked `fetch`.
- `apps/web/src/api.ts` — `startRun` and `subscribeRun` on `GraphClient`. Reuse `GraphRequestError` and `readBlob`. Carry `nodeId` when the body has it.
- `apps/web/src/canvas.tsx` — `CardData` and `GraphNode` (`node-status` is the literal `idle` today). Add Start before Save. Apply events by `graphNodeId`. Reuse the inspector's `style-exemplar` paragraphs. The local tier row gains a model field.
- `apps/web/src/styles.css` — Start uses `--accent` and `--accent-foreground`. Add `--danger`. Status words use the colors above. Add IBM Plex Mono beside the Sans faces in `apps/web/src/fonts/`.
- `apps/web/src/canvas.test.ts` — Start, the refusal sentences, status colors, the token line, the artifact text, the checksum sentence, and focus staying put. Update the tab-order assertion that currently reaches Save.
- `apps/web/src/canvas-model.test.ts` — the token list gains `#8E2A2A`, and that color is not a node background.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- add the two commands, three error codes, optional `nodeId`, the run types, and `model` on the tier-route schemas
- [x] `packages/core/package.json` -- depend on `@orchestrator/contracts` and run every test under `src/`
- [x] `packages/core/src/gateway.ts` -- one gateway, injected fetch and blobs, refuse before a socket, and send the snapshotted local model to `{base}/chat/completions`
- [x] `packages/core/src/scheduler.ts` -- `game.text` only, optional inputs, per-run local text permits
- [x] `packages/core/src/run.test.ts` -- context mismatch, credential, unset route, host, and permit
- [x] `packages/pack-game/src/index.ts` -- `runGameText` returns one ref and does not import core
- [x] `packages/pack-game/src/index.test.ts` -- part order and an empty `misses` list
- [x] `apps/runner/src/tier-routes.ts` -- store the local model, using `local` when the field is blank
- [x] `apps/runner/src/runs.ts` -- run, execution, and append-only record tables
- [x] `apps/runner/src/blobs.ts` -- store output bytes without an exemplar row, and read them back
- [x] `apps/runner/src/server.ts` -- start, subscribe, snapshot, and the critic gate
- [x] `apps/runner/src/graphs.test.ts` -- the matrix rows for start, schedule, gateway, record, and a later save
- [x] `apps/web/src/api.ts` -- call the two commands through `graphCommands`
- [x] `apps/web/src/canvas.tsx` -- Start, the local model field, live status, token line, artifact link, and the inspector text
- [x] `apps/web/src/styles.css` -- accent Start, status colors, mono face
- [x] `apps/web/src/canvas.test.ts` -- tab order, refusals, colors, checksum, and focus
- [x] `apps/web/src/canvas-model.test.ts` -- `#8E2A2A` exists and is not a node background

**Acceptance Criteria:**
- Given a saved `game.text` graph and a local text route, when Start runs and the model returns one string, then the node moves through `queued`, `running`, and `completed`, and the inspector shows that text.
- Given a corporate letter with text exemplars and no bible pin, when its artifact is opened, then the letter sits beside paragraphs named "style exemplar" and the inspector says "Not canon-checked."

## Implementation Notes

## Spec Change Log

## Review Triage Log

- BH1 `low` rejected — `runs.ts` keeps events and `settled` in a process map, and `server.ts` `eventStream` waits when that map has no entry, so a subscribe after restart hangs. This story's canvas subscribes only in the same process, right after Start. Closing that stream needs a new branch. Rejected.
- BH2 `low` rejected — `scheduler.ts` calls `onRunning` outside `finish`'s try, so a throw after the node is marked running skips `finish` and can leave the row `running`. That throw is a SQLite or subscriber failure, not an everyday Start. The fix is a new guard. Rejected.
- BH3 `false` — gateway failures do become `failed` with no error code on the status event. The status event has no code field, and this story's canvas is limited to the words the runner sends. `credential-missing` is thrown by `gateway.ts` before `fetch`, which is the specified return.
- BH4 `low` — `decimal` in `gateway.ts` uses `JSON.stringify`, so a finite cost such as `1e-7` is stored as `"1e-7"`. The record asks for a decimal string. Routed to patch.
- BH5 `false` — `writeOnce` skips an existing `blobs/{sha256}` file. `read` then refuses bytes whose hash does not match the name, which is the specified checksum outcome. Same-hash content is the same text unless the file on disk is already corrupt.
- BH6 `medium` — `startGraph` has no in-flight guard, so a second Start before `startRun` returns mints a second run and both subscriptions write `nodeRuns`. Routed to patch. A slower `openArtifact` can hide a newer read, but a local blob read loses that race in ordinary use, and a generation counter is a new guard, so that part is not patched.
- BH7 `medium` — the critic sentence renders only when `selected.id` is already the offender, so Start can refuse with the sentence absent. A successful `save` also leaves "The graph is not saved." The live-region claim is false: that sentence is specified as text, and live regions are specified for status words. The two real parts are routed to patch.
- BH8 `low` rejected — `readStatus` returns on a failed fetch or a short body and the canvas keeps the last word. Start's POST has already succeeded before subscribe, and a dropped local stream is not the everyday path. Telling the canvas needs a new callback. Rejected.
- BH9 `false` — `gateway.ts` awaits the injected `fetch` with no deadline. The spec waits for one response and does not stream. A provider that never answers stays `running` because the call has not finished.
- BH10 `low` rejected — a malformed `POST /runs` body is refused as `invalid-graph`. The canvas sends a valid body, and the spec does not name a different code for a bad start body. Rejected.
- BH11 `low` — the artifact control's label is the full sha256 on a native button, so the card widens. The link is on screen after every completion. Routed to patch.
- BH12 `false` — Start loads the saved graph by id and sends the live pin. The spec forbids nodes in the body and keeps the pin off the saved document, so an unsaved instruction is not part of the run and the pin is.
- EC1 `false` — same claim as BH9. The gateway awaits `fetch`. No deadline is specified.
- EC2 `low` rejected — same claim as BH2. `onRunning` can leave the row `running` if it throws. Not an everyday path, and the fix is a guard. Rejected.
- EC3 `low` rejected — if `onFailed` throws after `setStatus('failed')`, the row is already `failed` and `finish`'s `finally` still releases the permit. The row stays `running` only when `setStatus` itself throws. Rejected.
- EC4 `low` rejected — `launchTextRun`'s `finally` settles the stream, and the outer `catch` settles again. Rows stay `queued` or `running` only when scheduling throws outside `finish`, the same rare path as BH2. Rejected.
- EC5 `low` rejected — same claim as BH8. A failed status read is swallowed. Rejected.
- EC6 `medium` — same claim as BH6. A second Start before `startRun` returns mints two runs. Routed to patch.
- EC7 `low` rejected — `openArtifact` can apply an older read after a newer one. The inspector only shows `opened` when its node is selected, and a local read is too fast for this to matter in ordinary use. A ticket counter is a new guard. Rejected.
- EC8 `low` rejected — same claim as BH1. A stored run with no live entry leaves the event stream open. Rejected.
- VG1 `medium` — `readEvents` accepts a `data:` line with no `event: status` name, so the runner status tests would still pass if the canvas parser dropped every frame. Filed as patch. Routed to patch.
- VG2 `medium` — every runner event read waits until `settled`, so a `subscribe` that drops listeners would still pass. Filed as patch. Routed to patch.
- VG3 `medium` — the only canvas assertion of `bibleVersionId` expects null, so hard-coding null in `startGraph` would still pass. Filed as patch. Routed to patch.
- VG4 `medium` — the tier-panel test stores a text route with no model, so deleting `input.model = draft.model` would still pass. Filed as patch. Routed to patch.
- VG5 `medium` — start tests pin only text exemplars, so removing the text-MIME filter would still pass. Filed as patch. Routed to patch.
- VG6 `medium` — the snapshot assertion never reads `routes` or `criticBounds`, so omitting them would still pass. Filed as patch. Routed to patch.
- VG7 `medium` — Enter is pressed only on an unsaved graph, where `startRun` stays at zero whether or not the handler runs. Filed as patch. Routed to patch.
- VG8 `medium` — the dialogue case uses the throwing `readBlob`, so deleting the hash comparison would still show the checksum sentence. Filed as patch. Routed to patch.

## Design Notes

Start returns `{ runId }` after the snapshot, the pin entry, and the first `queued` events are stored. Subscribe replays that buffer, then live events, so a listener that connects after the response still sees the final word. Scheduling continues after the response. Permits are per run, taken from that run's snapshotted local text limit.

The provider payload is gateway-owned. OpenRouter is `POST https://openrouter.ai/api/v1/chat/completions` with `Authorization: Bearer` and `model` set to the stored model id. A local call joins `chat/completions` onto the stored base as a directory, so `http://127.0.0.1:11434/v1` becomes `http://127.0.0.1:11434/v1/chat/completions`, and sends `model` from that route. Both bodies use one user message. Its content is the instruction, then each resolved input, bible, and text exemplar, joined by a blank line, in part order. The gateway reads sha256 parts as UTF-8 and does not call `fetch` when a blob is missing. A string `choices[0].message.content` is the only success. Hosted amount is `usage.cost` when that value is finite, otherwise `"0"`. Currency is null. Token counts are `usage.prompt_tokens` and `usage.completion_tokens` when they are integers, otherwise null. One `running` event carries null tokens. The completing event carries the counts. Calls are not streamed.

`errorBody` gains an optional `nodeId`. The first record kind is `pin`. `node-started` concerns no sha256. `node-finished` and `model-call` concern the output sha256 when one was stored. `createGraphStore` still creates only `graphs`. `start` builds the run store; a `createApp` without one refuses `POST /runs` and creates no run table.

## Verification

**Commands:**
- `npm test` -- expected: unknown pins mint no run, a critic gate mints no run, a later save leaves the snapshot, local text does not call OpenRouter, a missing credential does not call `fetch`, a limit of 1 holds the second local call, and the canvas shows the artifact text
- `npm run typecheck` -- expected: web, runner, contracts, core, and pack-game typecheck
