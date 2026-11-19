# Adversary review — Universal AI DAG Orchestrator spine

Lens: two units one level down, each obeying every AD to the letter, that still ship incompatible contracts. A finding is a shared-data shape, an entity with two owners, or two state-mutation paths. Style, naming taste, and the explicitly deferred choices (local model runtime, weights, local adapter wire format, game-folder layout, FinOps, native mobile) are out of scope.

Graph-document field names, the status vocabulary, and the error envelope are treated as already owned by `packages/contracts` and are not scored.

## Critical

### 1. One `mediaType` field, two vocabularies

- **Units:** `packages/contracts` and `packages/pack-game`
- **Reading A:** AD-4 says the v1 media types are `text` and `image`, and the ref field is named `mediaType`, so the contract schema is the enum `text` | `image`. An edge check compares those strings for equality. A ref whose `mediaType` is `image/png` fails validation.
- **Reading B:** AD-5 defines the ref as `sha256`, `mediaType`, `byteLength`, and optional `meta`, and states that text artifacts are `text/plain; charset=utf-8` and game-pack images are `image/png`. The pack writes those MIME strings on every ref, blob, and manifest row.
- **Severity:** critical
- **Rule:** Port declarations use media type `text` or `image`, artifact refs use `text/plain; charset=utf-8` or `image/png`, and a `text` port accepts only the text MIME while an `image` port accepts only `image/png`.

### 2. Execution context and gateway request have no shared type

- **Units:** `packages/core` and `packages/pack-game`
- **Reading A:** The pack cannot import the kernel (AD-1) and `packages/contracts` lists the graph document, refs, statuses, and the route table only. The pack therefore defines `gateway({ tier, prompt, imageSha256s })` locally, receives bytes back, and writes the output blob itself before returning a ref. `game.pixel` calls that same local context with a worker method the pack invented.
- **Reading B:** The kernel defines `gateway({ tier, messages })` where the gateway stores the bytes and returns refs (AD-5: nodes carry refs, never bytes; AD-13: the gateway is the only component that opens connections). Pixel never enters pack code: AD-14 says the runner sends the worker job, so the runner special-cases `game.pixel` and does not call the pack.
- **Severity:** critical
- **Rule:** The execution context lives in `packages/contracts` as `{ config, inputs: ArtifactRef[], exemplars: ArtifactRef[], bible: { versionId: string, sha256: string } | null, bytes(sha256): Promise<Uint8Array>, gateway(request): Promise<ArtifactRef[]>, imageOp(op, sourceSha256, settings): Promise<ArtifactRef> }`, where `request` is `{ tier: "text" | "image" | "vision", parts: Array<{ text: string } | { sha256: string }> }`, the gateway stores output bytes and returns refs, and `imageOp` is the only call from `game.pixel` to the worker.

### 3. Split snapshot drops the edges the canvas stored

- **Units:** `packages/core` and `apps/web`
- **Reading A:** AD-11 replaces the portrait node with one child per emotion and does not say to rewrite edges. Edges still name the parent id, which is no longer an execution node, so the child runs with no inputs. Downstream, AD-11's "once per incoming ref" runs the pixel node once per child output under the pixel node's original graph id.
- **Reading B:** The canvas stores a legal data edge into the portrait's image port and a legal data edge out to `game.pixel` (AD-3, AD-4). Those edges are the run's dataflow. Each child must receive the parent's incoming ref, and each child output is its own downstream execution, because a retry and a cache bypass name one execution node (AD-6, AD-11) and a portrait child is that kind of node.
- **Severity:** critical
- **Rule:** On snapshot, each split child inherits the parent's incoming data edges, and each outgoing data edge schedules one downstream execution per child whose new input is that child's output ref and whose execution id is the downstream graph node id, a slash, and the zero-based child index.

### 4. The status stream cannot name the artifact the gate commands require

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** The conventions fix the status event as `{ runId, nodeId, status, delta, tokenIn, tokenOut }`. AD-11 keeps the parent on the canvas, so `nodeId` is the graph node id. Retry, decide, and read-artifact send that same id, because the event has no sha256 and no child id. The web mints the run id so it can subscribe as soon as start returns.
- **Reading B:** The runner mints the run id when it writes the record (AD-2). After a split, `nodeId` is the child id, parent id plus a stable suffix (AD-11). Decide's checksum is the artifact sha256 (AD-5, AD-10). Start's response is `{ runId }` and the event stays the five fields in the conventions, with refs remaining in SQLite.
- **Severity:** critical
- **Rule:** The runner mints the run id and every execution id; the start-run response and every status event include `executionId`, `graphNodeId`, and `artifacts` as artifact refs, and retry, edit-and-rerun, and decide name that `executionId` plus the artifact sha256.

### 5. Bible pin and exemplar set have no entity

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** The command list has `store bible version` and `start run`, and no select command. Start is the only command that can carry the pin, so its body is `{ graphId, bibleVersionId, exemplarSha256s }` in operator order. Exemplar bytes travel on `store bible version` with a kind flag, because that is the only store command and AD-12 requires an upload.
- **Reading B:** `store bible version` only appends a labeled bible blob. Start takes `{ graphId }` and, per AD-7, copies "the" bible version and "the" exemplar refs from runner state: the newest bible version, and every blob that is neither that bible nor a run output. AD-12's media filter then hands every leftover text blob to text nodes and every leftover image blob to image nodes.
- **Severity:** critical
- **Rule:** `store bible version` writes bytes under a new version id and label, `store exemplar` writes bytes and returns the artifact ref, and start-run's body is `{ graphId, bibleVersionId: string | null, exemplars: string[] }`, that array order being the order a text generative node receives the text refs and an image generative node receives the image refs, with no other blob treated as a bible or an exemplar.

### 6. Worker job is two byte planes

- **Units:** `apps/runner` and `apps/worker`
- **Reading A:** AD-14's job is op name, source sha256, and settings, and the worker returns a sha256. The runner includes the source bytes in the POST body and reads the PNG from the response, then stores and hashes those bytes. "By hash" in AD-5 means the runner, not the worker, is the blob store. The worker opens no connection back.
- **Reading B:** AD-14 lists no byte field, so the body is only `{ op, sourceSha256, settings }`. AD-5 says the worker reads and writes bytes only through the runner, by hash, so the worker GETs the source and PUTs the result on the runner, then returns `{ sha256 }`. A body that contains bytes is rejected.
- **Severity:** critical
- **Rule:** The worker job is an HTTP request `{ op, sourceSha256, settings }` with no file bytes in the body; the worker reads and writes blob bytes only by hash on the runner; the response is `{ sha256 }`; and the runner recomputes SHA-256 over the stored bytes and treats a mismatch as a failed read.

### 7. Published config schema has two dialects

- **Units:** `apps/web` and `packages/pack-game`
- **Reading A:** AD-16 says inspector fields are rendered from the published schema, and the stack's schema tool is Zod, so the registry returns a field list `{ fields: [{ key, label, kind }] }` that the canvas can render without importing the pack. Ports are `{ name, type }` with `type` a MIME string.
- **Reading B:** AD-1's "config schema" is a JSON Schema document, draft 2020-12, which is what a pack can publish without the web importing it. Ports are `{ id, direction, mediaType }` with `mediaType` of `text` or `image` as in AD-4. The web ignores a field list it does not understand and submits free-form config.
- **Severity:** critical
- **Rule:** Each registry entry published to the canvas is a JSON Schema draft 2020-12 document for `config`, plus `ports` as `{ id: string, direction: "in" | "out", mediaType: "text" | "image", required: boolean }[]`.

## High

### 8. Pixel ops, their order, and their settings keys

- **Units:** `apps/runner` and `apps/worker`
- **Reading A:** AD-14 makes palette, pixel-grid, and atlas conditional, so the other four ops always run, in the order the op set is written. The runner forwards the pack's config object as `settings` with the pack's key names.
- **Reading B:** The structural seed says geometry settings apply only when set, so the worker runs an op only when that op's settings are present, in the order the keys appear in config. Its settings schema uses its own names (`size`, integer palette entries) because the worker must not depend on `packages/pack-game`.
- **Severity:** high
- **Rule:** The runner sends only ops whose settings are present on the node, in the order remove-background, crop, resize, center, palette, pixel-grid, atlas, and each op's `settings` value is that op's config object taken unchanged from the single pixel-settings JSON Schema in `packages/contracts`, which `apps/worker` loads.

### 9. Export chooses a different artifact set

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** A decision stores the run id, and repeated-accept idempotency is per run and checksum (AD-10), so export's body is `{ runId, directory }` and "latest" means the latest decision for that run and sha256. The directory is the path in the command, which AD-17 allows when the runner can write it.
- **Reading B:** AD-10's "latest decision for a checksum" and AD-17's "whose latest decision is accept" name the checksum alone, so a reject in any run withdraws those bytes from export. The command carries no run id. The directory is the runner's configured export root, because AD-17 says "a directory path the runner can write" without a request field.
- **Severity:** high
- **Rule:** Export's body is `{ runId, directory }`, the runner writes only that directory, and it copies an artifact only when the latest decision stored for that same run id and sha256 is accept.

### 10. Raise-the-bound executes one node and the two sides pick different nodes

- **Units:** `apps/web` and `packages/core`
- **Reading A:** The bound lives on the critic (AD-9, AD-11). The command sends `{ criticNodeId, bound }` with the new absolute integer, and the target generator re-executes, because AD-6 lists raise-the-bound as a bypass that produces a new sample.
- **Reading B:** AD-7 appends a snapshot for the affected node and then executes that same node. The affected node is the critic, so the core re-runs the critic on the existing output and does not re-run the generator. "Raise" increments the stored integer by one and ignores a client-supplied absolute value.
- **Severity:** high
- **Rule:** Raise-the-bound's body is `{ criticNodeId, bound }` with `bound` the new absolute integer; the runner appends a critic snapshot with that bound, re-executes the critic's target with cache lookup skipped, and leaves the saved graph unchanged.

### 11. Edit-and-rerun writes two different stores

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** The command is an edit of the graph, so the body is the AD-3 document. The runner persists that document (AD-2: the runner is the only writer of graph documents) and then snapshots the edited node for the rerun.
- **Reading B:** `save graph` and `edit and rerun` are separate commands. Edit-and-rerun's body is `{ nodeId, config }`. AD-7 only appends a run snapshot, so `open graph` still returns the last saved document while the run executes the edited config.
- **Severity:** high
- **Rule:** Edit-and-rerun's body is `{ executionId, config }`; it appends a snapshot and re-executes that execution with cache lookup skipped, and a change to the saved graph happens only through `save graph`.

## Medium

### 12. "Not canon-checked" has no field

- **Units:** `packages/core` and `apps/web`
- **Reading A:** AD-12 marks outputs when the run pins no bible. AD-5 meta values are strings, so each output ref carries `meta.canonChecked` = `"false"`, and `"true"` when a version is pinned.
- **Reading B:** The mark is absent from the status vocabulary (AD-9) and from the status event. The runner stores a boolean column on the run row. The canvas, which renders only what the runner returns on the event, has no field to show and does not invent a status word.
- **Severity:** medium
- **Rule:** When a run pins no bible version, every output ref of that run carries `meta.canonChecked` = `"false"`, and when it pins one, the value is `"true"`.

### 13. Critic target media is unchecked on the canvas and enforced in the kernel

- **Units:** `apps/web` and `packages/core`
- **Reading A:** A critic has no data ports (AD-4). The canvas places any registered type (AD-16) and sets `targetNodeId` to any node that is not itself a critic, which is the only target restriction AD-4 states.
- **Reading B:** `core.critic-text` calls the text tier and `core.critic-vision` calls the vision tier (AD-11), so the kernel refuses a target whose output media differs and rejects the run at start.
- **Severity:** medium
- **Rule:** `core.critic-text` targets only a text output and `core.critic-vision` targets only an image output, and the registry entry includes `targetMediaType` of `text`, `image`, or null so the canvas refuses any other target.

### 14. Local text and vision concurrency default

- **Units:** `packages/core` and `apps/runner`
- **Reading A:** AD-15 states a default of 1 for a local image route only. A text or vision route with no stored integer has no limit, and the scheduler's rule ("does not start a call above its limit") therefore starts every local text or vision call.
- **Reading B:** The same rule says each local route stores an integer concurrency limit, so the runner writes 1 for local text and local vision when the operator has not set a value, matching the image default.
- **Severity:** medium
- **Rule:** Every local route stores an integer concurrency limit, and a route with no operator-set value uses 1 for `text`, `image`, and `vision`.

## Low

### 15. UUID lexical form

- **Units:** `apps/web` and `apps/runner`
- **Reading A:** Graph, run, node, and bible version ids are lowercase UUID strings in 8-4-4-4-12 form, matching the lowercase rule AD-5 states for hashes.
- **Reading B:** The conventions require only "UUID strings". The runner stores the uppercase form its generator returns and compares ids as raw strings, so a lowercase id from the canvas does not open the graph.
- **Severity:** low
- **Rule:** Graph, run, node, and bible version ids are lowercase UUID strings in 8-4-4-4-12 form, and the runner stores and compares them only in that form.

GAPS — 7 critical, 4 high
