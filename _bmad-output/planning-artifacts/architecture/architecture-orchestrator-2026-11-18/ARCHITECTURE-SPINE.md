---
name: Universal AI DAG Orchestrator
type: architecture-spine
purpose: build-substrate
altitude: initiative
paradigm: microkernel
scope: Whole product. One operator, one browser canvas, game pack on a domain-agnostic core.
status: final
created: 2026-11-18
updated: 2026-11-18
binds:
  - FR-1
  - FR-2
  - FR-3
  - FR-4
  - FR-5
  - FR-6
  - FR-7
  - FR-8
  - FR-9
  - FR-10
  - FR-11
  - FR-12
  - FR-13
  - UJ-1
sources:
  - _bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md
  - _bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/addendum.md
  - _bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/EXPERIENCE.md
  - _bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/DESIGN.md
companions: []
---

# Architecture Spine — Universal AI DAG Orchestrator

## Design Paradigm

Microkernel. `packages/core` is the kernel: node registry, DAG scheduler, cache, gateway port, blob index, run record, and the generic critic. A pack is a plugin that registers node types. The kernel schedules a pipes-and-filters graph. It does not know the game.

`apps/runner` is the composition root. It loads the kernel, then the packs named in its config. v1 names `pack-game` only. An empty pack can be registered beside it and adds no node types.

## Invariants & Rules

```mermaid
flowchart TD
  web[apps/web]
  contracts[packages/contracts]
  runner[apps/runner]
  core[packages/core]
  pack[packages/pack-game]
  web --> contracts
  runner --> contracts
  runner --> core
  runner --> pack
  core --> contracts
  pack --> contracts
```

`apps/worker` is a Python process. It has no dependency on `packages/core` or `packages/pack-game`.

### AD-1 — Microkernel boundary [ADOPTED]

- **Binds:** FR-12, SM-3, all packs
- **Prevents:** game words inside the scheduler, and a later pack that only works if scheduling, cache keying, or the run record is edited
- **Rule:** Node types enter through a register call that supplies a type id, a config schema, and port declarations. The type id is the pack id, a dot, then the node name. The pack id `core` is reserved. A duplicate type id is rejected. The kernel never imports a pack. A pack never imports the kernel. Pack code receives an execution context and calls the gateway through that context. v1 domain types are `game.text`, `game.icon`, `game.portrait`, and `game.pixel`. The kernel has no type whose behavior mentions lore, dialogue, letters, icons, portraits, emotions, or style exemplars.

### AD-2 — The runner is the only writer [ADOPTED]

- **Binds:** FR-1, FR-9, FR-11, the canvas
- **Prevents:** the browser and the runner each keeping a different run status
- **Rule:** The runner process is the only writer of graph documents, run snapshots, the run record, blobs, the cache, bible versions, exemplars, and tier routes. The canvas sends commands and renders what the runner returns. It does not compute a second status. The runner mints every run id and every execution id. `packages/contracts` holds the one route table both sides use. The command bodies are: save graph (the document), list graphs, open graph, store bible version (bytes and a label, returns a new version id), list bible versions, store exemplar (bytes, returns an artifact ref), list exemplars, list node types, start run `{ graphId, bibleVersionId or null, exemplarSha256s in operator order }`, list runs for a graph id, open run, retry node `{ executionId }`, edit and rerun `{ executionId, config, checklist? }`, raise the bound `{ executionId, bound }` where `executionId` is the critic and `bound` is the new absolute integer, decide `{ executionId, sha256, action }`, subscribe to status, read artifact, delete artifact, set tier route, set the OpenRouter credential, clear the OpenRouter credential, export `{ runId, directory }`. The target of `edit and rerun` remains the generative execution. `config` is validated against that execution's published schema. A critic id is refused as `executionId`. When `checklist` is present, the runner atomically updates the checklist on the linked critic's snapshot before it restarts the target. When `checklist` is absent, that critic snapshot's checklist stays as it was. The rest of the run snapshot stays frozen, and the saved graph is unchanged. `open run` returns the snapshot, the latest status per graph node and per execution, and the record entries. The live stream is not the history.

### AD-3 — One graph document [ADOPTED]

- **Binds:** FR-1, the canvas, the runner
- **Prevents:** the canvas library's private state becoming the saved graph
- **Rule:** The saved graph and the run snapshot use the document in `packages/contracts`. Fields: `schemaVersion` (integer, v1 is 1), graph id, name, nodes, and data edges. A node has id, type id, `position`, and `config`. A data edge has id, source node, source port, target node, and target port. The document is `schemaVersion`, `id`, `name`, `nodes`, and `edges`. A node is `id`, `typeId`, `position` with numeric `x` and `y`, and `config`. An edge is `id`, `source`, `sourcePort`, `target`, and `targetPort`. `position` is layout only. It is stored so the canvas can reopen the graph. It is not execution input and it is not part of the cache key. [ASSUMPTION] The view library is `@xyflow/react`. It is not the store.

### AD-4 — Data edges are a DAG. The critic return is not a data edge. [ADOPTED]

- **Binds:** FR-1, FR-6, the scheduler
- **Prevents:** a critic loop that makes the graph cyclic, and two critics retrying one target
- **Rule:** A port is `{ id, direction, mediaType, required }`. `direction` is `in` or `out`. `mediaType` is `text` or `image`. v1 port ids are those two words, and each v1 type has at most one input and one output. `game.pixel`'s image input is required. Every other v1 input is optional. Cycle detection runs on data edges only. A data cycle is rejected and the edge is not stored. A data edge is legal only when both ports exist, their media types are equal, and the target port does not already have an edge. A second edge into the same port is refused and is not stored. The scheduler starts an execution when every required input has a ref. An unconnected optional input does not block. A critic declares no ports. `core.critic-text` may target only a text output. `core.critic-vision` may target only an image output. The registry entry includes `targetMediaType` of `text`, `image`, or null so the canvas can refuse any other target. Its `config.targetNodeId` is the control return. The operator does not draw that return. The scheduler feeds `core.critic-text` the target text refs and the run's text exemplar refs. It feeds `core.critic-vision` the target image refs and the run's image exemplar refs. A node is the target of at most one critic. A critic cannot target a critic.

### AD-5 — Artifact identity and the blob store [ADOPTED]

- **Binds:** FR-2, FR-8, FR-11, integrity
- **Prevents:** bytes on the queue, a second blob store in the worker, and a path that only works when every process shares a disk
- **Rule:** Nodes, the queue between nodes, and the record carry refs, never bytes. One blob store, owned by the runner, holds bible bytes, exemplar bytes, and outputs. [ASSUMPTION] Identity is the lowercase hex SHA-256 of the bytes. The ref is `sha256`, `mediaType`, `byteLength`, and optional `meta`. Every `meta` value is a string. Port media types stay `text` and `image`. Artifact `mediaType` is a MIME string: `text/plain; charset=utf-8` or `image/png`. A `text` port accepts only the text MIME. An `image` port accepts only `image/png`. The gateway stores model output bytes and returns refs. Pack code does not write the blob store. Delete removes blob bytes, leaves every record entry, and drops any cache entry whose stored refs include that sha256. A later read whose bytes are missing or whose hash does not match is a failed read and is not presented as the stored original. The pixel worker is not a second store. Between nodes, the queue still carries refs only.

### AD-6 — Cross-run cache [ASSUMPTION]

- **Binds:** FR-2, SM-4
- **Prevents:** two cache keys for one node, and a retry that replays the artifact the operator just rejected
- **Rule:** The key material is node type id, `config`, the input sha256 list, the bible version id or an empty string, the sha256 list of exemplars that node receives, and the gateway binding or an empty string. Input hashes follow the node type's port order. Absent optional ports are omitted. Exemplar hashes follow the start-run array order. Do not sort hashes. The binding is the snapshotted tier, mode (`local` or `openrouter`), and target (local base URL or OpenRouter model id). Position, attempt, critic notes, and run id are not material. A config value must be a string, boolean, integer, array, or object. Canonical JSON is UTF-8, object keys sorted lexicographically, arrays in the order above, no insignificant whitespace, integers with no fraction. The key is the lowercase hex SHA-256 of those bytes. Lookup is skipped for a critic retry, retry-node, edit-and-rerun, and raise-the-bound. A skipped lookup still writes on success. A non-critic node writes its output refs when it reaches `completed`. A critic writes when the checklist passes, before the human gate. The stored value is the judgment, using the checklist row in AD-8. `needs decision`, `failed`, and a reject write nothing for the critic. A generator hit copies the stored refs, appends a cache-hit entry, records hosted cost 0, sets `cached`, and does not call the implementation. A critic hit first appends a `checklist-result` of the copied judgment in this run, then a cache-hit entry, records hosted cost 0, does not call the model, and sets `waiting for approval`. That `checklist-result` is the pass AD-10 requires for accept. It does not set `cached`. Export still needs a decision in that run. A generator that completed is replayed even when its critic has not passed. A new sample requires one of the skip-lookup commands, naming one execution. Siblings stay as they are.

### AD-7 — Run snapshot [ADOPTED]

- **Binds:** FR-2, FR-3, FR-6, FR-10
- **Prevents:** an edit on the canvas changing an in-flight attempt, and a retry that discards sibling nodes
- **Rule:** Start copies into the run the graph document, the bible version id or none, the exemplar sha256s in the order given, the tier-route snapshot, and each critic bound. That snapshot is what the attempt executes. Past record entries are not rewritten. The saved graph changes only through save graph. Edit-and-rerun replaces that execution's config with the submitted object. The object must be a complete instance of the type's published config schema. It skips cache lookup and runs that execution. Raise-the-bound stores the new absolute integer on the critic snapshot. Attempts already spent still count. The new bound is the total re-executions allowed after the first attempt, not a fresh counter. It then re-executes the critic's target with cache lookup skipped and leaves the saved graph unchanged. `retry node` continues the same run, skips cache lookup for that execution, and leaves every other execution as it is. Start, as a new run, may hit the cache.

### AD-8 — Append-only run record [ADOPTED]

- **Binds:** FR-9, FR-10, privacy
- **Prevents:** a rewritten history, and a log that becomes a second copy of the bible and the prompts
- **Rule:** The record is a sequence of entries ordered by a per-run integer. An entry is never updated or deleted. The first entry of a run stores the bible version id or null and the exemplar sha256s in snapshot order. Later kinds are `node-started`, `node-finished`, `cache-hit`, `checklist-result`, `gate-decision`, and `model-call`. Each entry stores the time in UTC ISO-8601, the execution id, and the artifact sha256s it concerns. `checklist-result` stores one row per item: `itemId`, `result` of `met` or `missed`, and `reason` as a string or null. `reason` is required when `result` is `missed`. `gate-decision` stores `accept` or `reject`, the time, the run id, and the checksum. `model-call` stores the tier, `local` or `openrouter`, the hosted-cost amount as a decimal string, the currency string or null, and token counts as integers or null. It does not store the prompt, the bible text, or exemplar bytes. A local call and a cache hit store amount `0` and a null currency. The record does not store a computed total.

### AD-9 — Status words and the retry bound [ADOPTED]

- **Binds:** FR-1, FR-2, FR-6, UJ-1
- **Prevents:** a second status vocabulary, and an off-by-one bound
- **Rule:** The only status words are `idle`, `queued`, `running`, `validating`, `retrying`, `cached`, `waiting for approval`, `needs decision`, `completed`, and `failed`. The runner sets them. A generator's model call is `running`. A critic's model call is `validating`. The bound is an integer greater than or equal to 0, read from the critic snapshot. It is the number of re-executions allowed after the first attempt, counted separately per execution. [ASSUMPTION] Checklist misses and model or network failures share that counter. Exhaustion of the bound sets `needs decision` on the critic execution, and model calls for that pair stop. The target stays `completed` when it has output refs. Edit-and-rerun names the target execution. Raise-the-bound names the critic execution. After either command produces new target output refs, the runner starts that critic with cache lookup skipped. `retry node` on a `failed` execution leaves its critic as it is. From `needs decision` the operator may reject, edit and rerun, or raise the bound. Accept is refused. `failed` is for a stop outside that bound, such as a missing blob or a contract that fails at execution. The operator may retry that execution. Completed siblings stay completed. A canvas node that owns several executions shows the first match in this order: `failed`, `needs decision`, `waiting for approval`, `retrying`, `validating`, `running`, `queued`, `cached`, `completed`, `idle`. The inspector shows each execution's own word. On reject, that execution returns to `idle`.

### AD-10 — Human gate [ADOPTED]

- **Binds:** FR-6, FR-7, FR-8
- **Prevents:** accept from a failed check, a timeout that accepts, and a second approver
- **Rule:** The human gate is the `waiting for approval` status after a recorded pass. It is not a placeable node. Accept and reject are per artifact checksum, in one run. Accept is refused unless that artifact has a pass in this run. Accept is refused from `needs decision` and from `idle`. There is no second role and no timer that accepts. A repeated accept for the same run and checksum appends nothing. A later accept for a checksum already rejected in that run is refused. Reject appends a decision, makes that checksum ineligible for export in that run, and sets that execution to `idle`. The decision stores the action, the UTC time, the run id, and the checksum. Style match and same-person are the operator's judgment. The product stores no identity score. The inspector shows the child artifacts of one portrait parent together at the gate. The side-by-side compare of an artifact and its exemplars is in the inspector, not on the canvas.

### AD-11 — Critic in the kernel, domain nodes in the pack [ASSUMPTION]

- **Binds:** FR-4, FR-5, FR-6, FR-12
- **Prevents:** each pack growing its own retry loop, and a Character table in the kernel
- **Rule:** `core.critic-text` and `core.critic-vision` are kernel types. They differ only by the tier they call, text or vision. The image tier is not a critic tier. The operator sets the checklist, the bound, and `targetNodeId`. The operator does not invent a tier name. Start is rejected with `checklist-missing` or `bound-missing`, and no run id is minted, when any critic has an empty checklist or no bound. The judgment must include every checklist item id. An omitted item is a miss whose reason is `no judgment recorded`. A miss carries a written reason. The kernel parses that judgment. Pack code does not. Context `misses` is a list of `{ itemId, reason }` for missed items only. It is empty on the first attempt and on a model or network retry. The pack includes that list in the gateway request for a checklist retry. The list is not cache-key material. A model or network retry carries an empty miss list. `game.text` config carries `kind` of `lore`, `dialogue`, or `corporate-letter`, plus `instruction`, and sets `meta.kind` to that kind. `game.icon` config carries `instruction` and returns one image ref. `game.portrait` config carries `character` and `emotions`. A type may supply `split(config)` returning a list of `{ config, meta }`. Meta values are strings. `game.portrait` is the only v1 split: one entry per emotion. The pack sets `meta.character` and `meta.emotion`. The kernel copies `meta` onto the child's output ref and does not read the keys. The saved graph is not modified. The snapshot holds one child per list entry. Child ids are the parent id, a dot, and a zero-based index. They are not UUIDs. A data edge into the parent is copied onto every child. A data edge out of the parent schedules the downstream node once per child. Each of those executions receives that child's one output ref. Its execution id is the downstream graph-node id, a dot, and the same index. A critic that targeted the parent is cloned once per child, with the same checklist and bound. The clone's execution id is the critic's canvas-node id, a dot, and the child index. The clone is fed only that child's output refs. `split` returns configs that validate against the type's published schema. The canvas still shows the parent node and the original critic, aggregated by AD-9. There is no Character, World, or Emotion entity in the kernel. Batch iteration over a folder is not a kernel feature. The product does not send a Corporate Letter to a real recipient.

### AD-12 — Bible and exemplars are pinned blobs [ADOPTED]

- **Binds:** FR-3, FR-4, privacy
- **Prevents:** a bible schema inside the kernel, and a crawler over the game folder
- **Rule:** A world-bible version is an immutable blob plus a label and a version id. Changing the text creates a new version. A run pins one version id or none. Exemplars are blobs the operator uploads with store exemplar. No other blob is a bible or an exemplar. Every generative execution receives the pinned bible ref, or null when the run pinned none, plus the exemplar refs whose MIME matches its output. The gateway rejects a generative request that omits the pinned bible sha256 or any of those exemplar sha256s. The kernel does not assemble the prompt string and it does not parse the bible. When the pin is null, the kernel sets `meta.canonChecked` to `no` on each generative output. Otherwise it sets `yes`. The product does not scan a game directory. Bible and exemplar bytes are not copied into the run record.

### AD-13 — One gateway, three tiers [ADOPTED]

- **Binds:** FR-10, FR-11, SM-4, SM-C2
- **Prevents:** a pack that calls OpenRouter itself, and a fourth tier name
- **Rule:** The only tier names are `text`, `image`, and `vision`. Each route is either a local endpoint or OpenRouter, never both, and never a second hosted provider. The game pipeline that meets SM-1 and SM-2 has at least one of those three tiers on a local endpoint. Which one, the runtime, and the weights are not chosen here. The gateway is the only component that holds the credential and opens a provider connection. The execution context and the gateway request are types in `packages/contracts`. The context is `config`, `inputs`, `bible`, `exemplars`, `misses`, `readBlob(sha256)`, and `callGateway(request)`. `inputs` is an array of artifact refs in port order, with absent optional ports omitted. `readBlob` returns the raw bytes. `request` is `tier`, `bibleSha256` or null, `exemplarSha256s`, and `parts`. Each part is an object with either a `text` string or a `sha256` string, and not both. `callGateway` returns an array of artifact refs. The gateway checks `bibleSha256` and `exemplarSha256s` against the context before it builds a provider payload. `callGateway` stores output bytes and returns refs. The pack does not see provider payloads. Critics use this same port. An OpenRouter tier with no credential fails in the gateway, with the error code `credential-missing`, before any socket to OpenRouter opens. Prompt, bible, exemplar, and image bytes stay on the machine. Local tiers still run. A local route never contacts OpenRouter and records hosted cost 0. v1 does not block a run on a budget. The tier-route snapshot includes each local route's concurrency limit, and the in-flight run uses that integer. The in-flight run uses the snapshot from AD-7. The intended laptop defaults in the UX draft are not a product rule.

### AD-14 — Deterministic geometry is a worker protocol [ASSUMPTION]

- **Binds:** FR-5, exact work
- **Prevents:** crop, resize, centering, or background removal being claimed by the model call, and Pillow imports inside the TypeScript runner
- **Rule:** `game.pixel` is a downstream image-to-image node. It does not call the gateway. The pack registers the type, the ports, and the config schema. It does not execute the ops. The runner calls the worker. The worker base URL is runner configuration, not part of the graph. The request is `POST {baseUrl}/run` as `multipart/form-data`: part `source` is the raw bytes, part `ops` is a JSON array of objects in the order below, each with `op` and that op's settings fields. The response body is the raw `image/png` bytes. The worker persists nothing. It does not hash and it does not call back. The runner hashes the output, requires `image/png`, stores the blob, and that hash is the ref. An op runs only when the node config sets it. The order is `remove-background`, `crop`, `center`, `resize`, `palette`, `pixel-grid`, `atlas`. The same source bytes and the same op list always yield the same output bytes. Settings are one JSON Schema in `packages/contracts`, which the worker copies. `remove-background` is a boolean, and the runner includes that op only when the value is true. `crop` is x, y, width, height. `resize` and `center` are width and height. `palette` is a list of colors, each `#` plus six lowercase hex digits. `pixel-grid` is cellSize. `atlas` is columns, cellWidth, and cellHeight. Those numbers are integers. Any other palette spelling fails the pixel execution. The model node that produced the source does not report those ops as done.

### AD-15 — Local endpoint concurrency [ASSUMPTION]

- **Binds:** FR-11, the scheduler
- **Prevents:** one global queue that also serializes OpenRouter text, and a GPU lock inside the pixel worker
- **Rule:** Each local route stores its own integer concurrency limit. A route the operator has not set uses 1, for text, image, and vision alike. The scheduler does not start a local call of that tier above its own limit. A local text or vision call does not wait on the image permit, and a local image call does not wait on the text or vision permit. OpenRouter calls do not take a local permit. `game.pixel` does not take one. The limit is configuration on the route, not a hardware name in the scheduler. The UX draft's single-GPU stall is not a kernel rule.

### AD-16 — The canvas is registry-driven [ASSUMPTION]

- **Binds:** FR-1, FR-12, the canvas
- **Prevents:** a web release becoming part of registering a pack
- **Rule:** The canvas places a type only if the runner's registry lists it. An unregistered type is not placed. `list node types` returns a list of `typeId`, `targetMediaType`, `ports`, and `configSchema`. `configSchema` is the JSON Schema draft 2020-12 document. The canvas renders inspector fields from that document. `apps/web` does not import `packages/pack-game`. Presentation that is about a media type (text compare, image compare, magnify) lives in the web app once, in the inspector, not once per pack and not on the canvas.

### AD-17 — Export copies, and the runner writes the copy [ASSUMPTION]

- **Binds:** FR-8, UJ-1
- **Prevents:** the browser and the runner each writing a different export, and a game-folder layout sneaking into v1
- **Rule:** Export's body is `{ runId, directory }`. The runner writes only that directory. It copies an artifact only when the latest decision stored for that same run id and sha256 is accept. It writes into a temporary directory beside the target and moves it into place only when every file and `manifest.json` have been written. On failure the target is unchanged and the error code is `export-failed`. Stored blobs stay. The file name is the sha256 plus `.txt` for the text MIME and `.png` for `image/png`. `manifest.json` lists sha256, media type, node type, and meta, including `meta.kind` and `meta.canonChecked`. That manifest is the whole layout contract in v1. The game directory structure is not decided here.

### AD-18 — One data directory, no accounts [ADOPTED]

- **Binds:** FR-11, FR-13, single user, privacy
- **Prevents:** a login system, a worker-local database, and the engineering record becoming a screen
- **Rule:** v1 has no authentication middleware and no account. Whoever can reach the runner is the operator. [ASSUMPTION] The default bind is loopback when the browser and the runner share a machine. Moving the runner to the Ubuntu VPS is a bind-address and data-directory change, not a graph change. Another cloud host is allowed only for a worker that fits neither the laptop nor that VPS. Persistence is one directory: the SQLite file and the blob directory. They move together. `docs/engineering-record.md` is a repository file. The running product does not read or write it, and the web app has no route for it.

```mermaid
flowchart LR
  browser[Browser]
  runner[Runner]
  worker[Python worker]
  sqlite[SQLite]
  blobs[Blob directory]
  openrouter[OpenRouter]
  localModel[Local model endpoint]
  browser -->|commands and status stream| runner
  runner --> sqlite
  runner --> blobs
  runner -->|one job, source bytes in, PNG bytes out| worker
  runner --> openrouter
  runner --> localModel
```

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Naming | Package ids are kebab-case. Node type ids are the pack id, a dot, then the node name. Status words and tier names are the PRD strings, lowercase, including the spaces in `waiting for approval` and `needs decision`. |
| Ids | Graph, run, canvas-node, and bible version ids are lowercase UUID strings. A split child id is the parent id, a dot, and a zero-based index. Artifact identity is the sha256, not a second id. |
| Data and formats | JSON in UTF-8. Times are UTC ISO-8601. Hosted-cost amounts are decimal strings. Token counts are integers or null. `meta` values are strings. Errors are an object with `error.code` and `error.message`. Closed codes include `checklist-missing`, `bound-missing`, `credential-missing`, `checksum-mismatch`, `edge-refused`, `type-unregistered`, and `export-failed`. |
| Commands | One route table in `packages/contracts`. The web client and the runner handlers both come from it. Bodies are the ones in AD-2. |
| State | The runner mutates run state. The canvas does not. [ASSUMPTION] Status is a server-sent event named `status`. The data is `runId`, `executionId`, `graphNodeId`, `status`, `delta`, `artifacts`, `tokenIn`, and `tokenOut`. `graphNodeId` is the placed canvas-node id. `executionId` is the child, the critic clone, or the minted execution id. `artifacts` is that execution's output refs only, and it is empty until one exists. `delta` is the first missed item's reason, or null. Token fields are null when the provider sends none. |
| Config | Tier routes and the OpenRouter credential live in the runner database, because the canvas can clear the credential. They are not a committed file. |
| Auth | None in v1. The runner allows one configured browser origin. It does not allow every origin. |
| Logging | The runner writes structured logs to its own stdout. A model log line does not include the prompt or the credential. |

## Stack

Every row is an [ASSUMPTION], verified on 2026-11-18. The PRD does not name a stack. The code owns these pins once they are adopted.

| Name | Version |
| --- | --- |
| Node.js | 26.13.1 |
| TypeScript | 7.0.2 |
| React | 19.3.1 |
| React DOM | 19.3.1 |
| Vite | 8.3.8 |
| @xyflow/react | 13.0.2 |
| Zod | 4.6.7 |
| Hono | 4.13.19 |
| @hono/node-server | 2.1.9 |
| better-sqlite3 | 13.2.0 |
| Python | 3.14.10 |
| FastAPI | 0.164.0 |
| Uvicorn | 0.54.0 |
| Pydantic | 2.14.3 |
| Pillow | 13.0.0 |
| opencv-python-headless | 5.1.0.95 |
| rembg | 2.0.87 |
| onnxruntime | 1.32.0 |

## Structural Seed

```text
apps/web/                  # canvas, inspector, gates. Imports contracts only.
apps/runner/               # HTTP, SSE, composition root.
apps/worker/               # deterministic image ops.
packages/contracts/        # graph document, refs, statuses, route table, JSON Schema.
packages/core/             # registry, scheduler, cache, gateway, record, blob index.
packages/pack-game/        # game.text, game.icon, game.portrait, game.pixel.
docs/engineering-record.md # repo file. Not a screen.
```

```text
data/
  runner.sqlite
  blobs/                   # one file per sha256
```

v1 node catalog:

| Type | Owns | Ports |
| --- | --- | --- |
| `core.critic-text` | Checklist, bound, `targetNodeId`. Calls the text tier. `targetMediaType` is `text`. | None. Control return only. |
| `core.critic-vision` | Checklist, bound, `targetNodeId`. Calls the vision tier. `targetMediaType` is `image`. | None. Control return only. |
| `game.text` | `kind`, `instruction`. Kinds: lore, dialogue, corporate-letter. | Optional `text` in. One `text` out. |
| `game.icon` | `instruction`. | Optional `image` in. One `image` out. |
| `game.portrait` | `character`, `emotions`. Split at snapshot into one child per emotion. | Optional `image` in, copied to each child. One `image` out per child. |
| `game.pixel` | Geometry settings. An op runs only when set. | Required `image` in. One `image` out. |

```mermaid
erDiagram
  GRAPH ||--|{ NODE : contains
  GRAPH ||--o{ RUN : starts
  RUN ||--|{ EXECUTION : schedules
  RUN ||--|{ RECORD_ENTRY : appends
  RUN }o--o| BIBLE_VERSION : pins
  EXECUTION }o--o{ ARTIFACT : "refs by sha256"
  BIBLE_VERSION ||--|| BLOB : stores
  ARTIFACT ||--|| BLOB : stores
```

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| FR-1 Author a graph and start a run | `apps/web`, `apps/runner`, `packages/core` scheduler | AD-2, AD-3, AD-4, AD-9, AD-16 |
| FR-2 Resume without repeating finished work | `packages/core` cache and scheduler | AD-5, AD-6, AD-7, AD-9 |
| FR-3 World bible and style exemplars | runner blob store, run snapshot | AD-7, AD-12 |
| FR-4 Lore, dialogue, corporate letters | `packages/pack-game` `game.text` | AD-1, AD-11, AD-12 |
| FR-5 Icons, portraits, deterministic geometry | `game.icon`, `game.portrait`, `game.pixel`, `apps/worker` | AD-5, AD-11, AD-14, AD-15 |
| FR-6 Critic checklist and bound | `core.critic-text`, `core.critic-vision` | AD-4, AD-9, AD-11 |
| FR-7 Human gate | runner decisions, inspector | AD-8, AD-10 |
| FR-8 Store and export | blob store, export command | AD-5, AD-10, AD-17 |
| FR-9 Run record | SQLite record | AD-8 |
| FR-10 Tier routing | gateway in `packages/core` | AD-7, AD-13 |
| FR-11 Laptop, VPS, OpenRouter | runner process and data directory | AD-13, AD-15, AD-18 |
| FR-12 Register a pack | registry, `apps/runner` composition root | AD-1, AD-16 |
| FR-13 Engineering record | `docs/engineering-record.md` | AD-18 |
| UJ-1 One character into the game | the map above, one graph | AD-6, AD-10, AD-11, AD-17 |

## Deferred

- Which of text, image, and vision run locally, which local runtime, and which weights. The shipped game pipeline still has at least one tier on a local endpoint (AD-13). Revisit during implementation. Record the choice in `docs/engineering-record.md`. Do not encode the UX draft's laptop defaults as a kernel rule.
- The local adapter's wire format. It is chosen with the runtime, inside the gateway, and recorded in the engineering record. Packs keep calling the gateway port.
- The game folder layout for export. Revisit before export is implemented. Until then AD-17's hash files and `manifest.json` are the contract.
- FinOps and native-mobile packs, a second product pack, and a batch iterator. Revisit after UJ-1 has exported accepted files.
- BullMQ, Redis, PostgreSQL, pgvector, Langfuse, the Vercel AI SDK, Fastify, Tailwind, a UI kit, and `node:sqlite`. `node:sqlite` is still a release candidate on Node.js 26.13.1. Vectors have no v1 job. The run record is the audit log.
- Spend caps, a second hosted provider, retention jobs, login, draft-versus-production quality, 3D, and animation.
- A structured schema inside the world bible. Tone, era, and letter voice are checklist items.
- Accounts and anything beyond reachability of the process. Revisit if a second person must use it.
