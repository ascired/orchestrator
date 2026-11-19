---
status: final
stepsCompleted:
  - step-01-validate-prerequisites
  - step-02-design-epics
  - step-03-create-stories
  - step-04-final-validation
inputDocuments:
  - _bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md
  - _bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/addendum.md
  - _bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/EXPERIENCE.md
  - _bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/DESIGN.md
  - _bmad-output/planning-artifacts/architecture/architecture-orchestrator-2026-11-18/ARCHITECTURE-SPINE.md
---

# orchestrator - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for Universal AI DAG Orchestrator, decomposing the requirements from the PRD, UX Design if it exists, and Architecture requirements into implementable stories.

Scope for this breakdown is v1, game pack only. `addendum.md` is context for why the blueprint was set aside. It is not a requirement source. `docs/engineering-record.md` is the repository file named by FR-13. It is not a screen and it does not choose the local runtime, the weights, or which tier is local.

### Precedence used while extracting

- If the UX contract disagrees with the PRD, the PRD wins.
- Where a later story would have to pick a mechanism, the architecture spine wins. AD ids stay as written in `ARCHITECTURE-SPINE.md`. They are not renumbered.
- The spine's stack assumptions are accepted: Node.js 26.13.1, TypeScript 7.0.2, React 19.3.1, Vite 8.3.8, `@xyflow/react` 13.0.2, Zod 4.6.7, Hono 4.13.19, better-sqlite3 13.2.0, Python 3.14.10, FastAPI 0.164.0, Uvicorn 0.54.0, Pydantic 2.14.3, Pillow 13.0.0, opencv-python-headless 5.1.0.95, rembg 2.0.87, onnxruntime 1.32.0. They are not re-chosen here.
- Persistence is SQLite plus one blob directory. PostgreSQL and pgvector are not v1 options.
- UX rows marked below as overridden are kept so the conflict is visible. They do not become stories.

Conflicts recorded during extraction:

1. **Bound exhaustion is `needs decision`.** EXPERIENCE.md says a failed model call retries up to the critic bound and then shows `failed`. AD-9 says checklist misses and model or network failures share that counter, and exhaustion sets `needs decision` on the critic execution. `failed` is a stop outside that bound, such as a missing blob or a contract that fails at execution. The spine wins. The PRD's "exhausted critic waits for Tai" matches `needs decision`.
2. **No single GPU lock.** EXPERIENCE.md queues local text and vision behind image generation and shows "Queued. The GPU is on another image." AD-15 gives each local route its own concurrency limit, default 1. A local text or vision call does not wait on the image permit. OpenRouter calls and `game.pixel` take no local permit. The UX single-GPU stall is not a kernel rule.
3. **Which tier is local is not chosen.** EXPERIENCE.md states intended laptop defaults: text OpenRouter, vision OpenRouter, image local. AD-13 says those defaults are not a product rule. Runtime, weights, and which of text, image, and vision is local stay in the engineering record.
4. **The product does not parse the World Bible.** EXPERIENCE.md says a dialogue delta names tone and era when the bible states them. AD-12 says the kernel does not parse the bible. Tone, era, and letter voice are checklist items. FR-4 still requires the dialogue artifact to be presented so the operator can judge tone and era. That presentation is the inspector, not a parsed delta.
5. **`delta` on the status stream is the first missed reason, or null.** EXPERIENCE.md also uses the delta for "checklist passed", GPU sentences, and tone and era. The spine's status event uses `delta` only for the first missed item's reason, or null. The status word carries the rest.
6. **Tailwind and a UI kit are not adopted.** EXPERIENCE.md already refuses the addendum's Tailwind proposal. DESIGN.md is the visual identity. The spine defers Tailwind and a UI kit. React and `@xyflow/react` are spine assumptions and do override the earlier UX note that refused to adopt the addendum's React and xyflow proposal as an experience contract.

## Requirements Inventory

### Functional Requirements

FR-1: The operator can place registered nodes on one browser canvas, connect them, and start a run. The canvas shows each node as idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, or failed. A cache hit is cached. A critic that is judging is validating. A passed check waiting for the operator is waiting for approval. An exhausted critic is needs decision. The operator can save a graph, see saved graphs, and open one again. The node inspector sets that node's inputs, including an emotion list and a retry bound, and can view an image artifact. An edge is refused when the upstream output does not satisfy the downstream input contract. An unregistered node type cannot be placed. Status, token progress for model nodes, and artifact links update during the run.

FR-2: The operator can run a graph again, or recover a failed node, without redoing nodes whose inputs are unchanged. A completed node whose inputs match a previous completion is not executed again and does not call a model. When one node fails on a model or network error, every node that already completed stays completed. The failed node can be started again on its own. The rest of the graph is not discarded. A cache hit records zero hosted-model cost for that node.

FR-3: The operator can store more than one World Bible version, choose which version a run uses, and attach existing letters and images as style exemplars. The operator supplies those files. The product does not scan the game folder. Every generative node in the run receives the pinned bible and the exemplars that apply. Lore, dialogue, and corporate letters are produced from the bible, the node's instruction, and any letter exemplars. Image nodes receive the bible's visual constraints, any image exemplars, and the node's instruction. The run record names the bible version and the exemplars used. Outputs of a run with no bible are marked not canon-checked.

FR-4: The operator can produce lore, dialogue, and corporate letters as separate artifacts. A text node declares its kind. Each result is readable on the canvas before the human gate. Lore is stored as world fact, dialogue as spoken lines, and a corporate letter as an in-world document. When letter exemplars are attached, a corporate letter is presented beside them. When the operator is judging dialogue, the artifact is presented so tone and era can be judged. The product does not send a corporate letter to a real recipient.

FR-5: The operator can generate one icon artifact per instruction, or one portrait artifact per named emotion for one character, from an instruction, the World Bible, and any image style exemplars. Portraits of one character in one run are presented together at the human gate. Same person, same face and costume, with the named emotion as the change, is the operator's judgment. The product stores no identity score. When a node is configured to remove a background, crop, resize, or center the figure, that step is deterministic and repeatable for the same source artifact and the same settings, and it runs on the operator's machine. The model call does not claim that geometry. Pixel-grid size, a fixed palette, and atlas packing apply only when the operator sets them on that node. Draft versus production quality is not a v1 control.

FR-6: The operator writes at least one checklist item on the critic and sets the retry bound. The bound is an integer, and the run uses the value set at start. A critic with no bound or an empty checklist does not start, and the canvas shows what is missing. Each item is recorded met or missed. A miss has a written reason. Tone, era, letter voice, style-exemplar match, and composition are checklist items the operator writes, not a separate score. A pass is every item met. A fail is one or more items missed. On a fail the node may generate again, up to the bound, then enters needs decision and stops calling the model. From needs decision the operator can reject the artifact, change the checklist or the instruction and run that node again, or raise the bound and run that node again. Accept is not available from needs decision. A pass enters waiting for approval. Export still requires the human gate.

FR-7: The operator can accept or reject each artifact at the human gate. The human gate is only waiting for approval, after a passed checklist. Reject leaves the artifact in the run record and makes it ineligible for export. The operator can change the instruction and run that node again. Accepted artifacts are the only ones export copies. The decision records the operator action, the time, the run, and the artifact checksum. There is no second role and no timeout that accepts. Style match is the operator's judgment. The critic's reason is input to that judgment. An image artifact can be viewed at native size and magnified.

FR-8: Nodes exchange artifact references. File bytes are not placed on the queue between nodes. Each artifact has a checksum. A read-back that does not match the checksum is a failed read. The operator can open any artifact from a run. Export copies only accepted artifacts into a folder the operator chooses on the local machine or the Ubuntu VPS, and leaves the stored originals in place. The game folder layout is not specified. Export satisfies this requirement by copying into the chosen folder.

FR-9: The operator can list prior runs of a saved graph, open one, and see what happened to each artifact. Each transformation, checklist result, and human-gate decision is appended and points at the artifact checksum. The run record is not rewritten in place. A later attempt appends a new entry. The record shows the tier of each generative call, whether that tier used a local endpoint or OpenRouter, and the hosted cost.

FR-10: The operator can set each tier, text, image, or vision, to either a local endpoint or OpenRouter. A tier with a local endpoint sends its calls there, does not go to OpenRouter, and shows zero hosted cost. A tier without a local endpoint sends its calls to OpenRouter, and the run record says so and shows the hosted cost. By the time the game pipeline meets SM-1 and SM-2, at least one tier it uses is running on a local endpoint. The operator can clear the OpenRouter credential. Tiers assigned to OpenRouter then fail with a visible error and do not send the prompt out. Tiers assigned to a local endpoint still run. Deterministic crop, resize, and background removal do not call a model. Which tier is local, the runtime, and the weights are not chosen in this inventory.

FR-11: The operator can complete UJ-1 using the local machine or the Ubuntu VPS for the runner, the deterministic steps, and the local models, and OpenRouter for the tiers that stay hosted. The operator can move the runner, a deterministic worker, or a local model endpoint to the Ubuntu VPS without changing the graph. A further cloud host is an operator choice for a worker that fits neither the laptop nor the VPS. It is not a prerequisite for the game outputs.

FR-12: A pack registers with the core by supplying its node contracts. The game pack is the only product pack v1 implements. The core has no nodes whose behavior mentions lore, dialogue, corporate letters, icons, portraits, or style exemplars. Registering the game pack does not require a change to scheduling, cache keying, the run record, or the rule that edges must match contracts. A pack with no game nodes can be registered without those changes. That empty pack has no domain behavior and is not a product pack. v1 does not implement a second domain pack.

FR-13: The product repository contains `docs/engineering-record.md`. It is not the PRD and it is not stored only under `_bmad-output`. Each entry added during implementation states the step, the decision, and what the technology is for. A technology the running pipeline does not use is absent. A reader can follow the record from an empty repository to a run that satisfies UJ-1 without reading the blueprint. The running product does not read or write this file, and the web app has no route for it.

Success metrics the stories must be able to demonstrate, without becoming extra features:

- SM-1: One character has an accepted lore artifact, an accepted dialogue artifact, and an accepted corporate letter, judged by Tai as matching the existing letter style, and exported. Validates FR-3, FR-4, FR-6, FR-7, FR-8.
- SM-2: That character has an accepted icon and an accepted portrait for every emotion Tai named, judged as matching the existing art, and exported. Validates FR-5, FR-6, FR-7, FR-8.
- SM-3: An empty pack and the game pack can both be registered with no change to scheduling, cache keying, or the run record. The empty pack ships no domain behavior. Validates FR-12.
- SM-4: In a game run that meets SM-1 and SM-2, at least one tier runs on a local endpoint, and every OpenRouter call is recorded with its hosted cost. Validates FR-10.
- SM-5: The engineering record lets a reader follow the steps from an empty repository to a run that meets SM-1 and SM-2. Validates FR-13.
- SM-C1: Do not count a FinOps or native-mobile pack shipped before SM-1 and SM-2.
- SM-C2: A tier configured with a local endpoint has zero hosted-call share.
- SM-C3: Do not count unused technologies named in the engineering record.

User journey held by the requirements:

- UJ-1: Tai attaches style exemplars, places text and image steps, names emotions, sets the retry bound, starts the run, reads each artifact and any critic notes, accepts what belongs in the game, rejects the rest, and exports the accepted artifacts to a chosen folder. A later run with the same inputs returns completed nodes from cache. An OpenRouter failure after some nodes have completed leaves those nodes completed. The failed work retries up to the bound, then waits for Tai.

### NonFunctional Requirements

NFR-1: Integrity. An artifact whose bytes are missing or whose hash does not match its checksum is a failed read. It is not presented as the stored original.

NFR-2: Durability. A failed node does not discard sibling nodes that completed in the same run.

NFR-3: Bounds. A critic retries only up to the bound the operator set, then waits. There is no unbounded critic retry.

NFR-4: Exact work. Crop, resize, centering, and background removal are deterministic on the operator's machine when the operator configures them. The same source bytes and the same op list yield the same output bytes. Models handle wording, depiction, and visual judgment in the critic.

NFR-5: Visibility. For each run the operator can see which generative calls stayed on a local endpoint, which went to OpenRouter, and what the hosted calls cost. A local call and a cache hit show zero hosted cost. v1 does not block a run at a budget and does not enforce a spend cap.

NFR-6: Style. New letters and new images are judged by the operator against the style exemplars the operator attached. The product does not claim an automated identity score.

NFR-7: Single user. v1 has no login, no account, and no second role. Whoever can reach the process is the operator. There is no timeout that accepts on the operator's behalf.

NFR-8: Placement. The runner and the deterministic steps run on the local machine, or on the Ubuntu VPS when a worker needs a server. Any other cloud host is only for a worker that fits neither. Moving the runner to the VPS does not change the graph.

NFR-9: Providers. Each tier is either a local endpoint or OpenRouter, never both, and never a second hosted provider. The game pipeline that meets SM-1 and SM-2 has at least one of text, image, or vision on a local endpoint.

NFR-10: Privacy of calls. A call on a local endpoint stays on that endpoint. An OpenRouter call may send the prompt, the World Bible context used for that node, the style exemplars that node needs, and any image the node attaches. The run record shows which route was used and does not store the prompt, the bible text, or exemplar bytes. Clearing the OpenRouter credential stops hosted calls before any prompt is sent.

NFR-11: Output safety. Corporate letters are fiction. The product does not send them to real recipients.

NFR-12: Retention. Artifacts remain until the operator deletes them. v1 has no retention period and no automatic deletion. A copy already exported is outside the delete control. Delete removes blob bytes, leaves every record entry, and drops cache entries whose stored refs include that checksum.

NFR-13: Reachability. The process is reachable only by Tai. v1 does not add encryption at rest or access control beyond the operator's machine and VPS.

### Additional Requirements

No external starter template is specified. Epic 1 Story 1 is the greenfield structural seed, not a third-party generator.

- Structural seed: `apps/web` (canvas, inspector, gates; imports contracts only), `apps/runner` (HTTP, SSE, composition root), `apps/worker` (deterministic image ops; no dependency on `packages/core` or `packages/pack-game`), `packages/contracts` (graph document, refs, statuses, route table, JSON Schema), `packages/core` (registry, scheduler, cache, gateway, record, blob index), `packages/pack-game` (`game.text`, `game.icon`, `game.portrait`, `game.pixel`). Data directory is one SQLite file plus `blobs/`, one file per sha256. They move together.
- AD-1: Microkernel. Node types enter through a register call that supplies a type id, a config schema, and port declarations. The type id is `{packId}.{nodeName}`. The pack id `core` is reserved. A duplicate type id is rejected. The kernel never imports a pack. A pack never imports the kernel. Pack code receives an execution context and calls the gateway through that context. v1 domain types are `game.text`, `game.icon`, `game.portrait`, and `game.pixel`. The kernel has no type whose behavior mentions lore, dialogue, letters, icons, portraits, emotions, or style exemplars. v1 loads `pack-game` only. An empty pack can be registered beside it and adds no node types.
- AD-2: The runner is the only writer of graph documents, run snapshots, the run record, blobs, the cache, bible versions, exemplars, and tier routes. The canvas sends commands and renders what the runner returns. It does not compute a second status. The runner mints every run id and every execution id. `packages/contracts` holds the one route table both sides use. Command bodies: save graph (the document), list graphs, open graph, store bible version (bytes and a label, returns a new version id), list bible versions, store exemplar (bytes, returns an artifact ref), list exemplars, list node types, start run `{ graphId, bibleVersionId or null, exemplarSha256s in operator order }`, list runs for a graph id, open run, retry node `{ executionId }`, edit and rerun `{ executionId, config, checklist? }`, raise the bound `{ executionId, bound }` where `executionId` is the critic and `bound` is the new absolute integer, decide `{ executionId, sha256, action }`, subscribe to status, read artifact, delete artifact, set tier route, set the OpenRouter credential, clear the OpenRouter credential, export `{ runId, directory }`. The target of `edit and rerun` remains the generative execution. `config` is validated against that execution's published schema. A critic id is refused as `executionId`. When `checklist` is present, the runner atomically updates the checklist on the linked critic's snapshot before it restarts the target. When `checklist` is absent, that critic snapshot's checklist stays as it was. The rest of the run snapshot stays frozen, and the saved graph is unchanged. `open run` returns the snapshot, the latest status per graph node and per execution, and the record entries. The live stream is not the history.
- AD-3: One graph document in `packages/contracts`. Fields: `schemaVersion` (integer, v1 is 1), `id`, `name`, `nodes`, `edges`. A node is `id`, `typeId`, `position` with numeric `x` and `y`, and `config`. An edge is `id`, `source`, `sourcePort`, `target`, `targetPort`. `position` is layout only. It is stored so the canvas can reopen the graph. It is not execution input and it is not part of the cache key. The view library is `@xyflow/react`. It is not the store.
- AD-4: A port is `{ id, direction, mediaType, required }`. `direction` is `in` or `out`. `mediaType` is `text` or `image`. v1 port ids are those two words, and each v1 type has at most one input and one output. `game.pixel`'s image input is required. Every other v1 input is optional. Cycle detection runs on data edges only. A data cycle is rejected and the edge is not stored. A data edge is legal only when both ports exist, their media types are equal, and the target port does not already have an edge. A second edge into the same port is refused and is not stored. The scheduler starts an execution when every required input has a ref. An unconnected optional input does not block. A critic declares no ports. `core.critic-text` may target only a text output. `core.critic-vision` may target only an image output. The registry entry includes `targetMediaType` of `text`, `image`, or null. `config.targetNodeId` is the control return. The operator does not draw that return. The scheduler feeds `core.critic-text` the target text refs and the run's text exemplar refs. It feeds `core.critic-vision` the target image refs and the run's image exemplar refs. A node is the target of at most one critic. A critic cannot target a critic.
- AD-5: Nodes, the queue between nodes, and the record carry refs, never bytes. One blob store, owned by the runner, holds bible bytes, exemplar bytes, and outputs. Identity is the lowercase hex SHA-256 of the bytes. The ref is `sha256`, `mediaType`, `byteLength`, and optional `meta`. Every `meta` value is a string. Port media types stay `text` and `image`. Artifact `mediaType` is `text/plain; charset=utf-8` or `image/png`. A `text` port accepts only the text MIME. An `image` port accepts only `image/png`. The gateway stores model output bytes and returns refs. Pack code does not write the blob store. Delete removes blob bytes, leaves every record entry, and drops any cache entry whose stored refs include that sha256. A later read whose bytes are missing or whose hash does not match is a failed read. The pixel worker is not a second store.
- AD-6: Cache key material is node type id, `config`, the input sha256 list, the bible version id or an empty string, the sha256 list of exemplars that node receives, and the gateway binding or an empty string. Input hashes follow the node type's port order. Absent optional ports are omitted. Exemplar hashes follow the start-run array order. Do not sort hashes. The binding is the snapshotted tier, mode (`local` or `openrouter`), and target (local base URL or OpenRouter model id). Position, attempt, critic notes, and run id are not material. Config values are string, boolean, integer, array, or object. Canonical JSON is UTF-8, object keys sorted lexicographically, arrays in the stated order, no insignificant whitespace, integers with no fraction. The key is the lowercase hex SHA-256 of those bytes. Lookup is skipped for a critic retry, retry-node, edit-and-rerun, and raise-the-bound. A skipped lookup still writes on success. A non-critic node writes its output refs when it reaches `completed`. A critic writes when the checklist passes, before the human gate. The stored value is the judgment, one row per checklist item as in AD-8. `needs decision`, `failed`, and a reject write nothing for the critic. A generator hit copies the stored refs, appends a cache-hit entry, records hosted cost 0, sets `cached`, and does not call the implementation. A critic hit first appends a `checklist-result` of the copied judgment in this run, then a cache-hit entry, records hosted cost 0, does not call the model, and sets `waiting for approval`. That `checklist-result` is the pass AD-10 requires for accept. It does not set `cached`. Export still needs a decision in that run. A generator that completed is replayed even when its critic has not passed. A new sample requires one of the skip-lookup commands, naming one execution. Siblings stay as they are.
- AD-7: Start copies into the run the graph document, the bible version id or none, the exemplar sha256s in the order given, the tier-route snapshot, and each critic bound. That snapshot is what the attempt executes. Past record entries are not rewritten. The saved graph changes only through save graph. Edit-and-rerun replaces that execution's config with the submitted object. The object must be a complete instance of the type's published config schema. It skips cache lookup and runs that execution. Raise-the-bound stores the new absolute integer on the critic snapshot. Attempts already spent still count. The new bound is the total re-executions allowed after the first attempt, not a fresh counter. It then re-executes the critic's target with cache lookup skipped and leaves the saved graph unchanged. `retry node` continues the same run, skips cache lookup for that execution, and leaves every other execution as it is. Start, as a new run, may hit the cache.
- AD-8: The run record is a sequence of entries ordered by a per-run integer. An entry is never updated or deleted. The first entry stores the bible version id or null and the exemplar sha256s in snapshot order. Later kinds are `node-started`, `node-finished`, `cache-hit`, `checklist-result`, `gate-decision`, and `model-call`. Each entry stores the time in UTC ISO-8601, the execution id, and the artifact sha256s it concerns. `checklist-result` stores one row per item: `itemId`, `result` of `met` or `missed`, and `reason` as a string or null. `reason` is required when `result` is `missed`. `gate-decision` stores `accept` or `reject`, the time, the run id, and the checksum. `model-call` stores the tier, `local` or `openrouter`, the hosted-cost amount as a decimal string, the currency string or null, and token counts as integers or null. It does not store the prompt, the bible text, or exemplar bytes. A local call and a cache hit store amount `0` and a null currency. The record does not store a computed total.
- AD-9: The only status words are `idle`, `queued`, `running`, `validating`, `retrying`, `cached`, `waiting for approval`, `needs decision`, `completed`, and `failed`. The runner sets them. A generator's model call is `running`. A critic's model call is `validating`. The bound is an integer greater than or equal to 0, read from the critic snapshot. It is the number of re-executions allowed after the first attempt, counted separately per execution. Checklist misses and model or network failures share that counter. Exhaustion of the bound sets `needs decision` on the critic execution, and model calls for that pair stop. The target stays `completed` when it has output refs. Edit-and-rerun names the target execution. Raise-the-bound names the critic execution. After either command produces new target output refs, the runner starts that critic with cache lookup skipped. `retry node` on a `failed` execution leaves its critic as it is. From `needs decision` the operator may reject, edit and rerun, or raise the bound. Accept is refused. `failed` is for a stop outside that bound, such as a missing blob or a contract that fails at execution. The operator may retry that execution. Completed siblings stay completed. A canvas node that owns several executions shows the first match in this order: `failed`, `needs decision`, `waiting for approval`, `retrying`, `validating`, `running`, `queued`, `cached`, `completed`, `idle`. The inspector shows each execution's own word. On reject, that execution returns to `idle`.
- AD-10: The human gate is the `waiting for approval` status after a recorded pass. It is not a placeable node. Accept and reject are per artifact checksum, in one run. Accept is refused unless that artifact has a pass in this run. Accept is refused from `needs decision` and from `idle`. There is no second role and no timer that accepts. A repeated accept for the same run and checksum appends nothing. A later accept for a checksum already rejected in that run is refused. Reject appends a decision, makes that checksum ineligible for export in that run, and sets that execution to `idle`. The decision stores the action, the UTC time, the run id, and the checksum. Style match and same-person are the operator's judgment. The product stores no identity score. The inspector shows the child artifacts of one portrait parent together at the gate. The side-by-side compare of an artifact and its exemplars is in the inspector, not on the canvas.
- AD-11: `core.critic-text` and `core.critic-vision` are kernel types. They differ only by the tier they call, text or vision. The image tier is not a critic tier. The operator sets the checklist, the bound, and `targetNodeId`. The operator does not invent a tier name. Start is rejected with `checklist-missing` or `bound-missing`, and no run id is minted, when any critic has an empty checklist or no bound. The judgment must include every checklist item id. An omitted item is a miss whose reason is `no judgment recorded`. A miss carries a written reason. The kernel parses that judgment. Pack code does not. Context `misses` is a list of `{ itemId, reason }` for missed items only. It is empty on the first attempt and on a model or network retry. The pack includes that list in the gateway request for a checklist retry. The list is not cache-key material. A model or network retry carries an empty miss list. `game.text` config carries `kind` of `lore`, `dialogue`, or `corporate-letter`, plus `instruction`, and sets `meta.kind` to that kind. `game.icon` config carries `instruction` and returns one image ref. `game.portrait` config carries `character` and `emotions`. A type may supply `split(config)` returning a list of `{ config, meta }`. Meta values are strings. `game.portrait` is the only v1 split: one entry per emotion. The pack sets `meta.character` and `meta.emotion`. The kernel copies `meta` onto the child's output ref and does not read the keys. The saved graph is not modified. The snapshot holds one child per list entry. Child ids are the parent id, a dot, and a zero-based index. They are not UUIDs. A data edge into the parent is copied onto every child. A data edge out of the parent schedules the downstream node once per child. Each of those executions receives that child's one output ref. Its execution id is the downstream graph-node id, a dot, and the same index. A critic that targeted the parent is cloned once per child, with the same checklist and bound. The clone's execution id is the critic's canvas-node id, a dot, and the child index. The clone is fed only that child's output refs. `split` returns configs that validate against the type's published schema. The canvas still shows the parent node and the original critic, aggregated by AD-9. There is no Character, World, or Emotion entity in the kernel. Batch iteration over a folder is not a kernel feature.
- AD-12: A world-bible version is an immutable blob plus a label and a version id. Changing the text creates a new version. A run pins one version id or none. Exemplars are blobs the operator uploads with store exemplar. No other blob is a bible or an exemplar. Every generative execution receives the pinned bible ref, or null when the run pinned none, plus the exemplar refs whose MIME matches its output. The gateway rejects a generative request that omits the pinned bible sha256 or any of those exemplar sha256s. The kernel does not assemble the prompt string and it does not parse the bible. When the pin is null, the kernel sets `meta.canonChecked` to `no` on each generative output. Otherwise it sets `yes`. Bible and exemplar bytes are not copied into the run record. The product does not scan a game directory.
- AD-13: The only tier names are `text`, `image`, and `vision`. Each route is either a local endpoint or OpenRouter. The gateway is the only component that holds the credential and opens a provider connection. The execution context and the gateway request are types in `packages/contracts`. The context is `config`, `inputs`, `bible`, `exemplars`, `misses`, `readBlob(sha256)`, and `callGateway(request)`. `inputs` is an array of artifact refs in port order, with absent optional ports omitted. `readBlob` returns the raw bytes. `request` is `tier`, `bibleSha256` or null, `exemplarSha256s`, and `parts`. Each part is an object with either a `text` string or a `sha256` string, and not both. `callGateway` returns an array of artifact refs. The gateway checks `bibleSha256` and `exemplarSha256s` against the context before it builds a provider payload. `callGateway` stores output bytes and returns refs. The pack does not see provider payloads. Critics use this same port. An OpenRouter tier with no credential fails in the gateway, with the error code `credential-missing`, before any socket to OpenRouter opens. Prompt, bible, exemplar, and image bytes stay on the machine. Local tiers still run. A local route never contacts OpenRouter and records hosted cost 0. v1 does not block a run on a budget. The tier-route snapshot includes each local route's concurrency limit, and the in-flight run uses that integer. Which tier is local, the runtime, the weights, and the local adapter's wire format are not chosen here. They are recorded in the engineering record when chosen. Packs keep calling the gateway port.
- AD-14: `game.pixel` is a downstream image-to-image node. It does not call the gateway. The pack registers the type, the ports, and the config schema. It does not execute the ops. The runner calls the worker. The worker base URL is runner configuration, not part of the graph. The request is `POST {baseUrl}/run` as `multipart/form-data`: part `source` is the raw bytes, part `ops` is a JSON array of objects in the order below, each with `op` and that op's settings fields. The response body is the raw `image/png` bytes. The worker persists nothing. It does not hash and it does not call back. The runner hashes the output, requires `image/png`, stores the blob, and that hash is the ref. An op runs only when the node config sets it. The order is `remove-background`, `crop`, `center`, `resize`, `palette`, `pixel-grid`, `atlas`. Settings are one JSON Schema in `packages/contracts`, which the worker copies. `remove-background` is a boolean, and the runner includes that op only when the value is true. `crop` is x, y, width, height. `resize` and `center` are width and height. `palette` is a list of colors, each `#` plus six lowercase hex digits. `pixel-grid` is cellSize. `atlas` is columns, cellWidth, and cellHeight. Those numbers are integers. Any other palette spelling fails the pixel execution. The model node that produced the source does not report those ops as done.
- AD-15: Each local route stores its own integer concurrency limit. A route the operator has not set uses 1, for text, image, and vision alike. The scheduler does not start a local call of that tier above its own limit. A local text or vision call does not wait on the image permit, and a local image call does not wait on the text or vision permit. OpenRouter calls do not take a local permit. `game.pixel` does not take one. The limit is configuration on the route, not a hardware name in the scheduler.
- AD-16: The canvas places a type only if the runner's registry lists it. An unregistered type is not placed. `list node types` returns `typeId`, `targetMediaType`, `ports`, and `configSchema`. `configSchema` is JSON Schema draft 2020-12. The canvas renders inspector fields from that document. `apps/web` does not import `packages/pack-game`. Presentation that is about a media type (text compare, image compare, magnify) lives in the web app once, in the inspector, not once per pack and not on the canvas.
- AD-17: Export's body is `{ runId, directory }`. The runner writes only that directory. It copies an artifact only when the latest decision stored for that same run id and sha256 is accept. It writes into a temporary directory beside the target and moves it into place only when every file and `manifest.json` have been written. On failure the target is unchanged and the error code is `export-failed`. Stored blobs stay. The file name is the sha256 plus `.txt` for the text MIME and `.png` for `image/png`. `manifest.json` lists sha256, media type, node type, and meta, including `meta.kind` and `meta.canonChecked`. That manifest is the whole layout contract in v1. The game directory structure is not decided here.
- AD-18: v1 has no authentication middleware and no account. Whoever can reach the runner is the operator. The default bind is loopback when the browser and the runner share a machine. Moving the runner to the Ubuntu VPS is a bind-address and data-directory change, not a graph change. Another cloud host is allowed only for a worker that fits neither the laptop nor that VPS. Persistence is one directory: the SQLite file and the blob directory. `docs/engineering-record.md` is a repository file. The running product does not read or write it, and the web app has no route for it. The runner allows one configured browser origin. It does not allow every origin. The runner writes structured logs to its own stdout. A model log line does not include the prompt or the credential. Tier routes and the OpenRouter credential live in the runner database, not in a committed file.
- Conventions that stories must keep: package ids are kebab-case. Status words and tier names are the PRD strings, lowercase, including the spaces in `waiting for approval` and `needs decision`. Graph, run, canvas-node, and bible version ids are lowercase UUID strings. A split child id is the parent id, a dot, and a zero-based index. Artifact identity is the sha256, not a second id. JSON is UTF-8. Times are UTC ISO-8601. Hosted-cost amounts are decimal strings. Errors are an object with `error.code` and `error.message`. Closed codes include `checklist-missing`, `bound-missing`, `credential-missing`, `checksum-mismatch`, `edge-refused`, `type-unregistered`, and `export-failed`. Status is a server-sent event named `status`. The data is `runId`, `executionId`, `graphNodeId`, `status`, `delta`, `artifacts`, `tokenIn`, and `tokenOut`. `graphNodeId` is the placed canvas-node id. `executionId` is the child, the critic clone, or the minted execution id. `artifacts` is that execution's output refs only, and it is empty until one exists. `delta` is the first missed item's reason, or null. Token fields are null when the provider sends none.
- v1 node catalog: `core.critic-text` (checklist, bound, `targetNodeId`, text tier, no ports), `core.critic-vision` (same, vision tier, image target), `game.text` (kind plus instruction; optional text in, one text out), `game.icon` (instruction; optional image in, one image out), `game.portrait` (character plus emotions; split into one child per emotion; optional image in copied to each child; one image out per child), `game.pixel` (geometry settings; required image in, one image out).
- Checklist edit from needs decision stays a FR-6 requirement: the operator can change the checklist or the instruction and run that node again. The spine does not add a fourth command. `edit and rerun` is `{ executionId, config, checklist? }` (AD-2). The target remains the generative execution, `config` is validated against that execution's schema, and a critic id is refused. When `checklist` is present, the runner atomically updates the checklist on the linked critic's snapshot before it restarts the target. When `checklist` is absent, that critic snapshot's checklist stays as it was. That write does not thaw the rest of the run snapshot and does not change the saved graph (AD-7). Raise-the-bound still names the critic execution. Accept stays refused from needs decision.

Explicitly not in v1, and not an epic:

- FinOps pack and native-mobile pack. No second product pack. No batch iterator over a folder. Emotion lists are the portrait split, not a batch node.
- Accounts, roles, login, a split between author and approver, monetization, multi-tenant hosting, and a pack marketplace.
- Sending real email. A game-engine importer. A prescribed game-folder layout.
- A critic that retries without an operator-set bound. A second hosted provider. Draft and production image-quality modes. 3D textures, character stats, and biography as their own artifacts. Frame-by-frame animation.
- Spend caps, automatic fallback across hosted providers, retention jobs, encryption at rest.
- Scanning the game directory for style exemplars.
- BullMQ, Redis, PostgreSQL, pgvector, Langfuse, the Vercel AI SDK, Fastify, Tailwind, a UI kit, and `node:sqlite`.
- A structured schema inside the World Bible. The engineering record as a product screen. Choosing the local runtime, the weights, or which tier is local inside an epic.

### UX Design Requirements

UX-DR1: Implement the DESIGN.md color tokens as the only palette. Surface `#F3F4F6`, surface-raised `#FFFFFF`, ink `#1B1E23`, ink-muted `#5E6772`, line `#767C88`, accent `#0E6B56` with accent-foreground `#FFFFFF`, attention `#8A4B08` with attention-foreground `#FFFFFF`, danger `#8E2A2A` with danger-foreground `#FFFFFF`, local `#1E4D78`, hosted `#5C3D7A`. Light only. No dark palette, no gradients, no decorative illustration, no second brand. Chrome stays on surface and surface-raised so artifact pixels carry the color.

UX-DR2: Map token roles to status and actions. Ink is primary text and the words idle, completed, and cached. Ink-muted is secondary text and queued. Accent text, with no accent fill behind the word, is running, validating, and retrying. Attention text, with no attention fill behind the word, is waiting for approval and needs decision. Danger text is failed. A danger fill, if one is drawn, uses danger-foreground on danger. Accent fill is only Start and Accept. Save, Delete, Run this Node again, Reject, Edit and rerun, Raise the bound, and export confirm use ink on surface-raised with a 1px line border. Local and hosted colors appear only on the route label, never on a node, an artifact, or a gate action.

UX-DR3: Load IBM Plex Sans and IBM Plex Mono. UI text is IBM Plex Sans 14px weight 400 line-height 1.45. Status words and gate actions are IBM Plex Sans 14px weight 600 line-height 1.45. Field labels, the emotion name, and tier names are IBM Plex Sans 12px weight 600 line-height 1.3 letter-spacing 0.04em. Token progress, hosted cost, native image size, and the route line in the run record are IBM Plex Mono 13px weight 400 line-height 1.4.

UX-DR4: Use the spacing scale 4, 8, 12, 16, 24, 32. Related controls use 8 or 12. Inspector padding is 16. Dialog padding is 24. Canvas gap is 12. Canvas padding is 16. Resting inspector width is 360px. At waiting for approval and at needs decision the inspector width is 50%. Corners are 2px for the canvas inset, the run record, and list rows; 4px for the node, gate actions, tier routes, image compare, and the bible control; 6px for the inspector and the export dialog. Elevation is flat: surface-raised plus a 1px line border, no drop shadow. The tonal step from surface to surface-raised is not the separator. Status is the word, not a dot, a pill, or a status circle.

UX-DR5: Text pairs that must meet WCAG 2.2 AA are ink on surface, accent-foreground on accent, attention-foreground on attention, danger-foreground on danger, and the status and route words drawn as text on surface-raised: ink, ink-muted, accent, attention, danger, local, and hosted. The 1px line on surface and on surface-raised must clear 3:1. The focus ring is ink at 2px, drawn outside the control on the surrounding surface, including around Start and Accept, and that ring must clear 3:1. Page language is English. Status strings stay the PRD words.

UX-DR6: Canvas is the first surface on open. Tai places generative nodes and critic nodes. The canvas shows the status word, a short delta, token progress, and an artifact link on the node. Choosing an artifact link keeps the delta on the canvas and opens the side-by-side in the inspector. The full side-by-side is not drawn on the canvas. Save is available here and is not the accent fill. A refused edge is not drawn, and the canvas says "That output does not match the next input." An unregistered type is not placed, and the canvas says "That Node type is not registered." The canvas does not block a run at a budget. Empty canvas still offers placement and the stored bible versions. Cold load does not treat saved graphs or bible versions as absent while they are still being read, and it does not show a stale run in their place. The SSE `delta` field remains the first missed reason or null (AD-9, status convention). "checklist passed" is carried by the status word `waiting for approval`, not by parsing the bible into the delta.

UX-DR7: Node chrome is surface-raised, 1px line, 12px padding, 4px corners. The status word is always one of the ten PRD strings and uses the color roles in UX-DR2. A generative node holds its instruction and, for portraits, the emotion list. It does not hold the checklist or the retry bound. A critic holds the checklist, the retry bound, and `targetNodeId`. One portrait artifact per named emotion. One icon artifact per instruction. Post-process does not take a local model permit (AD-15). Do not implement the UX copy "Queued. The GPU is on another image." or "Queued. The GPU is generating an image." Those sentences encode the single-GPU stall that AD-15 rejects.

UX-DR8: Selecting a node opens the inspector. A generative node shows its instruction, its emotion list when it is a portrait, and the style exemplars it will receive. A critic shows the checklist, the retry bound, and `targetNodeId`. "Checklist needs an item." is associated with the checklist field. "Retry bound is missing." is associated with the bound field. While the selected node is running, validating, or retrying, the inspector shows that status word and the token progress, and the resting width stays 360px until waiting for approval or needs decision. At those two statuses the sheet is half the screen. Delete sits on the artifact the product is keeping. A copy already exported is outside delete. "Run this Node again" from `failed` runs that execution without discarding the graph. Completed nodes stay completed. Delete and "Run this Node again" use the secondary ink-and-line treatment and are at least 24 by 24 CSS pixels. The inspector shows each execution's own status word when one canvas node owns several executions (AD-9).

UX-DR9: Image compare and text compare live once in the inspector, keyed by media type, not once per pack (AD-16). An image artifact is shown at native size and magnified, beside its image style exemplars. A corporate letter is shown beside its letter style exemplars. A dialogue artifact is presented so the operator can judge tone and era. The product does not parse those fields out of the bible (AD-12). Portrait children of one parent are shown together at the gate. Each portrait is named with its emotion and the word artifact. Each style exemplar is named "style exemplar". Those names do not contain an identity judgment. The sheet says "Same person is your call." Chrome around the pixels stays surface-raised and ink. Any control on a native or magnified image is at least 24 by 24 CSS pixels. Native size uses the mono role.

UX-DR10: Gate actions live in the inspector. Accept is available only in waiting for approval, after a passed checklist, and it is the accent fill. Reject is beside Accept there. Reject keeps the artifact in the run record, makes it ineligible for export, removes Accept, returns that execution to idle, and the canvas says "Returned to idle." At needs decision the cluster offers Reject, Edit and rerun, and Raise the bound. Accept is absent. Those three actions use ink on surface-raised with a 1px line border, and the cluster uses a 1px attention border. They do not use an accent fill or an attention fill. There is no second approver and no timeout that accepts. Each of Accept, Reject, Edit and rerun, and Raise the bound is at least 24 by 24 CSS pixels. Edit and rerun and Raise the bound follow AD-7 and AD-9: edit-and-rerun submits the target execution's complete config, and raise-the-bound submits the critic execution and the new absolute integer.

UX-DR11: Tier routes are a panel opened from the canvas, not a separate settings app. It lists text, image, and vision and the route set for each. Tai sets each tier to a local endpoint or OpenRouter and can clear the OpenRouter credential. When the credential is missing, the panel says "OpenRouter credential is missing. Local Tiers are still running." OpenRouter tiers fail with that visible error. Local tiers still run. The three tiers stay listed. There is no empty tier list. Hosted cost is visible. The panel does not show a budget warning that stops the run. Do not encode the UX laptop defaults (text OpenRouter, vision OpenRouter, image local) as the initial product rule (AD-13). Route word "local" uses the local color. Route word "OpenRouter" uses the hosted color.

UX-DR12: The run record opens from a prior run. It shows the tier of each generative call, local versus OpenRouter, and hosted cost, in the mono role. Local calls and cache hits show "Hosted cost 0." The record names the bible version and the style exemplars used. A run with no bible says "Not canon-checked." A checksum mismatch says "Checksum did not match." and does not present that read as the stored original. Choosing an artifact opens it the same way as during a run: the delta on the canvas, the side-by-side in the inspector. An acceptance or a rejection records the operator action, the time, the run, and the artifact checksum. The sheet is surface-raised, 1px line, 16px padding, 2px corners. The record is not rewritten in place.

UX-DR13: Saved graphs is a list opened from the canvas. The list is withheld until it has been read, then shows one row per graph. A row is surface-raised, 1px line, 12px padding, 2px corners, UI text in ink. Enter on the focused row reopens that graph on the canvas. An empty list says "No saved Graphs." A failed read says "Couldn't read the list." and does not look like an empty list.

UX-DR14: Prior runs is a list of one saved graph's runs. The list is withheld until it has been read, then shows one row per run. The title uses UI text. The run's route and hosted cost use mono and ink-muted. Enter on the focused row opens the run record. An empty list says "No prior Runs." A failed read says "Couldn't read the list." and does not look like an empty list.

UX-DR15: Export opens from the canvas only after at least one acceptance in the run. If nothing is accepted, export does not open and nothing is copied. Focus moves to the first control in the dialog. Tai chooses a folder the runner can write, on the machine where the runner is running or on the Ubuntu VPS. Only accepted artifacts are copied. Stored originals remain. Rejected artifacts and artifacts in needs decision are ineligible. If the write fails, the dialog says "Nothing was copied." and the target directory is unchanged (AD-17). Confirm uses the secondary ink-and-line treatment, not the accent fill. The dialog is surface-raised, 1px line, 24px padding, 6px corners, no drop shadow. The game folder layout is not part of this dialog.

UX-DR16: The World Bible control is a single control on the canvas, available before the run starts. Tai can store more than one version and choose which version the run uses. The control is surface-raised, 1px line, 8px padding, 4px corners. The label uses the label role. The version name uses UI text in ink. The run record names the version that was pinned.

UX-DR17: The return loop is a 1px dashed stroke in the line color from the critic to the node named by `targetNodeId`. The canvas draws it when `targetNodeId` is set. Tai does not draw it. It is not a data edge and it is not the connect gesture. On a checklist miss it is the visible path for the retry the scheduler performs, up to the bound.

UX-DR18: Voice is short, concrete, English, with no cheerleading and no emoji. Binding sentences are: "Checklist needs an item.", "Retry bound is missing.", "OpenRouter credential is missing. Local Tiers are still running.", "Cached. No model call.", "Hosted cost 0.", "Same person is your call.", "That output does not match the next input.", "That Node type is not registered.", "Not canon-checked.", "Checksum did not match.", "Couldn't read the list.", "Nothing was copied.", "Returned to idle.", "No saved Graphs.", "No prior Runs." Do not add a budget warning that stops the run, an identity score, or a new status word for reject.

UX-DR19: Pointer and keyboard reach the same actions. Tab order on the canvas is World Bible control, Start, Save, Export, the node list in graph order, each node's artifact link, then the inspector when it is open. Enter on a focused node opens the inspector. Enter on Start starts the run. Enter on an artifact link opens the side-by-side and leaves the delta on the canvas. Enter on Save saves the graph. Connect: when a node is focused, Tai chooses the target and confirms with Enter. The same sequence is available as clicks. Drag remains available. Esc from the inspector returns focus to the selected node. When Export, Tier routes, Saved graphs, or Prior runs opens, focus moves to the first control inside it. Esc closes that surface and returns focus to the control that opened it. In the lists, Enter opens the focused row. In Tier routes, Tab reaches text, image, vision, and clear credential.

UX-DR20: A polite live region announces status, token progress, the queued sentence that the spine actually emits, and critic notes, without moving focus. An assertive live region announces failed, "Checklist needs an item.", "Retry bound is missing.", a refused edge, the missing OpenRouter credential, and "Checksum did not match.", without moving focus. The UI follows the platform reduced-motion preference. Status, token progress, connecting, magnifying, and opening a dialog then update with no animation. Banned motion includes celebratory motion.

UX-DR21: Desktop is the primary window: the canvas and a 360px inspector sit side by side. When the window cannot hold both, the inspector stacks under the canvas, and the half-screen review width still applies when the stack has room. There is no phone app and no native mobile surface.

UX-DR22: The product has no screens for login, a second approver, the engineering record, FinOps, native mobile, a game-engine importer, or sending a corporate letter. DESIGN.md and EXPERIENCE.md win over any later mock. They do not win over the PRD or the spine where the precedence section records a conflict.

### FR Coverage Map

FR-1: Epic 1 — Tai authors a graph on the canvas, saves and reopens it, and watches a run. Epic 2 adds image nodes to that same inspector; it does not add a second canvas.
FR-2: Epic 1 — A rerun uses the cache, and a failed node leaves completed siblings in place.
FR-3: Epic 1 — Tai pins a World Bible version and attaches style exemplars. Image nodes in Epic 2 consume the same pin.
FR-4: Epic 1 — Lore, dialogue, and a corporate letter are separate artifacts Tai can read.
FR-5: Epic 2 — Icons, one portrait per named emotion, and deterministic geometry on Tai's machine. The runner rules Epic 2 relies on are already in Epic 1: `split` for one child execution per emotion, and no worker call when the geometry op list is empty.
FR-6: Epic 1 — The checklist, the retry bound, and needs decision. A critic targeted at a parent is cloned per child here. Epic 2 points image outputs at that same critic.
FR-7: Epic 1 — Accept and reject are per checksum at waiting for approval. Epic 2 presents one character's portrait children together at that same gate.
FR-8: Epic 1 — Artifact refs, checksums, and export of each accepted checksum. Epic 2 does not add a batch export path.
FR-9: Epic 1 — The append-only run record, including tier and hosted cost.
FR-10: Epic 1 — Each of text, image, and vision is a local endpoint or OpenRouter. The route and the credential live in the runner database, not in the graph document. Which tier is local is not chosen here.
FR-11: Epic 1 — Moving the runner to the Ubuntu VPS changes the bind address and the data directory. The saved graph is the same document.
FR-12: Epic 1 — The game pack and an empty pack register without a change to scheduling, cache keying, or the run record.
FR-13: Epic 3 — `docs/engineering-record.md` lets a reader follow the build to a run that meets SM-1 and SM-2.

## Epic List

### Epic 1: Accept one character's text into a folder Tai chooses
Tai assembles a graph, pins a World Bible version, attaches letter exemplars, and produces lore, dialogue, and a corporate letter. He sets a checklist and a retry bound, accepts or rejects at the human gate, and exports the accepted files to a folder he chooses. A later run does not repeat finished work. He can see which tier each call used and what it cost, and point each tier at a local endpoint or OpenRouter. Those routes are runner state, not fields of the saved graph, so moving the runner to the Ubuntu VPS leaves the graph document untouched. The game pack registers onto a kernel that does not know the game.
**FRs covered:** FR-1, FR-2, FR-3, FR-4, FR-6, FR-7, FR-8, FR-9, FR-10, FR-11, FR-12
**Implementation notes:** First story is the structural seed. Stories on the kernel side and stories in `packages/pack-game` stay separate. Both kernel critics are registered here; `game.icon`, `game.portrait`, and `game.pixel` are not. SQLite, no login, loopback by default. Export is hash filenames plus `manifest.json`, one accepted checksum at a time. The full status vocabulary exists here. Runtime, weights, and which tier is local are not chosen.
**Epic 2 seam:** Three runner rules land here, so Epic 2 does not reopen the scheduler.
- Routes and the OpenRouter credential are rows in the runner database, written by `set tier route`, `set the OpenRouter credential`, and `clear the OpenRouter credential` (AD-2, AD-18). Start copies the tier-route snapshot onto the run (AD-7). The graph document is `schemaVersion`, `id`, `name`, `nodes`, and `edges` (AD-3). Node `config` is the node schema only. Endpoint URL, API key, and tier assignment are absent from it. A VPS move is a bind address plus the data directory (SQLite and blobs together), not a graph edit and not an env-file store. The canvas has to change and clear the credential, so a process environment is not the source of truth.
- A registered type may supply `split(config)` returning a list of `{ config, meta }` (AD-11). The snapshot then holds one child execution per entry. Child ids are the parent id, a dot, and a zero-based index. An inbound data edge is copied onto every child. An outbound data edge schedules the downstream node once per child, and that execution receives that child's one output ref. A critic whose target is the parent is cloned once per child and sees only that child's refs. Accept, reject, and export stay per checksum (AD-10, AD-17). The inspector can group one parent's children. v1 still has one output port per type (AD-4). `callGateway` may return several refs; that array is the gateway result, not a port type. There is no `ArtifactRef[]` node output for the critic, the gate, or export to iterate, and no batch iterator. Epic 2's only addition is `game.portrait` implementing `split`.
- The runner owns worker invocation (AD-14). It builds the ops list in AD-14 order and includes an op only when the config sets it. An empty list finishes the execution with the input ref and does not call the worker. A non-empty list is `POST {workerBaseUrl}/run`. There is no `enabled` flag and no job queue. `game.pixel` takes no local-model permit (AD-15). The Python worker ships in Epic 2. This empty-list rule ships here.

### Epic 2: Accept the character's icon and emotion portraits
Tai adds an icon step and a portrait step to the same graph, names the emotions, and gets one portrait artifact per emotion. Portraits of one character are judged together at the existing human gate. When he sets background removal, crop, resize, or centering, that work is deterministic on his machine. Pixel grid, palette, and atlas packing apply only when he sets them. Accepted images export through the same command as the text.
**FRs covered:** FR-5
**Implementation notes:** Adds `game.icon`, `game.portrait`, `game.pixel`, and `apps/worker`. `game.portrait` implements `split` and does not change the scheduler. `game.pixel` publishes the geometry schema; the Epic 1 runner passes the input ref through when the ops list is empty and calls the worker only when it is not. Uses the Epic 1 critic clones, per-checksum gate, per-checksum export, bible pin, and gateway. No second retry loop. No game-folder layout. No scan of the game directory.

### Epic 3: Leave a record a reader can follow
A reader who was not in the build can follow `docs/engineering-record.md` from an empty repository to a run that meets SM-1 and SM-2. The record states the step, the decision, and what each technology actually used is for. The running product has no screen for it.
**FRs covered:** FR-13
**Implementation notes:** Repository file only. Entries are appended as implementation proceeds and the epic is complete only once Epic 1 and Epic 2 have produced the run. It does not choose the local runtime, the weights, or which tier is local; it records that choice when implementation makes it. Unused technologies are left out.

## Epic 1: Accept one character's text into a folder Tai chooses

Tai assembles a graph, pins a World Bible version, attaches letter exemplars, and produces lore, dialogue, and a corporate letter. He sets a checklist and a retry bound, accepts or rejects at the human gate, and exports the accepted files to a folder he chooses. A later run does not repeat finished work. He can see which tier each call used and what it cost, and point each tier at a local endpoint or OpenRouter. Those routes are runner state, not fields of the saved graph, so moving the runner to the Ubuntu VPS leaves the graph document untouched. The game pack registers onto a kernel that does not know the game.

### Story 1.1: Save and reopen a graph

As an operator,
I want to open the canvas, name a graph, save it, and open it again from the list,
So that a character's pipeline has a saved document before any node runs.

**Acceptance Criteria:**

**Given** a new checkout
**When** the first story is implemented
**Then** the repo has `apps/web`, `apps/runner`, `apps/worker`, `packages/contracts`, `packages/core`, and `packages/pack-game`
**And** the pinned stack is Node.js 26.13.1, TypeScript 7.0.2, React 19.3.1, React DOM 19.3.1, Vite 8.3.8, `@xyflow/react` 13.0.2, Zod 4.6.7, Hono 4.13.19, `@hono/node-server` 2.1.9, and better-sqlite3 13.2.0
**And** `apps/worker` does not listen and does not implement image ops
**And** `packages/pack-game` registers no node types
**And** the web app imports `packages/contracts` only
**And** the running product has no route that reads or writes `docs/engineering-record.md` (FR-13, AD-18)

**Given** the runner process starts
**When** Tai opens the single configured browser origin
**Then** there is no login and no account (NFR-7, AD-18)
**And** the default bind is loopback
**And** the runner allows that one origin and does not allow every origin
**And** persistence is one data directory containing the SQLite file
**And** the bind address and the data directory are runner configuration, not fields of a graph document (FR-11, AD-18)
**And** the canvas is the first surface, in English (UX-DR6, UX-DR21)

**Given** the canvas is open
**When** Tai looks at it
**Then** the surface uses the DESIGN.md tokens: surface `#F3F4F6`, surface-raised `#FFFFFF`, ink `#1B1E23`, ink-muted `#5E6772`, line `#767C88`, accent `#0E6B56`, and accent-foreground `#FFFFFF` (UX-DR1)
**And** UI text is IBM Plex Sans 14px, weight 400, line-height 1.45 (UX-DR3)
**And** the canvas is flat, with a 1px line and no drop shadow, and the page is light-only (UX-DR4)
**And** Save is ink on surface-raised with a 1px line border, at least 24 by 24 CSS pixels, and it is not an accent fill (UX-DR2)
**And** the focus ring is ink at 2px, drawn outside the control (UX-DR5)
**And** an empty canvas shows no nodes and still lets Tai save (UX-DR6)
**And** while saved graphs or other runner data are still being read, the canvas does not show a stale run in their place (UX-DR6)

**Given** Tai names a graph and saves
**When** the runner handles save graph
**Then** it stores one document with `schemaVersion` 1, a lowercase UUID `id`, `name`, `nodes`, and `edges` (AD-3)
**And** `nodes` and `edges` are empty arrays
**And** `@xyflow/react` is the view, not the store (AD-3)
**And** the runner is the only writer of that document (AD-2)
**And** this story creates only the graph table

**Given** the saved-graphs list is opened
**When** the read has not returned
**Then** the list is withheld (UX-DR13)
**When** the read succeeds and there are no graphs
**Then** the list says "No saved Graphs."
**When** the read fails
**Then** the list says "Couldn't read the list." and does not look empty
**When** the read succeeds
**Then** each graph is one row on surface-raised, with a 1px line, 12px padding, 2px corners, and ink text at the UI size (UX-DR13)
**And** Enter on the focused row reopens that document on the canvas
**And** Esc closes the list and returns focus to the control that opened it (UX-DR19)

**Given** the canvas has focus
**When** Tai presses Enter on Save
**Then** the graph is saved
**And** the runner's error body, when a request fails, is `error.code` and `error.message`
**And** a model log line is not in scope for this story

### Story 1.2: Place a node only if the registry lists it

As an operator,
I want the canvas to offer only node types the runner has registered,
So that an unknown step cannot enter the graph.

**Acceptance Criteria:**

**Given** the runner starts
**When** its composition root loads pack modules
**Then** a pack registers by a call that supplies a type id, a JSON Schema, and port declarations (AD-1, FR-12)
**And** the type id is the pack id, a dot, and the node name
**And** the pack id `core` is reserved for the kernel
**And** a second registration of the same type id is rejected before the runner serves requests, and the failure names that type id
**And** a pack that uses the pack id `core` is rejected the same way
**And** `packages/core` does not import a pack, and a pack does not import `packages/core`
**And** `apps/web` does not import `packages/pack-game` (AD-16)
**And** this story adds no SQLite table
**And** the loader does not reference a scheduler, a cache, or a run record, because registering a pack must not require those modules (FR-12, SM-3)

**Given** a pack that registers no types
**When** the runner loads it beside the composition used by this story
**Then** `list node types` returns an empty list
**And** that pack has no domain behavior and is not a product pack (FR-12)
**And** `packages/core` registers no type whose behavior mentions lore, dialogue, letters, icons, portraits, emotions, or style exemplars (AD-1)

**Given** `list node types` returns a type
**When** the canvas reads the list
**Then** each entry has `typeId`, `targetMediaType`, `ports`, and `configSchema` (AD-16)
**And** `targetMediaType` is `text`, `image`, or null
**And** `configSchema` is a JSON Schema draft 2020-12 document
**And** a port is `{ id, direction, mediaType, required }`, with `direction` of `in` or `out` and `mediaType` of `text` or `image` (AD-4)
**And** the canvas offers only the returned type ids

**Given** the list is empty
**When** Tai tries to place `game.text` or any other type id
**Then** no node is added to the document
**And** the canvas says "That Node type is not registered." (FR-1, UX-DR6)
**And** the runner reports `error.code` `type-unregistered` and an `error.message`
**And** Save still writes the document only through save graph, with `nodes` unchanged (AD-2)

### Story 1.3: Author a lore, dialogue, or corporate-letter node

As an operator,
I want to place a text node and choose lore, dialogue, or a corporate letter,
So that one character's writing has a step on the graph before it runs.

**Acceptance Criteria:**

**Given** the runner loads `packages/pack-game`
**When** the pack registers
**Then** the only new type id is `game.text` (AD-1, AD-11, FR-4)
**And** `game.icon`, `game.portrait`, and `game.pixel` are not registered
**And** the pack does not import `packages/core`, and `packages/core` does not import the pack
**And** `apps/web` still does not import `packages/pack-game` (AD-16)
**And** an empty pack can still be loaded beside `packages/pack-game` and still adds no types (FR-12)
**And** this story adds no SQLite table and does not call a model

**Given** `list node types` includes `game.text`
**When** the canvas reads that entry
**Then** `targetMediaType` is null
**And** the ports are one optional input and one output
**And** the input is `{ id: "text", direction: "in", mediaType: "text", required: false }`
**And** the output is `{ id: "text", direction: "out", mediaType: "text", required: true }` (AD-4, AD-11)
**And** `configSchema` is JSON Schema draft 2020-12 with `kind` and `instruction`
**And** `kind` is one of `lore`, `dialogue`, or `corporate-letter`, and no other value is stored
**And** `instruction` is a string
**And** the schema has no checklist, no retry bound, no emotion list, and no tier route (AD-11, FR-1)

**Given** Tai places `game.text`
**When** the node is saved
**Then** the document node has a lowercase UUID `id`, `typeId` `game.text`, `position` with numeric `x` and `y`, and `config` (AD-3)
**And** `position` is layout only
**And** the canvas draws the node on surface-raised, with a 1px line, 12px padding, and 4px corners (UX-DR7)
**And** the status word is `idle`, in IBM Plex Sans 14px weight 600, colored ink on surface-raised (AD-9, UX-DR2, UX-DR7)
**And** the status is the word, not a dot or a pill
**And** the node does not offer a control that sends a corporate letter to a recipient (NFR-11)

**Given** the node is selected
**When** Tai opens the inspector
**Then** the canvas renders the fields from `configSchema` and does not ship a form written for `game.text` by name (AD-16)
**And** the resting inspector is 360px wide, surface-raised, 1px line, 16px padding, and 6px corners (UX-DR4, UX-DR8)
**And** field text is IBM Plex Sans 14px weight 400, and labels are IBM Plex Sans 12px weight 600, line-height 1.3, letter-spacing 0.04em (UX-DR3)
**And** Tai can set `kind` and `instruction` there (FR-1, FR-4)
**And** the inspector does not show a checklist or a retry bound on this node (UX-DR7)
**And** Enter on the focused node opens the inspector, Tab moves through the fields, and Esc returns focus to the node (UX-DR19)
**And** when the window cannot hold the canvas and a 360px inspector side by side, the inspector stacks under the canvas (UX-DR21)

**Given** Tai saves and later opens the graph
**When** the document is returned
**Then** `kind`, `instruction`, and `position` are the values Tai saved
**And** placing a type id other than `game.text` still adds no node and still says "That Node type is not registered." (FR-1)

### Story 1.4: Connect a legal edge and aim a critic

As an operator,
I want to connect a text output to a text input, and to point a critic at the node it checks,
So that the graph records the pipeline and the check without a loop I have to draw.

**Acceptance Criteria:**

**Given** the kernel registers its own types
**When** the runner starts
**Then** the registry includes `core.critic-text` and `core.critic-vision` (AD-4, AD-11)
**And** a pack still cannot register a type whose pack id is `core`
**And** neither critic declares ports
**And** `core.critic-text` has `targetMediaType` `text`, and `core.critic-vision` has `targetMediaType` `image`
**And** `game.text` still has `targetMediaType` null
**And** neither critic schema has a tier field, and the image tier is not a critic tier (AD-11)
**And** each critic `configSchema` is JSON Schema draft 2020-12 with `checklist`, `bound`, and `targetNodeId`
**And** `checklist` is an array of `{ itemId, text }`, `bound` is an integer greater than or equal to 0, and `targetNodeId` is a string
**And** a saved critic may omit `bound` or use an empty `checklist`, because start is not part of this story
**And** this story adds no SQLite table, mints no run, and calls no model

**Given** Tai focuses a `game.text` node
**When** Tai chooses another `game.text` node and confirms with Enter
**Then** the same connection can be made by clicks or by drag (UX-DR19)
**And** the stored edge is `{ id, source, sourcePort, target, targetPort }` with a unique `id`, `sourcePort` `text`, and `targetPort` `text` (AD-3, AD-4)
**And** that gesture does not set `targetNodeId` and does not draw the return loop

**Given** Tai saves a graph
**When** a data edge is checked
**Then** it is stored only when both ports exist, their `mediaType` values are equal, and the target port has no edge yet (AD-4, FR-1)
**And** a second edge into the same port is not stored
**And** a cycle in data edges is not stored
**And** an unconnected optional input does not make the document invalid
**And** a refused data edge is not drawn
**And** the canvas says "That output does not match the next input." (UX-DR6)
**And** the runner reports `error.code` `edge-refused` and an `error.message`
**And** two ports of different `mediaType` are refused by the same rule, without registering `game.icon` or `game.portrait`

**Given** Tai sets `targetNodeId` on a critic
**When** the target exists, is not a critic, and has an output whose `mediaType` equals that critic's `targetMediaType`
**Then** the canvas draws a 1px dashed stroke in `#767C88` from the critic to that node (UX-DR17)
**And** Tai does not draw that stroke, and it is not a stored data edge
**And** clearing `targetNodeId` removes the stroke
**When** the target is missing, is a critic, already has a critic, or has no matching output
**Then** `targetNodeId` is not stored
**And** the canvas says "That critic cannot target that node."
**And** a text node aimed at by `core.critic-text` can still keep its data edges, and those edges are not a cycle

**Given** a critic is on the canvas
**When** Tai opens its inspector
**Then** the fields come from that critic's `configSchema` (AD-16)
**And** Tai can edit the checklist, the bound, and `targetNodeId` there (FR-6)
**And** the node's status word is `idle`

### Story 1.5: Pin a World Bible and attach exemplars

As an operator,
I want to store more than one World Bible version and upload the letters and images I will use as style exemplars,
So that a later run can be held to the canon and the style I chose, without the product scanning the game folder.

**Acceptance Criteria:**

**Given** the runner's data directory
**When** Tai stores a World Bible or an exemplar
**Then** the runner writes the bytes under `blobs/`, one file per lowercase hex SHA-256, beside the SQLite file (AD-5, AD-18)
**And** the runner computes the hash from the bytes and does not trust a hash sent by the canvas
**And** the same bytes are stored once
**And** pack code does not write the blob store (AD-5)
**And** the graph document stays `schemaVersion`, `id`, `name`, `nodes`, and `edges`, with no bible version and no exemplar list (AD-3, AD-12)
**And** this story does not scan a directory, does not start a run, and does not call a model (FR-3)

**Given** Tai stores a World Bible
**When** the command is store bible version with UTF-8 text bytes and a non-empty label
**Then** the runner returns a new lowercase UUID version id (AD-2, AD-12)
**And** the stored ref uses `mediaType` `text/plain; charset=utf-8`
**And** storing the same text again under a new label returns a new version id and does not add a second blob file
**And** a non-text body or an empty label is refused, the blob directory is unchanged, and the error body is `error.code` plus `error.message`
**And** the new table is the bible-version table only: version id, label, and sha256

**Given** more than one version is stored
**When** the canvas shows the World Bible control
**Then** it is one control on the canvas, surface-raised, with a 1px line, 8px padding, and 4px corners (UX-DR16)
**And** the label uses IBM Plex Sans 12px weight 600, and the version name uses IBM Plex Sans 14px weight 400 in ink
**And** the control is the first stop in the canvas tab order (UX-DR19)
**And** while the list is still being read, the versions are not shown as absent (UX-DR6)
**And** Tai can choose one version or choose none
**And** that choice stays on the canvas until the next start and is not written into the saved graph (AD-7)

**Given** Tai uploads a file with store exemplar
**When** the bytes are UTF-8 text or a PNG
**Then** the runner returns an artifact ref `{ sha256, mediaType, byteLength }` (AD-2, AD-5)
**And** text uses `text/plain; charset=utf-8`, and a PNG uses `image/png`
**And** any other payload is refused and is not listed
**And** list exemplars returns each sha256 once, in the order first stored, and does not sort hashes
**And** the exemplar table stores sha256, media type, and byte length
**And** no other blob is marked as a bible version or an exemplar (AD-12)

**Given** Tai selects exemplars for the next run
**When** the `game.text` inspector is open
**Then** it shows the selected text exemplars and does not show the selected PNG exemplars (AD-12, UX-DR8)
**And** each selected exemplar's accessible name is "style exemplar" (UX-DR9)
**And** the selection is an ordered list of sha256 values held for the next start, not a field of the graph document
**And** a read whose bytes are missing or whose hash does not match says "Checksum did not match." and is not presented as the stored file (NFR-1, UX-DR18)

### Story 1.6: Route each tier outside the graph

As an operator,
I want to point text, image, and vision at a local endpoint or at OpenRouter, and to clear the OpenRouter credential,
So that a move to the Ubuntu VPS keeps the graph as it is and does not send a hosted call without a key.

**Acceptance Criteria:**

**Given** the runner database
**When** Tai sets a tier route
**Then** the only tier names are `text`, `image`, and `vision` (AD-13, FR-10)
**And** a fourth name is refused
**And** the command is `set tier route` with `{ tier, mode, target, concurrency }`
**And** `mode` is `local` or `openrouter`, never both, and never another hosted provider
**And** `target` is an absolute `http` or `https` base URL for `local`, and an opaque model id for `openrouter`
**And** a `local` route stores an integer concurrency limit, and an omitted limit is stored as 1 (AD-15)
**And** an `openrouter` route does not store a local permit
**And** setting a tier replaces that tier's previous route
**And** the new tables are the tier-route table and one credential row
**And** no route is seeded: text is not preset to OpenRouter, and image is not preset to local (AD-13)

**Given** Tai sets or clears the credential
**When** the command is `set the OpenRouter credential` or `clear the OpenRouter credential`
**Then** the secret is written or removed only in the runner database (AD-2, AD-18)
**And** it is not a field of the graph document, not a committed file, and not returned to the canvas
**And** a route read does not include the secret
**And** a log line from this story does not include the credential

**Given** Tai opens Tier routes from the canvas
**When** the panel is shown
**Then** it is a panel on the canvas, not a separate settings app (UX-DR11)
**And** the sheet is surface-raised, with a 1px line, 16px padding, and 4px corners
**And** the body is IBM Plex Sans 14px weight 400, and the tier names are IBM Plex Sans 12px weight 600
**And** the three tiers are always listed, including when the credential is missing
**And** the route word `local` uses `#1E4D78`, and the route word `OpenRouter` uses `#5C3D7A`
**And** those two colors are not used on a node, an artifact, or a gate action (UX-DR2)
**And** a tier Tai has not set is shown as unset
**And** the panel has no budget control and does not block a later run (NFR-5, UX-DR11)
**And** focus moves to the first control inside the panel
**And** Tab reaches text, image, vision, and clear credential
**And** Enter on a focused tier sets that tier, and Enter on clear credential clears it (UX-DR19)
**And** Esc closes the panel and returns focus to the control that opened it

**Given** the credential is absent
**When** the panel is open
**Then** it says "OpenRouter credential is missing. Local Tiers are still running." (UX-DR11, UX-DR18)
**And** the stored local routes remain
**When** the credential is present
**Then** that sentence is not shown

**Given** Tai saves the graph after setting routes
**When** the document is read
**Then** it still has no endpoint, no model id, no credential, and no tier assignment (AD-3, FR-11)
**And** the routes remain in the SQLite file, so they move with the data directory
**And** this story does not open a socket to OpenRouter or to a local endpoint

### Story 1.7: Run a text node and read its artifact

As an operator,
I want to start a run and read the lore, dialogue, or corporate letter it produces,
So that I can judge the words before I accept them.

**Acceptance Criteria:**

**Given** a saved graph of `game.text` nodes
**When** Tai starts a run with `{ graphId, bibleVersionId or null, exemplarSha256s }`
**Then** Start is the accent fill, at least 24 by 24 CSS pixels, and Enter on Start sends that command (UX-DR2, UX-DR19)
**And** the runner mints a lowercase UUID run id and one lowercase UUID execution id per graph node (AD-2)
**And** the snapshot copies the graph document, the bible version id or none, the exemplar sha256s in the given order, the tier-route snapshot including each local concurrency limit, and each critic bound (AD-7)
**And** a later save graph does not change that snapshot
**And** hashes are not sorted
**And** an unknown bible version id or an unknown exemplar sha256 is refused, and no run id is minted
**And** if any critic has an empty checklist or no bound, start is refused with `checklist-missing` or `bound-missing`, no run id is minted, and the canvas says "Checklist needs an item." or "Retry bound is missing." on that field (AD-11, UX-DR8)
**And** a graph with no critic still starts
**And** this story does not implement cache lookup, retry node, critic judgment, split, or export

**Given** a run has started
**When** the scheduler places work
**Then** an execution starts once every required input has a ref, and an unconnected optional input does not block (AD-4)
**And** a connected input waits for that upstream ref
**And** a local text call does not start above the snapshotted text limit, and it does not wait on the image or vision limit (AD-15)
**And** an OpenRouter call does not take a local permit
**And** the canvas shows only the status words the runner sends (AD-2, AD-9)
**And** those words are `queued`, then `running`, then `completed` or `failed`
**And** `running`, and no other word in this story, is accent text on surface-raised with no accent fill behind it
**And** `queued` is ink-muted, `completed` is ink, and `failed` is `#8E2A2A` text (UX-DR7)
**And** the status type also contains `idle`, `validating`, `retrying`, `cached`, `waiting for approval`, and `needs decision`, and this story does not emit them
**And** the canvas does not say "Queued. The GPU is on another image."

**Given** `game.text` runs
**When** the pack handles the execution context
**Then** the context is `config`, `inputs`, `bible`, `exemplars`, `misses`, `readBlob(sha256)`, and `callGateway(request)` (AD-13)
**And** `inputs` is the artifact refs in port order, with an absent optional input omitted
**And** `exemplars` are the pinned exemplars whose MIME is `text/plain; charset=utf-8`, in start order
**And** `misses` is empty
**And** the pack calls `callGateway` with `tier` `text`, `bibleSha256` or null, those exemplar sha256s, and `parts`
**And** one part is `{ text: instruction }`, the pinned bible is a `{ sha256 }` part when present, and each text exemplar is a `{ sha256 }` part
**And** a part does not contain both `text` and `sha256`
**And** the pack does not parse the bible and does not import `packages/core` (AD-12)
**And** the gateway rejects the call before building a provider payload when `bibleSha256` or `exemplarSha256s` differ from the context (AD-13)
**And** the gateway is the only component that opens a provider socket or sees a provider payload
**And** the local wire format stays inside the gateway and is not a graph field, a tier name, or a pack branch (AD-13)
**And** the pack returns `meta.kind` as `lore`, `dialogue`, or `corporate-letter`, and the runner writes that string onto the output ref
**And** the runner sets `meta.canonChecked` to `no` when the pin is null and `yes` otherwise (AD-12)
**And** the output is one ref, `{ sha256, mediaType, byteLength, meta }`, with `mediaType` `text/plain; charset=utf-8` (AD-5)
**And** any other model result fails the execution and publishes no output ref

**Given** the text route is `local`
**When** the call is made
**Then** the socket goes to that base URL, OpenRouter is not contacted, and the model-call amount is `0` with a null currency (FR-10, NFR-9)
**Given** the text route is `openrouter` and the credential is missing
**When** the call would be made
**Then** the gateway returns `credential-missing` before any socket, and the prompt, bible, and exemplars stay on the machine (AD-13, NFR-10)
**Given** the text route is `openrouter` and the credential is present
**When** the provider responds
**Then** the model-call stores the tier `text`, `openrouter`, the hosted-cost amount as a decimal string, the currency string or null, and token counts as integers or null (AD-8)
**Given** the text route is unset
**When** the node runs
**Then** it becomes `failed`, and no socket opens to a guessed host

**Given** the run is in progress
**When** the runner emits events
**Then** each event is a server-sent event named `status` with `runId`, `executionId`, `graphNodeId`, `status`, `delta`, `artifacts`, `tokenIn`, and `tokenOut` (AD-9)
**And** `delta` is null in this story
**And** `artifacts` is empty until the output ref exists, and then holds that ref only
**And** token fields are null when the provider sends none
**And** the node shows token progress in IBM Plex Mono 13px, ink-muted, and an artifact link in the same face (UX-DR6)
**And** a polite live region announces the status and the token progress without moving focus (UX-DR20)
**And** a log line does not include the prompt, the bible text, the exemplar bytes, or the credential (AD-8, AD-18)

**Given** the first record entries are written
**When** Tai reads them
**Then** they are ordered by a per-run integer and are not updated in place (AD-8, FR-9)
**And** the first entry stores the bible version id or null and the exemplar sha256s in snapshot order
**And** later entries are `node-started`, `node-finished`, and `model-call`
**And** each stores the UTC ISO-8601 time, the execution id, and the artifact sha256s it concerns
**And** the record does not store the prompt, the bible text, or exemplar bytes, and it does not store a computed total
**And** the new tables are the run, the execution, and the record entry

**Given** an output ref exists
**When** Tai opens the artifact link
**Then** the inspector shows the text before any human gate (FR-4)
**And** a corporate letter is shown beside its text exemplars, each named "style exemplar" (FR-4, UX-DR9)
**And** a dialogue artifact is shown as the text, with no tone or era parsed out of the bible (AD-12)
**And** `meta.canonChecked` `no` is shown as "Not canon-checked."
**And** a read whose bytes are missing or whose hash does not match says "Checksum did not match." and is not presented as the stored text (NFR-1)
**And** nothing offers to send the corporate letter to a recipient (NFR-11)

**Given** one node fails on a model or network error and no critic is counting a bound
**When** the run continues
**Then** that execution is `failed`, an assertive live region announces it without moving focus, and every execution that already completed stays `completed` (FR-2, NFR-2)
**And** a downstream node waiting on the failed output stays `queued` and is not run
**And** this story does not start the failed node again

### Story 1.8: Expand a split into child executions

As an operator,
I want a node that declares several results to run as one execution per result,
So that a later portrait step can produce one image per emotion without a change to the scheduler.

**Acceptance Criteria:**

**Given** a registered type supplies `split(config)`
**When** a run starts
**Then** `split` returns a list of `{ config, meta }`, every `meta` value is a string, and every returned config validates against that type's published schema (AD-11)
**And** an empty list or a config that does not validate refuses start, and no run id is minted
**And** the saved graph is not modified and gains no child nodes
**And** the snapshot holds one child execution per list entry
**And** a child id is the parent id, a dot, and a zero-based index, and it is not a UUID
**And** `game.text` does not supply `split` and still has one execution
**And** `game.icon`, `game.portrait`, and `game.pixel` are not registered
**And** the kernel has no Character, World, or Emotion entity and does not read `meta` keys
**And** there is no folder batch and no output port of type `ArtifactRef[]` (AD-4, AD-11)

**Given** a test type returns two entries and is not part of the product registry
**When** the snapshot is built
**Then** the child ids are `{parentId}.0` and `{parentId}.1`
**And** a data edge into the parent is copied onto every child
**And** a data edge out of the parent schedules the downstream node once per child
**And** the downstream execution id is the downstream graph-node id, a dot, and the same index
**And** that execution receives that child's one output ref and no other child's ref
**And** the kernel copies the child's `meta` strings onto its output ref unchanged
**And** a critic whose `targetNodeId` is the parent is cloned once per child with the same checklist and bound
**And** the clone id is the critic's canvas-node id, a dot, and the child index
**And** the clone is recorded as `idle` and this story does not call a model for it

**Given** several child executions exist for one canvas node
**When** the canvas draws that node
**Then** it draws the parent once, not one node per child (AD-11)
**And** the parent's status word is the first match among its children in this order: `failed`, `needs decision`, `waiting for approval`, `retrying`, `validating`, `running`, `queued`, `cached`, `completed`, `idle` (AD-9)
**And** the inspector shows each child execution's own status word
**And** a status event uses the parent id as `graphNodeId` and the child id as `executionId`
**And** `open run` returns a status for the graph node and a status for each execution (AD-2)

### Story 1.9: Retry one failed node

As an operator,
I want to run a failed node again without discarding the graph,
So that a model or network failure does not throw away the nodes that already completed.

**Acceptance Criteria:**

**Given** an execution is `failed`
**When** Tai opens its inspector
**Then** the inspector shows `failed` and "Run this Node again" (UX-DR8)
**And** the control is ink on surface-raised with a 1px line, at least 24 by 24 CSS pixels, and it is not an accent fill (UX-DR2)
**And** Tab reaches it and Enter activates it (UX-DR19)
**And** the control is absent for every status other than `failed`

**Given** Tai activates "Run this Node again"
**When** the runner handles `retry node` with `{ executionId }`
**Then** the command continues the same run and does not mint a run id (AD-7, FR-2)
**And** only that execution is started again
**And** every other execution stays as it is, including one that is `completed` (NFR-2)
**And** a critic attached to that node keeps its current status (AD-9)
**And** the saved graph is unchanged
**And** past record entries are not rewritten
**And** the new attempt appends its own `node-started`, `node-finished`, and `model-call` entries (AD-8)
**And** the path does not consult a cache (AD-6)
**And** a `retry node` for any status other than `failed` is refused, and the error body is `error.code` plus `error.message`

**Given** the retried execution is one child of a split
**When** it runs again
**Then** only that child id is started
**And** the other child ids stay as they are
**And** the parent node's status word follows the same aggregation order as Story 1.8 (AD-9)

**Given** the retried execution reaches `completed` and publishes an output ref
**When** a downstream execution is `queued` on that ref
**Then** the scheduler starts that downstream execution
**And** a downstream execution that was already `completed` is not run again
**And** a local retry still obeys the snapshotted concurrency limit for its own tier (AD-15)
**And** the canvas shows the status words the runner sends, and a completed sibling keeps the word `completed`

### Story 1.10: Judge with a checklist until the bound

As an operator,
I want the critic to mark every checklist item and retry only up to the bound I set,
So that a weak result is tried again a limited number of times and then stops for me.

**Acceptance Criteria:**

**Given** a run whose critics each have a checklist and a bound
**When** a target execution first publishes an output ref
**Then** the runner starts that target's critic (AD-11, FR-6)
**And** the bound is the integer from the run snapshot, greater than or equal to 0, and it counts re-executions after the first attempt
**And** a checklist miss and a model or network failure share that counter (AD-9)
**And** `core.critic-text` calls tier `text` with the target text refs and the run's text exemplar refs
**And** `core.critic-vision` calls tier `vision` with the target image refs and the run's PNG exemplar refs
**And** neither critic calls tier `image`
**And** a vision target is a test image ref, and `game.icon` is not registered
**And** the kernel parses the judgment, and pack code does not (AD-11)
**And** this story does not write a cache entry, does not accept or reject, and does not implement edit-and-rerun or raise-the-bound

**Given** the critic calls its tier
**When** the model call is in flight
**Then** that critic execution is `validating` (AD-9)
**And** the gateway returns one text ref, and the kernel reads it as a JSON array of `{ itemId, result, reason }`
**And** `result` is `met` or `missed`
**And** text the kernel cannot parse is a model failure, not a checklist row
**And** an item id absent from the snapshot checklist is ignored
**And** a snapshot item the judgment omits, or a `missed` item with no reason, is stored as `missed` with reason `no judgment recorded`
**And** the kernel appends one `checklist-result` with one row per snapshot item: `itemId`, `result`, and `reason` (AD-8)
**And** `reason` is null when `result` is `met`, and a non-empty string when `result` is `missed`
**And** the entry is not rewritten later

**Given** every item is `met`
**When** the result is stored
**Then** the critic execution becomes `waiting for approval`
**And** the target execution stays `completed`
**And** model calls for that pair stop
**And** the status event's `delta` is null (AD-9)
**And** the canvas does not put "checklist passed" in `delta`

**Given** one or more items are `missed` and a re-execution remains
**When** the result is stored
**Then** the status event's `delta` is the first missed item's reason and no other text
**And** the target execution becomes `retrying`, then `running` for its model call
**And** the context `misses` sent to the pack is `{ itemId, reason }` for missed items only (AD-11)
**And** the pack adds one text part per miss, containing that item id and reason, and adds none when the list is empty
**And** the re-execution does not consult a cache
**And** the critic then validates the new output

**Given** a model or network failure happens on the target or the critic while a re-execution remains
**When** the runner counts it
**Then** it uses the same counter, the next attempt receives an empty miss list, and no checklist row is invented for the failure
**Given** the counter is exhausted
**When** another miss or model failure occurs
**Then** the critic execution becomes `needs decision`, and model calls for that pair stop (AD-9, FR-6)
**And** the target stays `completed` when it has output refs
**And** the target becomes `failed` when it has none
**And** Accept is not offered
**And** Reject, Edit and rerun, and Raise the bound are not offered in this story

**Given** a critic clone was created for one split child
**When** that child has an output ref
**Then** the clone judges only that child's refs, and its counter is its own (AD-11)
**And** a sibling clone is not advanced by that result

**Given** the canvas shows the critic's node
**When** the status is `validating` or `retrying`
**Then** the word is accent text on surface-raised, with no accent fill behind it (UX-DR7)
**When** the status is `waiting for approval` or `needs decision`
**Then** the word is `#8A4B08` text on surface-raised, the inspector width becomes 50%, and the inspector lists every item row (UX-DR4, UX-DR8)
**And** a polite live region announces the critic note without moving focus (UX-DR20)
**And** a model-call for the critic records the tier, `local` or `openrouter`, and the hosted cost, and it does not store the prompt (AD-8)

### Story 1.11: Leave needs decision

As an operator,
I want to reject a result that exhausted its bound, change the instruction or the checklist and run it again, or raise the bound,
So that I can decide what happens next without accepting a failed check.

**Acceptance Criteria:**

**Given** a critic execution is `needs decision`
**When** Tai opens the inspector
**Then** it offers Reject, Edit and rerun, and Raise the bound (FR-6, UX-DR10)
**And** Accept is absent
**And** each control is ink on surface-raised with a 1px line, at least 24 by 24 CSS pixels, and it uses neither an accent fill nor an attention fill
**And** the cluster has a 1px `#8A4B08` border
**And** Tab reaches the three controls and Enter activates the focused one (UX-DR19)
**And** there is no second role and no timer that accepts or rejects (AD-10, NFR-7)

**Given** Tai chooses Reject
**When** the runner handles `decide` with `{ executionId, sha256, action: "reject" }`
**Then** `executionId` is the target execution that published `sha256`, and its critic is `needs decision` (AD-2, AD-10)
**And** the runner appends a `gate-decision` with `reject`, the UTC time, the run id, and the checksum (AD-8)
**And** that checksum is ineligible for export in this run
**And** the blob stays stored
**And** that target execution and its critic execution become `idle`
**And** the canvas says "Returned to idle." (UX-DR18)
**And** the inspector returns to 360px
**And** past record entries are not rewritten
**And** `action: "accept"` is refused, appends nothing, and leaves the status unchanged
**And** a `decide` whose sha256 is not that execution's output is refused
**And** a sibling child and its critic clone stay as they are

**Given** Tai edits the instruction, the checklist, or both, and chooses Edit and rerun
**When** the runner handles `edit and rerun`
**Then** the body is `{ executionId, config, checklist? }` and the command name is `edit and rerun` (AD-2, FR-6)
**And** `executionId` is the generative target execution, and a critic id is refused
**And** `config` is a complete instance of that target's published schema, and it replaces that execution's config on the snapshot only (AD-7)
**And** when `checklist` is present, it is the full array of `{ itemId, text }`, and the runner atomically updates that checklist on the linked critic's snapshot before the target restarts
**And** when `checklist` is absent, the critic snapshot's checklist stays as it was
**And** the saved graph is unchanged
**And** cache lookup is skipped
**And** the target runs, and when it publishes a new output ref the runner starts that critic with cache lookup skipped (AD-9)
**And** the spent re-execution count is not reset

**Given** Tai chooses Raise the bound
**When** the runner handles `raise the bound` with `{ executionId, bound }`
**Then** `executionId` is the critic execution, and a target id is refused (AD-2, AD-9)
**And** `bound` is an integer greater than or equal to 0 and becomes the absolute number of re-executions allowed after the first attempt (AD-7)
**And** attempts already spent still count
**And** the saved graph is unchanged
**And** the runner re-executes the critic's target with cache lookup skipped
**And** when that target publishes a new output ref, the runner starts the critic with cache lookup skipped
**And** a later miss uses the new bound and the old spent count
**And** a non-integer or a negative bound is refused, and the snapshot is unchanged

### Story 1.12: Accept or reject a passed artifact

As an operator,
I want to accept or reject a text artifact only after its checklist has passed,
So that the export set contains the version I chose, and a failed check cannot sneak in.

**Acceptance Criteria:**

**Given** a critic execution is `waiting for approval`
**When** Tai opens the inspector
**Then** the human gate is that status and not a placeable node (AD-10, FR-7)
**And** `list node types` still has no gate type
**And** the inspector is 50% wide and shows the text beside its text exemplars when the artifact is a corporate letter (UX-DR9, UX-DR10)
**And** a dialogue artifact is the text, with no tone or era parsed from the bible
**And** the checklist rows from the passing `checklist-result` are visible
**And** the product stores no identity score and does not show "Same person is your call." for a text artifact (NFR-6)
**And** Accept and Reject are both offered
**And** Accept is `#0E6B56` fill with `#FFFFFF` text, IBM Plex Sans 14px weight 600, 8px padding, 4px corners, and at least 24 by 24 CSS pixels (UX-DR2, UX-DR10)
**And** the focus ring is drawn outside that fill
**And** Reject is beside Accept, ink on surface-raised with a 1px line, and at least 24 by 24 CSS pixels
**And** the cluster has a 1px `#8A4B08` border
**And** Enter activates the focused control (UX-DR19)
**And** there is no second role and no timer that accepts (AD-10)

**Given** Tai chooses Accept
**When** the runner handles `decide` with `{ executionId, sha256, action: "accept" }`
**Then** `executionId` is the target execution that published `sha256`, its critic is `waiting for approval`, and this run has a `checklist-result` for that checksum in which every item is `met` (AD-10, FR-7)
**And** the runner appends one `gate-decision` with `accept`, the UTC time, the run id, and the checksum (AD-8)
**And** a second accept for the same run id and checksum appends nothing
**And** the target stays `completed` and the critic stays `waiting for approval`, because no status word means accepted
**And** the blob stays stored
**And** the saved graph is unchanged
**And** accept is refused, and appends nothing, when the critic is `needs decision` or `idle`, when this run has no pass for that checksum, or when the latest `gate-decision` for that run id and checksum is `reject`
**And** this story does not copy files

**Given** Tai chooses Reject while the critic is `waiting for approval`
**When** the runner handles `decide` with `action: "reject"`
**Then** it appends a `gate-decision` with `reject`, the UTC time, the run id, and the checksum
**And** that checksum is ineligible for export in this run, including when an earlier decision was `accept` (AD-17)
**And** the blob stays stored
**And** that target execution and its critic execution become `idle`
**And** Accept is removed, the canvas says "Returned to idle.", and the inspector returns to 360px (UX-DR10, UX-DR18)
**And** a sibling child is not decided

**Given** the target is `idle` because this run rejected its checksum
**When** Tai changes the instruction and chooses Edit and rerun
**Then** the runner handles `edit and rerun` for that generative target execution, with the body `{ executionId, config, checklist? }` as in Story 1.11, and a critic id is refused (AD-2, FR-7, AD-7)
**And** the rejected checksum stays ineligible
**And** a new output ref is not accepted until its own critic records a pass in this run
**And** a polite live region announces the move to `idle` without moving focus (UX-DR20)

### Story 1.13: Rerun finished work from cache

As an operator,
I want a later run with the same inputs to reuse finished text instead of calling the model again,
So that a second pass costs nothing and does not discard a result I have not asked to resample.

**Acceptance Criteria:**

**Given** an execution finishes
**When** the runner writes the cache
**Then** the only new table is the cache table (AD-6, FR-2)
**And** the key material, in this order, is the node type id, `config`, the input sha256 list, the bible version id or an empty string, the sha256 list of exemplars that node receives, and the gateway binding or an empty string
**And** input hashes follow the node type's port order, and an absent optional port is omitted
**And** exemplar hashes follow the start-run order, are limited to the MIME that node receives, and are not sorted
**And** the binding is the snapshotted tier, `local` or `openrouter`, and the target, which is the local base URL or the OpenRouter model id
**And** position, attempt, critic notes, the miss list, the concurrency limit, and the run id are not material
**And** canonical JSON is UTF-8, object keys are sorted lexicographically at every level, arrays keep the order above, there is no insignificant whitespace, and an integer has no fraction
**And** a config value is a string, boolean, integer, array, or object
**And** the key is the lowercase hex SHA-256 of those bytes

**Given** a non-critic execution reaches `completed`
**When** the runner stores it
**Then** the stored value is that execution's output refs
**Given** a critic's checklist passes
**When** the runner stores it, before the human gate
**Then** the stored value is the judgment, one AD-8 row per item
**And** `needs decision`, `failed`, and a reject write nothing for the critic
**Given** a lookup was skipped
**When** that execution succeeds
**Then** the runner still writes the cache

**Given** Tai starts a new run and a generator key hits
**When** the scheduler reaches that node
**Then** it copies the stored refs, appends a `cache-hit`, records hosted cost `0` with a null currency, sets `cached`, and does not call the implementation or open a socket (FR-2, NFR-5)
**And** it does not append a `model-call`
**And** the canvas shows `cached` in ink, "Cached. No model call.", and "Hosted cost 0." in IBM Plex Mono 13px (UX-DR7, UX-DR18)
**And** a generator is replayed even when its critic has not passed
**Given** a critic key hits
**When** the scheduler reaches that critic
**Then** it first appends a `checklist-result` of the copied judgment in this run, then a `cache-hit`, records hosted cost `0` with a null currency, and does not call the model (AD-6, AD-10)
**And** the critic execution becomes `waiting for approval` and does not become `cached`
**And** that `checklist-result` is the pass this run needs for Accept
**And** export still needs a `gate-decision` in this run

**Given** Tai uses `retry node`, `edit and rerun`, `raise the bound`, or a critic's in-bound retry
**When** that execution starts
**Then** lookup is skipped for that execution only, and siblings may still hit (AD-6, AD-7)
**And** a new sample comes only from one of those commands
**And** a new Start with the same material hits again, including after a reject, because a reject does not delete the entry written at the pass

### Story 1.14: Export accepted artifacts

As an operator,
I want to copy the accepted artifacts into a folder I name,
So that the game can take those files without a layout this product does not know yet.

**Acceptance Criteria:**

**Given** the open run has at least one checksum whose latest `gate-decision` is `accept`
**When** Tai opens Export from the canvas
**Then** the dialog opens and focus moves to its first control (UX-DR15, UX-DR19)
**And** the sheet is surface-raised, with a 1px line, 24px padding, 6px corners, and no drop shadow
**And** the confirm control is ink on surface-raised with a 1px line, and it is not an accent fill (UX-DR2)
**And** the canvas control that opens the dialog is also not an accent fill
**And** Tab and Enter choose the directory and activate confirm
**And** Esc closes the dialog and returns focus to that canvas control
**Given** the open run has no such checksum
**When** Tai uses Export
**Then** the dialog does not open and nothing is copied

**Given** Tai confirms a directory
**When** the runner handles `export` with `{ runId, directory }`
**Then** the runner writes only that directory (AD-17, FR-8)
**And** it copies a blob only when the latest `gate-decision` for that same run id and sha256 is `accept`
**And** a rejected checksum, a checksum in `needs decision`, and a checksum with no decision are omitted
**And** the file name is the sha256 plus `.txt` for `text/plain; charset=utf-8` and `.png` for `image/png`
**And** one sha256 is one file, even if two accepted refs share it
**And** `manifest.json` has one object per accepted ref, in decision order, and it does not sort by hash
**And** each object lists sha256, media type, node type, and meta, including `meta.kind` and `meta.canonChecked`
**And** that manifest is the whole layout: there are no lore, dialogue, or letter subfolders
**And** the stored blobs remain in `blobs/`

**Given** the copy is in progress
**When** a file or `manifest.json` fails, including a checksum mismatch on read
**Then** the runner leaves the chosen directory unchanged, removes its temporary directory, and returns `export-failed` (AD-17, NFR-1)
**And** the dialog says "Nothing was copied." (UX-DR15)
**Given** every file and `manifest.json` have been written in a temporary directory beside the target
**When** the runner finishes
**Then** it moves that directory into the chosen path
**And** a path the runner cannot write follows the same failure path
**And** the browser does not write the folder itself

### Story 1.15: Open a prior run and delete a stored artifact

As an operator,
I want to open a past run and see what happened to each artifact, and to delete a blob I no longer want stored,
So that the history stays readable after the bytes are gone and an export I already made stays on disk.

**Acceptance Criteria:**

**Given** a saved graph has runs
**When** Tai opens Prior runs
**Then** the list is withheld until it has been read (UX-DR14)
**And** an empty result says "No prior Runs."
**And** a failed read says "Couldn't read the list." and does not look empty
**And** each run is one row, surface-raised, with a 1px line, 12px padding, and 2px corners
**And** the title is IBM Plex Sans 14px weight 400 in ink
**And** the routes and the hosted cost are IBM Plex Mono 13px in ink-muted
**And** the row's cost is a display sum of the stored decimal amounts, and the record table has no total column (AD-8)
**And** focus moves to the first row, Enter opens that run, and Esc closes the list and returns focus to the control that opened it (UX-DR19)

**Given** Tai opens a run
**When** the runner handles `open run`
**Then** it returns the snapshot, the latest status per graph node and per execution, and the record entries in their per-run order (AD-2, FR-9)
**And** the live status stream is not that history
**And** the sheet is surface-raised, with a 1px line, 16px padding, 2px corners, and IBM Plex Mono 13px in ink (UX-DR12)
**And** secondary lines use ink-muted
**And** each `model-call` shows its tier, `local` or `openrouter`, and its hosted cost
**And** a local call and a `cache-hit` show "Hosted cost 0."
**And** the pinned bible is named by its label and version id, and a run with a null version says "Not canon-checked."
**And** each pinned exemplar is named "style exemplar" and shows its sha256
**And** the sheet does not show the prompt, the bible text, or exemplar bytes
**And** entries are not editable and are not rewritten
**And** choosing an artifact shows the text in the inspector, keeps the first missed reason or null as the canvas delta, and a bad read says "Checksum did not match." and is not presented as the stored text (UX-DR12, NFR-1)

**Given** Tai deletes an artifact
**When** the runner handles `delete artifact` with that sha256
**Then** the blob file is removed (AD-5, NFR-12)
**And** every record entry, bible-version row, and exemplar row that mentions it stays
**And** every cache entry whose stored refs include that sha256 is dropped
**And** a file already written by export is not deleted
**And** there is no retention job and no automatic deletion
**And** a later read says "Checksum did not match." and is not presented as the stored original
**And** Delete sits on the stored artifact, is ink on surface-raised with a 1px line, and is at least 24 by 24 CSS pixels (UX-DR8)
**And** this story adds no SQLite table

### Story 1.16: Pass an empty geometry list through without the worker

As an operator,
I want geometry to run on my machine only when I set an operation,
So that an image with no crop, resize, or background removal keeps its original bytes and does not call a worker.

**Acceptance Criteria:**

**Given** the runner knows the geometry settings
**When** this story is implemented
**Then** `packages/contracts` holds one JSON Schema for those settings, and the runner is the only caller (AD-14)
**And** the worker base URL is runner configuration and is not a field of the graph document
**And** `game.pixel` is not registered, and `apps/worker` does not listen
**And** there is no `enabled` flag and no job queue (AD-14, AD-15)
**And** a geometry call does not take a local text, image, or vision permit
**And** this story adds no SQLite table

**Given** a config sets no operation
**When** the runner resolves the ops list
**Then** the list is empty
**And** the execution finishes with the input ref
**And** no new blob is stored
**And** no socket opens to the worker base URL
**And** `remove-background` is included only when its value is true

**Given** a config sets one or more operations
**When** the runner builds the list
**Then** the order is `remove-background`, `crop`, `center`, `resize`, `palette`, `pixel-grid`, `atlas`, and an unset op is omitted
**And** `crop` is `x`, `y`, `width`, and `height`
**And** `resize` and `center` are `width` and `height`
**And** `palette` is a list of colors, each `#` plus six lowercase hex digits
**And** `pixel-grid` is `cellSize`
**And** `atlas` is `columns`, `cellWidth`, and `cellHeight`
**And** those numbers are integers
**And** any other palette spelling, or a non-integer, fails the execution before a socket opens
**And** a non-empty list is `POST {baseUrl}/run` as `multipart/form-data`, with part `source` the raw input bytes and part `ops` the JSON array
**And** the response the runner accepts is raw `image/png` bytes
**And** the runner hashes those bytes, stores the blob, and that hash is the output ref
**And** a missing base URL, a non-PNG response, or a failed POST fails the execution and leaves the input blob in place
**And** a test stub may answer the POST
**And** the stub persists nothing, does not hash, and does not call the runner back

## Epic 2: Accept the character's icon and emotion portraits

Tai adds an icon step and a portrait step to the same graph, names the emotions, and gets one portrait artifact per emotion. Portraits of one character are judged together at the existing human gate. When he sets background removal, crop, resize, or centering, that work is deterministic on his machine. Pixel grid, palette, and atlas packing apply only when he sets them. Accepted images export through the same command as the text.

### Story 2.1: Produce one icon from an instruction

As an operator,
I want one icon artifact from an instruction, the pinned World Bible, and any image style exemplars,
So that the character has a single image I can judge before I accept it.

**Acceptance Criteria:**

**Given** the runner loads `packages/pack-game`
**When** the pack registers
**Then** the new type id is `game.icon` (AD-1, AD-11, FR-5)
**And** `game.text` stays registered
**And** `game.portrait` and `game.pixel` are not registered
**And** the pack does not import `packages/core`, and `packages/core` does not import the pack
**And** `apps/web` does not import `packages/pack-game` (AD-16)
**And** an empty pack loaded beside `packages/pack-game` still adds no types (FR-12)
**And** `apps/worker` does not listen and does not implement image ops
**And** this story adds no SQLite table and does not change the scheduler

**Given** `list node types` includes `game.icon`
**When** the canvas reads that entry
**Then** `targetMediaType` is null
**And** the type does not supply `split`
**And** the ports are one optional input and one output
**And** the input is `{ id: "image", direction: "in", mediaType: "image", required: false }`
**And** the output is `{ id: "image", direction: "out", mediaType: "image", required: true }` (AD-4)
**And** `configSchema` is JSON Schema draft 2020-12 with `instruction` as a string
**And** the schema has no checklist, no retry bound, no emotion list, no geometry settings, no draft or production quality, and no tier route (AD-11, FR-5)

**Given** Tai places `game.icon`
**When** the node is saved
**Then** the document node has a lowercase UUID `id`, `typeId` `game.icon`, `position` with numeric `x` and `y`, and `config` (AD-3)
**And** `position` is layout only
**And** the canvas draws the node on surface-raised, with a 1px line, 12px padding, and 4px corners (UX-DR7)
**And** the status word is `idle`
**And** the inspector renders `instruction` from `configSchema` (AD-16)
**And** the inspector shows the image exemplars selected for the next run, and each one is named "style exemplar" (AD-12, UX-DR8, UX-DR9)
**And** a text exemplar is not shown on this node
**And** Enter on the focused node opens the inspector, and Esc returns focus to the node (UX-DR19)

**Given** Tai saves and later opens the graph
**When** the document is returned
**Then** `instruction` and `position` are the values Tai saved
**And** an image edge into or out of `game.icon` is stored by the existing port rule
**And** a text edge is refused, the edge is not drawn, and the canvas says "That output does not match the next input." (AD-4, UX-DR6)
**And** `core.critic-vision` can target this node by the existing critic rule, and this story adds no critic type

**Given** a saved graph contains `game.icon` and Tai starts a run
**When** the pack handles the execution context
**Then** the context is the Epic 1 context, and `exemplars` are the pinned exemplars whose MIME is `image/png`, in start order (AD-12, AD-13)
**And** the pack calls `callGateway` with `tier` `image`, `bibleSha256` or null, those exemplar sha256s, and `parts`
**And** one part is `{ text: instruction }`, the pinned bible is a `{ sha256 }` part when present, each image exemplar is a `{ sha256 }` part, and a connected image input is a `{ sha256 }` part
**And** a part does not contain both `text` and `sha256`
**And** the pack does not parse the bible, does not write the blob store, and does not import `packages/core` (AD-5, AD-12)
**And** the execution publishes one ref, `{ sha256, mediaType, byteLength, meta }`, with `mediaType` `image/png` (AD-11)
**And** the runner sets `meta.canonChecked` to `no` when the pin is null and `yes` otherwise (AD-12)
**And** the pack sets no other meta key and stores no identity score (NFR-6)
**And** a gateway result with any count other than one fails the execution and publishes no output ref
**And** the icon execution does not report crop, resize, centering, palette, pixel-grid, atlas, or background removal (FR-5)

**Given** the snapshotted image route is `local`
**When** the call is made
**Then** the socket goes to that base URL, OpenRouter is not contacted, the model-call amount is `0` with a null currency, and the call counts only against the image concurrency limit (AD-13, AD-15, FR-10)
**Given** the image route is `openrouter` and the credential is missing
**When** the call would be made
**Then** the gateway returns `credential-missing` before any socket (AD-13)
**Given** the image route is `openrouter` and the credential is present
**When** the provider responds
**Then** the model-call stores the tier `image`, `openrouter`, the hosted-cost amount as a decimal string, the currency string or null, and token counts as integers or null (AD-8)
**Given** the image route is unset
**When** the node runs
**Then** it becomes `failed`, and no socket opens to a guessed host

**Given** the same `game.icon` execution is started again in a new run
**When** the type id, `config`, input sha256 list, bible version id or empty string, image exemplar sha256 list, and image-route binding match a completed entry
**Then** the Epic 1 cache key hits, the stored ref is copied, hosted cost is 0, the status is `cached`, and the pack is not called (AD-6, FR-2)

**Given** the output ref exists
**When** Tai opens the artifact link
**Then** the delta stays on the canvas, and the inspector shows that one PNG at native size and magnified, beside its image style exemplars (UX-DR6, UX-DR9, FR-7)
**And** the compare is the one image compare, keyed by media type `image` (AD-16)
**And** each exemplar is named "style exemplar"
**And** native size is IBM Plex Mono 13px weight 400 (UX-DR3)
**And** the compare is surface-raised, with a 1px line, 4px corners, and no drop shadow (UX-DR4, UX-DR9)
**And** a control on the native or magnified image is at least 24 by 24 CSS pixels
**And** magnifying follows the platform reduced-motion preference and adds no animation (UX-DR20)
**And** the sheet does not say "Same person is your call." and does not show an identity score (NFR-6)
**And** `meta.canonChecked` `no` is shown as "Not canon-checked."
**And** a read whose bytes are missing or whose hash does not match says "Checksum did not match." and is not presented as the stored image (NFR-1)
**And** the resting inspector stays 360px wide, because this story does not enter `waiting for approval`

### Story 2.2: Produce one portrait per named emotion

As an operator,
I want one portrait artifact for each emotion I name on one character,
So that every named emotion is its own image.

**Acceptance Criteria:**

**Given** the runner loads `packages/pack-game`
**When** the pack registers
**Then** the new type id is `game.portrait` (AD-1, AD-11, FR-5)
**And** `game.text` and `game.icon` stay registered, and `game.icon` still does not supply `split`
**And** `game.pixel` is not registered
**And** `game.portrait` is the only product type that supplies `split`
**And** the pack does not import `packages/core`, and `packages/core` does not import the pack
**And** `apps/web` does not import `packages/pack-game` (AD-16)
**And** an empty pack loaded beside `packages/pack-game` still adds no types (FR-12)
**And** `apps/worker` does not listen
**And** this story adds no SQLite table
**And** the scheduler, the child-id rule, the edge copy, and the critic clone from Story 1.8 stay as they are

**Given** `list node types` includes `game.portrait`
**When** the canvas reads that entry
**Then** `targetMediaType` is null
**And** the input is `{ id: "image", direction: "in", mediaType: "image", required: false }`
**And** the output is `{ id: "image", direction: "out", mediaType: "image", required: true }` (AD-4)
**And** `configSchema` is JSON Schema draft 2020-12 with `character` and `emotions` (AD-11)
**And** `character` is a string of at least one character
**And** `emotions` is an array of at least one string, and each string has at least one character
**And** array order is the authored order
**And** the schema has no instruction, no checklist, no retry bound, no geometry settings, no draft or production quality, and no tier route
**And** a config that fails that schema is not stored

**Given** Tai places `game.portrait` and sets a character and an emotion list
**When** the node is saved
**Then** the document keeps that one parent node, with the full `emotions` array, and gains no child nodes (AD-11)
**And** the canvas draws the parent once and shows the emotion list on the node (UX-DR7)
**And** each emotion name is IBM Plex Sans 12px weight 600, line-height 1.3, letter-spacing 0.04em (UX-DR3)
**And** the inspector renders `character` and `emotions` from `configSchema` (AD-16)
**And** the inspector shows the selected image exemplars, each named "style exemplar" (UX-DR9)
**And** the node does not show a checklist or a retry bound (UX-DR7)
**And** reopening the graph returns the same character and the same emotions, in the same order

**Given** a run starts with emotions `["calm", "angry"]`
**When** `game.portrait` runs `split`
**Then** it returns two entries, in that order, and does not sort or drop a repeated emotion (AD-11)
**And** entry 0 config is `{ character, emotions: ["calm"] }` and meta is `{ character, emotion: "calm" }`
**And** entry 1 config is `{ character, emotions: ["angry"] }` and meta is `{ character, emotion: "angry" }`
**And** every meta value is a string
**And** each returned config validates against the published schema
**And** the saved graph still has `emotions` `["calm", "angry"]`
**And** the kernel copies `meta.character` and `meta.emotion` onto that child's output ref and does not read the keys (AD-11)
**And** the pack does not write the blob store
**And** a `core.critic-vision` aimed at the parent is cloned by Story 1.8, and this story adds no critic code

**Given** the same character is saved with emotions `["angry", "angry"]`
**When** `split` runs
**Then** the list has two entries, and both metas have `emotion` `angry`

**Given** a child execution runs
**When** the pack handles its context
**Then** `config.emotions` is the one-item array from `split`, and that string is the emotion the call names (AD-13)
**And** `exemplars` are the pinned exemplars whose MIME is `image/png`, in start order (AD-12)
**And** the pack calls `callGateway` with `tier` `image`, `bibleSha256` or null, those exemplar sha256s, and `parts`
**And** one part is `{ text: character }`, one part is `{ text: emotion }`, the pinned bible is a `{ sha256 }` part when present, each image exemplar is a `{ sha256 }` part, and a connected image input is a `{ sha256 }` part
**And** a part does not contain both `text` and `sha256`
**And** the connected image input is the same ref on every child
**And** a local image call counts only against the image concurrency limit (AD-15)
**And** the execution publishes one ref with `mediaType` `image/png`
**And** a gateway result with any count other than one fails that child and publishes no output ref for it
**And** a sibling child stays as it is (NFR-2)
**And** the runner sets `meta.canonChecked` to `no` when the pin is null and `yes` otherwise, beside `meta.character` and `meta.emotion` (AD-12)
**And** the ref stores no identity score (NFR-6)
**And** the child does not report crop, resize, centering, palette, pixel-grid, atlas, or background removal (FR-5)

**Given** two children have different emotions
**When** a later run repeats one child's config, input sha256, bible pin, image exemplar list, and image-route binding
**Then** that child is a cache hit under the Epic 1 key, hosted cost is 0, and the pack is not called for it (AD-6)
**And** the other child still runs when its own key misses

**Given** a child output ref exists
**When** Tai opens that child's artifact link
**Then** the Story 2.1 image compare shows that one PNG
**And** the inspector does not put the sibling portraits on the same sheet
**And** the sheet does not say "Same person is your call."

### Story 2.3: Judge one character's portraits together

As an operator,
I want the portraits of one character on one gate sheet,
So that I can judge the same person across the emotions I named.

**Acceptance Criteria:**

**Given** one `game.portrait` parent has a child in `waiting for approval` or `needs decision`
**When** Tai opens that parent's inspector, or an artifact link of one of its children
**Then** the inspector shows every child of that parent, in child-index order, on one sheet (AD-10, FR-5, UX-DR9)
**And** a child of any other parent is not on that sheet
**And** an icon stays on the Story 2.1 compare
**And** the delta stays on the canvas (UX-DR6)
**And** the sheet is 50% of the screen, including when the inspector stacks under the canvas and the stack has room (UX-DR4, UX-DR8, UX-DR21)
**And** this story adds no command, no SQLite table, no pack code, and no scheduler change

**Given** those children have output refs
**When** the sheet is drawn
**Then** each PNG is shown at native size and magnified, using the Story 2.1 image compare (FR-7, UX-DR9)
**And** the accessible name is the `meta.emotion` string, a space, and "artifact"
**And** a child whose emotion is `calm` is named "calm artifact"
**And** the image style exemplars are on the sheet once, in start order, and each is named "style exemplar"
**And** those names contain no identity judgment
**And** the sheet says "Same person is your call." (UX-DR18)
**And** the product stores no identity score and shows none (AD-10, NFR-6)
**And** native size is IBM Plex Mono 13px weight 400 (UX-DR3)
**And** the chrome around the pixels is surface-raised and ink, with a 1px line, 4px corners, and no drop shadow (UX-DR4, UX-DR9)
**And** a control on a native or magnified image is at least 24 by 24 CSS pixels
**And** magnifying follows the reduced-motion preference and adds no animation (UX-DR20)
**And** a child with no output ref yet shows that child's own status word and no image (AD-9)
**And** a read whose bytes are missing or whose hash does not match says "Checksum did not match." for that child and is not presented as the stored image (NFR-1)
**And** `meta.canonChecked` `no` is shown as "Not canon-checked."

**Given** a child is `waiting for approval` and this run has a passing `checklist-result` for its checksum
**When** Tai looks at that child
**Then** its checklist rows are on the sheet
**And** Accept and Reject are offered for that checksum, using the Story 1.12 controls (AD-10, FR-7, UX-DR10)
**And** there is no action that accepts the parent or every sibling at once
**And** accepting one checksum appends one `gate-decision` for that checksum and leaves each sibling without a new decision
**And** Tab reaches that child's Accept and Reject, and Enter activates the focused control (UX-DR19)

**Given** a child is `needs decision`
**When** Tai looks at that child
**Then** its checklist rows are on the sheet, and a missed item shows its reason
**And** the cluster offers Reject, Edit and rerun, and Raise the bound for that child
**And** Accept is absent
**And** Edit and rerun submits that child's generative execution id in the body `{ executionId, config, checklist? }`, a critic id is refused, and Raise the bound submits that child's critic clone (AD-2, AD-7, AD-9)
**And** the sibling's own cluster stays as it is

**Given** no child of the parent is `waiting for approval` or `needs decision`
**When** Tai opens one child's artifact link
**Then** the Story 2.2 single-image compare remains
**And** the sheet does not say "Same person is your call."

### Story 2.4: Apply geometry on this machine

As an operator,
I want crop, resize, centering, and the other geometry I set to run on my machine,
So that the same source and the same settings give the same image, and the model does not claim that work.

**Acceptance Criteria:**

**Given** the runner loads `packages/pack-game`
**When** the pack registers
**Then** the new type id is `game.pixel` (AD-1, AD-14, FR-5)
**And** `game.text`, `game.icon`, and `game.portrait` stay registered
**And** `game.pixel` supplies no `split` and no gateway call
**And** the pack does not execute the ops and does not import `apps/worker`, `packages/core`, or the worker's libraries
**And** `packages/core` does not import the pack
**And** `apps/web` does not import `packages/pack-game` (AD-16)
**And** an empty pack loaded beside `packages/pack-game` still adds no types (FR-12)
**And** this story adds no SQLite table and does not change the scheduler

**Given** `list node types` includes `game.pixel`
**When** the canvas reads that entry
**Then** `targetMediaType` is null
**And** the input is `{ id: "image", direction: "in", mediaType: "image", required: true }`
**And** the output is `{ id: "image", direction: "out", mediaType: "image", required: true }` (AD-4)
**And** `configSchema` is the one geometry schema Story 1.16 put in `packages/contracts` (AD-14)
**And** the worker validates `ops` with a copy of that same schema
**And** the schema has no instruction, no checklist, no retry bound, no emotion list, no draft or production quality, and no tier route
**And** the inspector renders those geometry fields from `configSchema` (AD-16)
**And** an image edge into the required input is stored by the existing port rule
**And** a missing input leaves the execution `queued` until a ref exists (AD-4)

**Given** this story is implemented
**When** the worker starts
**Then** it is Python 3.14.10 with FastAPI 0.164.0, Uvicorn 0.54.0, Pydantic 2.14.3, Pillow 13.0.0, opencv-python-headless 5.1.0.95, rembg 2.0.87, and onnxruntime 1.32.0
**And** it does not import `packages/core` or `packages/pack-game`
**And** it does not read the graph, the runner database, or `docs/engineering-record.md`
**And** it does not choose a local model runtime, a weight, or which tier is local

**Given** the runner has a non-empty ops list for a `game.pixel` execution
**When** it calls the worker
**Then** the call is the Story 1.16 `POST {baseUrl}/run`, with part `source` the raw input bytes and part `ops` the JSON array in `remove-background`, `crop`, `center`, `resize`, `palette`, `pixel-grid`, `atlas` order (AD-14)
**And** the worker applies that array in the received order and does not reorder it
**And** the response body is raw `image/png` bytes
**And** the worker writes no file, stores no blob, computes no checksum, and opens no socket to the runner or to OpenRouter
**And** the runner hashes those bytes, requires `image/png`, stores the blob, and that hash is the output ref (AD-14)
**And** the pixel execution takes no local text, image, or vision permit (AD-15)
**And** the execution appends `node-started` and `node-finished` and appends no `model-call`
**And** the output ref stores no identity score and no `meta.canonChecked`
**And** the source ref is unchanged, and the model node that produced it does not report those ops as done (AD-14, FR-5)

**Given** the same source bytes and the same ops JSON are posted twice
**When** the worker answers
**Then** the two response bodies are byte-identical (NFR-4)
**And** a crop result has the op's width and height, and its pixels are that source rectangle
**And** a resize result has the op's width and height
**And** a center result has the op's width and height, and a source pixel keeps its own color as one unscaled pixel
**And** a `remove-background` result is a PNG with an alpha channel when the source had none
**And** after `palette`, every opaque pixel is one of the listed colors
**And** after `pixel-grid`, each `cellSize` square is a single color and the output width and height are multiples of `cellSize`
**And** after `atlas`, the output width is `columns` times `cellWidth` and the output height is a multiple of `cellHeight`

**Given** a `game.pixel` config sets no operation
**When** the execution finishes
**Then** the Story 1.16 empty list returns the input ref and opens no socket (AD-14)
**And** there is no `enabled` flag and no job queue

**Given** the worker returns a non-PNG body or the POST fails
**When** the runner handles that result
**Then** the pixel execution is `failed`, the input blob stays, and the worker still has stored nothing

**Given** a later run repeats the same `game.pixel` config and the same input sha256
**When** the Epic 1 cache key matches
**Then** the stored ref is copied, the worker is not called, and hosted cost stays 0 (AD-6)

## Epic 3: Leave a record a reader can follow

A reader who was not in the build can follow `docs/engineering-record.md` from an empty repository to a run that meets SM-1 and SM-2. The record states the step, the decision, and what each technology actually used is for. The running product has no screen for it.

### Story 3.1: Record the step, the decision, and what it is for

As a reader,
I want each engineering decision appended to `docs/engineering-record.md`,
So that I can see the step, the decision, and what that choice is for without a screen.

**Acceptance Criteria:**

**Given** the product repository
**When** a reader opens the engineering record
**Then** the file is `docs/engineering-record.md` (FR-13)
**And** the reader finds it there and does not have to look under `_bmad-output` for a second copy
**And** the file is not the PRD and does not restate the PRD's requirements
**And** the running product does not read or write it, and the web app has no route for it (AD-18, UX-DR22)
**And** this story adds no route, no SQLite table, and no screen

**Given** the entry dated 2026-11-18
**When** a reader reads it
**Then** its **Step.**, **Decision.**, and **What this is for.** stay
**And** the documents list names the PRD at `_bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md`
**And** the documents list names the spine at `_bmad-output/planning-artifacts/architecture/architecture-orchestrator-2026-11-18/ARCHITECTURE-SPINE.md`
**And** `addendum.md` is not named as a requirement source
**And** the entry does not say the architecture spine is unwritten
**And** the blueprint `ai_orchestrator_pipeline.md` stays background, not the source of truth

**Given** a later decision is recorded
**When** the entry is added
**Then** it is appended after the existing entries, and an earlier entry is not rewritten in place
**And** it has a date heading, **Step.**, **Decision.**, and **What this is for.**
**And** it names a technology only when the running pipeline uses it, and it says what that technology is for (FR-13, SM-C3)

**Given** the local runtime, the weights, and which tier is local are still open
**When** a reader reads the record
**Then** the record has not chosen them
**And** it still says those choices get an entry when they are made
**And** a later choice is a new entry with the step, the decision, and what it is for

### Story 3.2: Follow the record to the game run

As a reader who was not in the build,
I want the engineering record to lead from an empty repository to the character run,
So that I can reach the accepted text and images without the blueprint or a screen.

**Acceptance Criteria:**

**Given** Epic 1 and Epic 2 have produced the run, and the reader has only the repository
**When** the reader follows `docs/engineering-record.md` from the first entry, in order
**Then** the entries reach a run that meets SM-1 and SM-2 (FR-13, SM-5)
**And** SM-1 is one character with an accepted lore artifact, an accepted dialogue artifact, and an accepted corporate letter, judged by Tai as matching the existing letter style, and exported
**And** SM-2 is that same character with an accepted icon and an accepted portrait for every emotion Tai named, judged as matching the existing art, and exported
**And** the run is UJ-1: exemplars Tai attached, text and image steps, named emotions, a retry bound, accept and reject, and export to a folder Tai chooses
**And** a later run with the same inputs returns completed nodes from cache
**And** an OpenRouter failure after some nodes have completed leaves those nodes completed
**And** the failed work retries up to the bound and then waits
**And** the reader does not open `ai_orchestrator_pipeline.md`
**And** the reader does not open `addendum.md` as a requirement
**And** the reader does not open a product screen for the record (AD-18, UX-DR22)

**Given** a step tells the reader to use a technology
**When** the reader reads that entry
**Then** the entry has **Step.**, **Decision.**, and **What this is for.**
**And** the running pipeline uses that technology (FR-13, SM-C3)
**And** a technology the running pipeline does not use is absent
**And** the local runtime, the weights, and which tier is local appear only in entries written when implementation made that choice
**And** the run that meets SM-1 and SM-2 has at least one of text, image, or vision recorded as a local endpoint (SM-4)
**And** the engineering record does not replace the run record and does not store the prompt, the bible text, or exemplar bytes

**Given** the entries for this journey are added
**When** they are written
**Then** they are appended after the Story 3.1 entries, and the 2026-11-18 entry is not rewritten
**And** this story adds no route, no SQLite table, and no product code that reads the file
