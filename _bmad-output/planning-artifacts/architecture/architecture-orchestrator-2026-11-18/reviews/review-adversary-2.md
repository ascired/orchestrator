# Adversary review — second pass

Lens: two units one level down, each obeying every AD to the letter, that still ship incompatible contracts. A finding counts only when both readings are legal under the current text. Deferred items are not scored: which tier is local, the local runtime, weights, and game-folder layout beyond `manifest.json`.

Pass 1 is not re-opened. The current text already closes two media-type vocabularies (AD-5), the existence of the execution context and gateway request (AD-13), split-edge copying and downstream execution ids (AD-11), status events carrying `executionId` (conventions), exemplar and start-run commands (AD-2), the worker byte plane as inline bytes with no callback (AD-14), JSON Schema draft 2020-12 (AD-16), pixel op order (AD-14), the export set (AD-17), raise-the-bound's target and absolute bound (AD-2, AD-7), edit-and-rerun staying off the saved graph (AD-7), a critic cache hit setting `waiting for approval` rather than `cached` (AD-6), and Python 3.14.10.

## Critical

### 1. The worker job is two HTTP envelopes

- **Units:** `apps/runner` and `apps/worker`
- **Reading A:** `POST {baseUrl}/run` as `multipart/form-data`: part `source` is the raw input bytes, part `ops` is a JSON array in AD-14 order. Each item is `{ "op": "crop", "x": 0, "y": 0, "width": 32, "height": 32 }` with that op's settings fields flat on the object. The response body is raw `image/png` bytes. The runner hashes those bytes.
- **Reading B:** `POST {baseUrl}/` as `application/json`: `{ "sourceBase64": "...", "ops": [{ "op": "crop", "settings": { "x": 0, "y": 0, "width": 32, "height": 32 } }] }`. The response is `{ "pngBase64": "..." }`. A body that is not JSON is rejected.
- **Severity:** critical
- **Rule:** The worker request is `POST {baseUrl}/run` with `multipart/form-data` parts `source` (raw bytes) and `ops` (a JSON array of `{ op, ...settings }` in AD-14 order, settings fields flat on each object), and the response body is the raw `image/png` bytes.

### 2. Gateway parts and the callGateway result have two shapes

- **Units:** `packages/core` and `packages/pack-game`
- **Reading A:** Each part is either `{ "text": string }` or `{ "sha256": string }` with exactly one of those keys. `callGateway` returns `ArtifactRef[]`. The pack reads `result[0].sha256`.
- **Reading B:** Each part is `{ "part": "text", "text": string }` or `{ "part": "image", "sha256": string }`. `callGateway` returns one `ArtifactRef`. The pack reads `result.sha256`. An array result is a contract failure.
- **Severity:** critical
- **Rule:** Each gateway part is `{ "text": string }` or `{ "sha256": string }`, and `callGateway` returns `ArtifactRef[]`.

### 3. Context inputs are an array or a port map

- **Units:** `packages/core` and `packages/pack-game`
- **Reading A:** `inputs` is an `ArtifactRef` array in port order, and an absent optional port is omitted, so a connected `game.pixel` input is `inputs[0]`.
- **Reading B:** `inputs` is an object keyed by port id, so the same input is `inputs.image`, and an absent optional port is a missing key. An array has no `.image` and fails the required-input read.
- **Severity:** critical
- **Rule:** `inputs` is an array of artifact refs in the node type's port order, with absent optional ports omitted.

### 4. One graph document, two JSON grammars

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** `{ "schemaVersion", "id", "name", "nodes", "edges" }`, a node `{ "id", "type", "position": { "x", "y" }, "config" }`, an edge `{ "id", "source", "sourcePort", "target", "targetPort" }`. The runner rejects a document whose graph id is not `id`.
- **Reading B:** `{ "schemaVersion", "graphId", "name", "nodes", "dataEdges" }`, a node `{ "id", "typeId", "position": [x, y], "config" }`, an edge `{ "id", "sourceNode", "sourcePort", "targetNode", "targetPort" }`. The canvas reopens `position` as a pair and drops a document that used `{x, y}`.
- **Severity:** critical
- **Rule:** The graph document is `{ schemaVersion, id, name, nodes, edges }`, a node is `{ id, typeId, position: { x: number, y: number }, config }`, and an edge is `{ id, source, sourcePort, target, targetPort }`.

### 5. A critic cache hit reaches the gate with no pass in this run

- **Units:** `packages/core` and `apps/runner`
- **Reading A:** "Copies the judgment" appends a `checklist-result` of those rows in this run, then the `cache-hit` entry, then sets `waiting for approval`. Accept sees a pass in this run.
- **Reading B:** The only appended entry is `cache-hit`. The judgment is copied onto the execution but is not a `checklist-result`. AD-10 refuses accept because this run has no pass, so the cached artifact cannot be exported.
- **Severity:** critical
- **Rule:** A critic cache hit appends a `checklist-result` of the copied judgment in this run before the `cache-hit` entry, and that `checklist-result` is the pass AD-10 requires for accept.

## High

### 6. graphNodeId is the canvas node or the snapshot child

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** `graphNodeId` is the placed canvas node (the portrait parent or the critic the operator drew). `executionId` is `parentId.0`. The canvas aggregates by `graphNodeId`.
- **Reading B:** `graphNodeId` is the snapshot node, so a child event's `graphNodeId` is `parentId.0`. The canvas updates a node only when `graphNodeId` equals a placed id, and the portrait stays `idle`.
- **Severity:** high
- **Rule:** `graphNodeId` is always the placed canvas-node id, and `executionId` is the child, clone, or minted execution id.

### 7. needs decision names the critic or the target

- **Units:** `apps/web` and `packages/core`
- **Reading A:** The bound lives on the critic, so exhaustion sets `needs decision` on the critic execution. Edit-and-rerun re-runs that critic against the existing target refs. A new generator sample happens only through raise-the-bound.
- **Reading B:** Exhaustion sets `needs decision` on the target execution, because the bound counts that execution's re-executions. Edit-and-rerun sends the target's `executionId` and generator config. Raise-the-bound still sends the critic's id, which is not the id on the status event.
- **Severity:** high
- **Rule:** Exhaustion sets `needs decision` on the target execution; edit-and-rerun's `executionId` is that target; raise-the-bound's `executionId` is the critic that names it.

### 8. A new target output does not start the critic

- **Units:** `apps/runner` and `packages/core`
- **Reading A:** After raise-the-bound or edit-and-rerun, the target's new refs are a new feed, so the critic execution starts again with cache lookup skipped. Retry-node still leaves every other execution as it is.
- **Reading B:** AD-7 re-executes only the named execution. The critic already consumed the previous refs, has no data edge, and stays at `needs decision` or `completed`. The new output is never judged.
- **Severity:** high
- **Rule:** After raise-the-bound or edit-and-rerun produces new output refs, the runner starts that node's critic with cache lookup skipped; retry-node leaves the critic execution as it is.

### 9. remove-background can be set two ways

- **Units:** `packages/pack-game` and `apps/runner`
- **Reading A:** The shared settings schema has `remove-background` as a boolean, and the runner includes the op only when the value is `true`. An empty object does not include it.
- **Reading B:** The op is set by the key's presence, and the published schema submits `{}` because AD-14 gives that op no fields. The runner's boolean check never includes it, so background removal never runs.
- **Severity:** high
- **Rule:** The shared pixel settings schema includes `remove-background` as a boolean, and the runner includes that op only when the value is true.

### 10. Edit-and-rerun merges or replaces config

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** The submitted `config` replaces the execution snapshot's config. The inspector sends a full document that matches the published schema. A portrait child whose split config was `{ character, emotion }` becomes `{ character, emotions }` and loses the emotion it was split on.
- **Reading B:** "Appends onto" deep-merges the submitted object into the snapshot config, and the inspector sends only the changed keys. A runner that instead replaces drops `kind` or `emotion` when the key is absent from the patch.
- **Severity:** high
- **Rule:** Edit-and-rerun replaces that execution's config with the submitted object, which must be a complete instance of the type's published config schema, and `split` returns configs that validate against that same schema.

### 11. Two edges into one port schedule one run or many

- **Units:** `apps/web` and `packages/core`
- **Reading A:** Every media-legal edge is stored. One target execution receives every incoming ref for that port, in edge-id order, and the cache key lists all of them.
- **Reading B:** The target is scheduled once per incoming edge, each execution receiving one ref, with execution id `nodeId` plus a dot plus the edge index. That id collides with AD-11's `downstreamId.index` when the upstream is also a split child.
- **Severity:** high
- **Rule:** A target port accepts at most one data edge; a second edge to that port is refused and is not stored.

### 12. A portrait critic clone sees one child or every child

- **Units:** `packages/core` and `apps/web`
- **Reading A:** Clone `i` is fed only child `i`'s output ref. The gate shows one judgment per emotion.
- **Reading B:** `targetNodeId` is still the parent, and AD-4 feeds the critic the target's image refs, which are every child output. Each clone judges the full set, and the gate repeats the same images on every child.
- **Severity:** high
- **Rule:** Each critic clone's execution id is the critic node id, a dot, and the child index, and that clone is fed only that child's output refs.

### 13. An empty checklist rejects the run or only skips the critic

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** Start is rejected with `checklist-missing` or `bound-missing`, and no run id is minted, because the critic "does not start."
- **Reading B:** The run is minted and generators run. The critic never enters `validating` and stays `idle`, which also satisfies "does not start." Outputs complete with no gate.
- **Severity:** high
- **Rule:** Start run is rejected with `checklist-missing` or `bound-missing` and no run is minted when any critic has an empty checklist or no bound.

### 14. The status event's artifacts are outputs or inputs

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** `artifacts` is that execution's output refs, and it is empty until the execution has produced some. The inspector shows those refs at the gate.
- **Reading B:** `artifacts` is the input ref list, because that list exists from the start and AD-5 calls every ref an artifact. The gate shows the upstream image as the result.
- **Severity:** high
- **Rule:** On a status event, `artifacts` is that execution's output refs only, and it is empty until the execution has produced one.

### 15. The miss list is rows or reason strings

- **Units:** `packages/core` and `packages/pack-game`
- **Reading A:** `misses` is `{ itemId: string, reason: string }[]`, only missed items, and `[]` on the first attempt and on a model or network retry. The pack cites the item id in the next prompt.
- **Reading B:** `misses` is `string[]` of reasons, because AD-11 requires a written reason and does not put item ids on the context. It is `null` on the first attempt. The pack that reads `misses[0].itemId` throws, or the prompt drops the item id.
- **Severity:** high
- **Rule:** Context `misses` is `{ itemId: string, reason: string }[]`, containing only missed items, and it is empty on the first attempt and on a model or network retry.

## Medium

### 16. The local concurrency limit is frozen or live

- **Units:** `apps/runner` and `packages/core`
- **Reading A:** The limit is stored on the route, so the AD-7 tier-route snapshot includes it and the in-flight run keeps that integer.
- **Reading B:** The snapshot binding is only tier, mode, and target (AD-6). The scheduler reads the live limit, so an operator change mid-run changes how many local calls start.
- **Severity:** medium
- **Rule:** The tier-route snapshot includes the integer concurrency limit, and the in-flight run uses that snapshotted integer.

### 17. Hex colors do or do not include a hash

- **Units:** `packages/contracts` and `apps/worker`
- **Reading A:** A palette entry matches `^#[0-9a-f]{6}$`. The worker rejects `aabbcc`.
- **Reading B:** A palette entry is six hex digits without `#`. The worker rejects `#aabbcc`. Both are hex color strings, and the two PNG outputs differ because one side fails the op.
- **Severity:** medium
- **Rule:** A palette entry is exactly `#` plus six lowercase hex digits, and any other spelling fails the pixel execution.

### 18. readBlob returns bytes or text

- **Units:** `packages/core` and `packages/pack-game`
- **Reading A:** `readBlob` returns a `Uint8Array` for every sha256, and the pack decodes bible bytes as UTF-8.
- **Reading B:** `readBlob` returns a UTF-8 string, because the pack reads the bible as text. Image bytes are not a string, and a pack that passes them through as text corrupts the prompt or throws.
- **Severity:** medium
- **Rule:** `readBlob(sha256)` returns the raw bytes as a `Uint8Array`.

### 19. Checklist rows and the registry entry have no keys

- **Units:** `packages/contracts` and `apps/web`
- **Reading A:** A checklist row is `{ "itemId", "result": "met" | "missed", "reason" }`, and `list node types` returns `{ "typeId", "targetMediaType", "ports", "configSchema" }`.
- **Reading B:** A checklist row is `{ "id", "met": "met" | "missed", "reason" }`, and `list node types` returns `{ "id", "targetMediaType", "ports", "schema" }`. The canvas finds no `configSchema` and places no inspector fields.
- **Severity:** medium
- **Rule:** A checklist row is `{ itemId: string, result: "met" | "missed", reason: string | null }`, and each `list node types` entry is `{ typeId, targetMediaType, ports, configSchema }` with `configSchema` the JSON Schema document.

## Low

### 20. Edge ids are UUIDs or any unique string

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** Edge ids follow the other ids: lowercase UUID strings. The runner rejects `e1`.
- **Reading B:** The UUID rule names graph, run, canvas-node, and bible version ids only, so an edge id is any unique string. The canvas's `e1` does not open on a UUID-only runner.
- **Severity:** low
- **Rule:** Edge ids are lowercase UUID strings in 8-4-4-4-12 form, and the runner stores and compares them only in that form.

### 21. The status stream's SSE event name is unset

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** The payload is the default SSE `message` event. The client listens for `message`.
- **Reading B:** The event type is `status`, and the client ignores unnamed messages. The field list matches and the canvas still stays idle.
- **Severity:** low
- **Rule:** Each status event is an SSE event named `status` whose `data` is the JSON object in the conventions table.

GAPS — 5 critical, 10 high
