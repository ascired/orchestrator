# Rubric review — Universal AI DAG Orchestrator

Spine: `ARCHITECTURE-SPINE.md` (draft, 2026-11-18). Not edited.
Altitude: initiative. The level below is features. Greenfield. A final PRD drove it (`prd.md`, `addendum.md`, `EXPERIENCE.md`, `DESIGN.md`). No parent spine. No code.
Versions were not re-checked on the network. A pin is failed only when the spine itself admits it is unverified.

## Checklist

| Check | Result |
| --- | --- |
| Fixes the real feature-level and package-level divergence points, and misses none that would let two units ship incompatible contracts | Fail. The worker seam contradicts itself. Portrait expansion, cache identity, status transitions, the pack call surface, ports, run history, and canon delivery are each still choosable two ways. |
| Every AD Rule is enforceable and actually prevents its stated divergence | Fail. AD-5 against AD-14, AD-6 against its own hit rule, AD-9/AD-10 against the reject and bound paths, AD-11 against AD-1 and the id convention. |
| Nothing under Deferred could let two units diverge on a decision this altitude owns | Pass. Deferred names owner and revisit for local runtime and weights, the outbound local-adapter wire, export layout, future packs, rejected infrastructure, and accounts. The local-adapter bullet stays safe only because packs keep calling the gateway port. The port itself is unspecified in the rules, which is finding 5, not a deferred escape. |
| Named tech is verified-current | Pass on the evidence the spine gives. The Stack table says every row was verified on 2026-11-18. It does not admit an unverified chosen pin. `node:sqlite` is called a release candidate and is deferred, not pinned. Lack of a second network check is not a finding. |
| Covers the driving spec's capabilities (capability map and frontmatter FRs) | Partial. FR-1–FR-13 and UJ-1 are mapped and bound. FR-3 (bible bytes into image nodes, canon mark, record names the version), FR-4 (kind survives export), FR-7 (reject returns to idle), and FR-9 (list and open a prior run) are not rules a feature can implement without inventing the contract. |
| Every dimension this altitude owns is decided, deferred, or an open question | Partial. Deployment (loopback, one data directory, VPS is a bind and directory move), environments (laptop or that VPS, same graph), and infra/provider strategy (OpenRouter or a local endpoint, SQLite, blobs, no second host, no queue broker) are decided or explicitly deferred. Operations beyond stdout logging is a hole: a runner restart has no rule and is not deferred (finding 13). |
| Terse: decisions, diagrams, no template comments, no empty sections, no placeholders | Pass. Shape is in three mermaid diagrams plus the tree and catalog. No template comments, empty headings, or placeholder markers. Long ADs are rules, not rationale essays. |
| `[ASSUMPTION]` tags are inferences, not holes, unless one is the only contract and is too vague to implement | Pass, except AD-14. The other tags name a library, a media type, or a reading that the rule already states. AD-14's assumption does not make the worker job implementable. That is finding 1. |

## Findings

### 1. Critical — AD-5, AD-14, process diagram

AD-14 says the runner sends an HTTP job of op name, source sha256, and settings, and the worker returns a new sha256. AD-5 says the worker has no durable copy, no database, and no path that needs a shared disk, and that bytes move only through the runner. The diagram says the job carries bytes by hash. A worker built from AD-14 cannot read or write bytes. A worker built from AD-5 and the diagram returns bytes, not a hash. `apps/worker` cannot import `packages/pack-game`, and the settings object for the closed op set is unnamed, so the pack and the worker will also invent different JSON and a different op order. The same source and settings then hash differently, which breaks AD-14's determinism claim.

**Wording fix.** Replace the AD-14 job sentence and add it to AD-5:

> The runner is the only blob store. Runner configuration holds the worker base URL. That URL is not part of the graph. A pixel job is one HTTP request. The body is the source bytes, the source media type, and an ordered op list. The worker returns the output bytes and persists nothing. It does not return a sha256. The runner hashes the output, requires `image/png`, stores the blob, and that hash is the ref. The op list is the subset of `remove-background`, `crop`, `resize`, `center`, `palette`, `pixel-grid`, `atlas` that the config sets, in that order. Settings are `crop {x,y,width,height}`, `resize {width,height}`, `center {width,height}`, `palette {colors}` as hex strings, `pixel-grid {cellSize}`, `atlas {columns,cellWidth,cellHeight}`, all integers except hex strings. The JSON names live in one JSON Schema in `packages/contracts`, which `apps/worker` copies. The worker implements no second credential and binds like the runner.

### 2. High — AD-11, Conventions (Ids), AD-1, Conventions (State)

AD-11 prevents a game-specific kernel and an ambiguous portrait expansion. The rule does not do either. Conventions say every node id is a UUID. AD-11 says a child id is the parent id plus a stable index suffix, with no separator and no statement that the child is not a UUID. "Replaces that node" can be read as mutating the saved graph, which fights the next sentence that the canvas still shows the parent. Edges are not rewritten, but "each downstream node runs once per incoming ref" is the only fan-out rule, so a `game.pixel` downstream of `game.portrait` can be cloned per emotion or run once on an output list. The kernel is told to set `meta.character` and `meta.emotion`, which is the game vocabulary AD-1 forbids inside the kernel. The status stream has one `nodeId`. The canvas is required to show the parent aggregate, and the inspector is required to show each child. Retry "names one child" while the command list only says "retry node".

**Wording fix.** Replace the expansion sentences in AD-11 and add a Conventions sentence:

> `split(config)` returns a list of `{ config, meta }`. Meta values are strings. The kernel copies `meta` onto that child's output ref and does not read the keys. The pack sets `meta.character` and `meta.emotion` for `game.portrait`. The saved graph is not modified. The snapshot holds one child per list entry. Child ids are `{parentId}.{index}` with a zero-based index. They are not UUIDs. A data edge into the parent is copied onto every child. A data edge out of the parent schedules the downstream node once per child, each execution receiving that child's one output ref. A critic that targeted the parent is cloned once per child. Status events use `nodeId` for the canvas node and `executionId` for the child. `retry node` takes an `executionId`. Conventions: graph, run, parent-node, and bible-version ids are UUID strings. Execution-child ids are the dotted form.

### 3. High — AD-6, AD-2, AD-9

AD-6 prevents two cache keys for one node, and a replay that skips a rejection. "Ordered" input hashes and "ordered" exemplar hashes have no sort key. One feature will sort hashes. Another will keep port order or upload order. The keys will not match. "A critic writes only when that artifact is accepted" uses the human-gate verb. The same rule also says `needs decision` and `failed` write nothing, which implies a checklist pass is enough. Those are different write times. The hit rule always "copies the stored refs" and sets status `cached`. A critic's stored value is a judgment, not refs. Applied as written, a later run shows `cached` on the critic and never returns to `waiting for approval`, which is a second status outcome AD-9 claims to prevent. Bypass is defined as the existing skip commands (`retry node`, edit-and-rerun, raise-the-bound), so it is not a missing command.

**Wording fix.** Replace the key-material order, the critic write sentence, and the hit sentence:

> Input hashes follow the node type's port declaration order. Absent optional ports are omitted. Exemplar hashes follow the run snapshot's exemplar array order. Do not sort hashes. Canonical JSON numbers are integers. A config value that is not a string, boolean, integer, array, or object is rejected at save. A critic cache write happens when the checklist passes, before the human gate, and the stored value is the judgment `{ items: [{ itemId, met, reason }] }`. `needs decision`, `failed`, and a human reject write nothing for the critic. A generator hit copies stored refs and sets `cached`. A critic hit copies the judgment, appends `cache-hit`, records hosted cost 0, does not call the model, and sets `waiting for approval`. It does not set `cached`. Export still requires a decision in this run.

### 4. High — AD-7, AD-9, AD-10

These rules prevent a second status vocabulary and an off-by-one bound. They specify the words and the first-attempt count. They do not specify the transitions the canvas and the runner must share. UX, which this spine binds, says reject at `waiting for approval` returns that node to `idle` so the instruction can change. AD-10 only appends a decision. The runner can leave `waiting for approval` while the canvas shows idle. "The latest decision wins" also allows a later accept of a checksum that was rejected. Raise-the-bound appends a snapshot and does not say whether attempts already spent still count, which is the off-by-one AD-9 claims to prevent. Edit-and-rerun says "the affected node" without saying it re-snapshots the target instruction and the critic checklist, then runs the target execution.

**Wording fix.** Add to AD-10, AD-9, and AD-7:

> Reject appends a decision, makes that checksum ineligible for export, and sets that execution's status to `idle`. A later accept for the same run and checksum is refused. Raise-the-bound stores the new integer on the critic snapshot. Attempts already spent still count. The new bound is the total re-executions allowed after the first attempt, not a fresh counter. Edit-and-rerun copies the current target `config` and the current critic checklist and bound into a new snapshot for that execution, skips cache lookup, and runs that execution. Sibling executions stay as they are.

### 5. High — AD-1, AD-13, Deferred (local adapter)

AD-13 prevents a pack that calls OpenRouter itself. The pack may call only the gateway port, and the pack may not import the kernel, so the port and the execution context have to be a contract in `packages/contracts`. The rule says "the tier and the structured request" and never names the request, the response, or the context methods. Deferred's local-adapter bullet correctly leaves the outbound runtime wire inside the gateway. It does not define this port. `pack-game` and `packages/core` can each ship a different call shape and still match the written rule.

**Wording fix.** Add to AD-13:

> The gateway port and the execution context are types in `packages/contracts`. The context methods are `readBlob(sha256) -> bytes`, `callGateway(tier, request) -> response`, and the node returns output refs. `request` is `{ bibleSha256: string or null, exemplarSha256s: string[], parts: [{ kind: "text", text } or { kind: "image", sha256 }] }`. `response` is `{ artifactSha256, mediaType, byteLength, hostedCost: { amount, currency } or null, tokenIn: integer or null, tokenOut: integer or null }`. The pack does not see provider payloads. Critics in the kernel use this same port.

### 6. High — AD-1, AD-4, Structural Seed catalog

AD-4 prevents an illegal edge. The document stores `source port` and `target port` strings. The catalog describes "optional text input" and "one image output" and never names the port id or a required flag. The web edge and the pack registration can use `output` and `image` for the same socket. Nothing says the scheduler treats a missing optional input as ready. `game.portrait` and `game.icon` both declare an optional image input, so one scheduler will block forever on an unconnected port and another will start the node.

**Wording fix.** Add to AD-4 and use these ids in the catalog:

> A port declaration is `{ id, mediaType, direction, required }`. v1 ids are `text` and `image`. Each v1 type has at most one input and one output, and the id equals the media type. `game.pixel`'s image input is `required: true`. Every other v1 input is `required: false`. Critics declare no ports. The scheduler starts an execution when every required input has one edge whose source execution has a ref. An unconnected optional input does not block. A refused edge is not stored.

### 7. High — AD-2, AD-8, FR-9

AD-2's command list prevents a second channel. It has no list-runs and no open-run command. FR-9 says the operator can list prior runs of a saved graph and open one. The live SSE stream is the only status read, so history has no contract. AD-8's entry kinds store time and artifact sha256s. `model-call` has extra fields. `checklist-result` does not store per-item met/miss and reasons, and `gate-decision` is only fully described in AD-10. Conventions put a single `delta` on the stream. After the stream ends, the inspector and the run-record feature have no shared place to read the critic reason. The run snapshot pins the bible version, but no record field is required to name that version or the exemplar refs, which FR-3 requires the record to show.

**Wording fix.** Add commands and entry fields:

> Commands also include `list runs` for a graph id and `open run` for a run id. `open run` returns the snapshot (graph document, bible version id or null, exemplar refs, tier-route snapshot, critic bounds), the latest status per canvas `nodeId` and per `executionId`, and the record entries. The stream is live only. It is not the history API. `checklist-result` stores `executionId`, artifact sha256, and `items: [{ itemId, met, reason }]`. `reason` is a string when `met` is false. `gate-decision` stores action `accept` or `reject`, UTC time, run id, and checksum. The first record entry of a run stores the bible version id or null and the exemplar sha256s in snapshot order. Stream `delta` is the first missed item's reason, or null.

### 8. High — AD-12, FR-3

AD-12 prevents a bible schema in the kernel and a game-folder crawl. It says a text node receives text exemplars and an image node receives image exemplars. It never says both receive the pinned bible ref. FR-3 says image nodes receive the bible's visual constraints. The image pack can omit the bible and still match AD-12. "Marked not canon-checked" names no field, so the record, the inspector, and the export manifest can mark that state three different ways.

**Wording fix.** Add to AD-12:

> Every generative execution receives the pinned bible ref, or an explicit empty ref when the run pinned none, plus the exemplar refs of its output media type. The pack may inline those bytes into the gateway request. When the pinned bible ref is empty, each output ref carries `meta.canonChecked` = `no`. Otherwise `meta.canonChecked` = `yes`. The kernel copies that meta. It does not parse the bible.

### 9. High — AD-16

AD-16 prevents a web release for every new pack, and it forbids `apps/web` from importing `packages/pack-game`. Inspector fields "are rendered from that type's published schema." The schema format is unnamed. Zod objects are not a wire format. The web feature and the runner will each pick JSON Schema, a field list, or a Zod export, and a pack registered at runtime will not render.

**Wording fix.** Add to AD-16:

> `list node types` returns each type's id and a JSON Schema draft 2020-12 document for `config`, produced by the pack and served by the runner. The canvas renders inspector fields from that document. It does not import a pack schema module.

### 10. Medium — AD-5, AD-6

Delete removes blob bytes and leaves record entries. A cache hit still copies the stored refs. The next read fails the checksum check, and FR-2 then refuses to re-execute the node. Resume and delete compose into a stuck ref.

**Wording fix.** Add to AD-5: "Delete removes blob bytes. A cache entry whose stored refs include that sha256 is not a hit."

### 11. Medium — AD-17, FR-4

One runner writes the export, so two writers will not diverge. The rule still allows a partial directory if a later file fails, which the experience contract forbids ("nothing was copied"). `game.text`'s `kind` stays on node config. The manifest lists node type and meta, so lore, dialogue, and corporate-letter become indistinguishable once they leave the graph.

**Wording fix.** Add to AD-17: "Export writes to a temporary directory beside the target and moves it into place only when every file and `manifest.json` have been written. On failure the target is unchanged. `game.text` sets `meta.kind` to `lore`, `dialogue`, or `corporate-letter`. The manifest includes that meta. Extensions are `.txt` for `text/plain` and `.png` for `image/png`."

### 12. Medium — AD-2, Conventions (Data and formats)

Error bodies have a shape and no closed code list. The canvas has to tell checklist-missing, bound-missing, credential-missing, checksum mismatch, and a refused edge apart. Mapping English messages will fork. The command list can clear the OpenRouter credential and cannot set it, so one feature will put the key in the database via a command and another will read an env file. Conventions already forbid a committed file.

**Wording fix.** Add: "Error codes are `checklist-missing`, `bound-missing`, `credential-missing`, `checksum-mismatch`, `edge-refused`, `cycle-refused`, `schema-invalid`, and `worker-failed`. `set credential` writes the OpenRouter key into the runner database, returns an empty body, and the key is never echoed, logged, or copied into a run snapshot."

### 13. Medium — AD-15, operations

Deployment, environments, and provider strategy are decided or deferred. Operations is not. Logging is a convention. A runner restart while nodes are `running` is neither a rule nor a Deferred bullet. One feature will mark them `failed` on boot. Another will resume them. AD-15 gives a default concurrency only for a local image route. A local text or vision route can default to 1 or to unbounded.

**Wording fix.** Add an operations rule and a Deferred line only if restart is intentionally postponed. Preferred rule: "On runner start, every execution still `queued`, `running`, `validating`, or `retrying` is set to `failed`. Completed, cached, waiting for approval, needs decision, and failed entries are left. The operator uses `retry node`. Each local route's default concurrency is 1. OpenRouter routes have no permit. The worker process is started by the operator, not by the graph."

### 14. Low — AD-3

`schemaVersion` v1 is 1. An unknown version has no disposition. The canvas can ignore it and the runner can reject it.

**Wording fix.** Add: "A document whose `schemaVersion` is not 1 is rejected with `schema-invalid` and is not stored."

### 15. Low — AD-8

The record stores per-call decimal strings and no total. FR-10 still needs a run cost. Two clients can sum the same strings differently.

**Wording fix.** Add: "A run's hosted cost is the sum of its `model-call` amounts, computed by the runner when a run is opened, using base-10 addition of the decimal strings. The total is not a stored entry."

## Verdict

GAPS — 1 critical, 8 high.
