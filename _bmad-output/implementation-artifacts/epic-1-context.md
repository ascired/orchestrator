# Epic 1 Context: Accept one character's text into a folder Tai chooses

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Tai assembles one graph, pins a World Bible version, attaches letter exemplars, and gets lore, dialogue, and a corporate letter he can read, judge, and export into a folder he chooses. A later run skips finished work. He can see each call's tier and hosted cost, and point text, image, and vision at a local endpoint or OpenRouter. Routes stay out of the graph, so moving the runner to the Ubuntu VPS leaves the document unchanged. The game pack registers onto a kernel that does not know the game. Icons, portraits, and the worker come later; the runner rules they need land here.

## Stories

- Story 1.1: Save and reopen a graph
- Story 1.2: Place a node only if the registry lists it
- Story 1.3: Author a lore, dialogue, or corporate-letter node
- Story 1.4: Connect a legal edge and aim a critic
- Story 1.5: Pin a World Bible and attach exemplars
- Story 1.6: Route each tier outside the graph
- Story 1.7: Run a text node and read its artifact
- Story 1.8: Expand a split into child executions
- Story 1.9: Retry one failed node
- Story 1.10: Judge with a checklist until the bound
- Story 1.11: Leave needs decision
- Story 1.12: Accept or reject a passed artifact
- Story 1.13: Rerun finished work from cache
- Story 1.14: Export accepted artifacts
- Story 1.15: Open a prior run and delete a stored artifact
- Story 1.16: Pass an empty geometry list through without the worker

## Requirements & Constraints

One operator. No login, second role, accepting timeout, spend cap, identity score, encryption at rest, or automatic deletion. Letters are never sent. Do not scan a game folder or parse the bible. Tone, era, and letter voice are checklist items.

Statuses are idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, and failed. A cache hit is cached, judging is validating, and a passed check is waiting for approval. Bound exhaustion is needs decision. Failed is a stop outside the bound. Do not store a cycle, a media mismatch, a missing port, or a second edge into a port.

Do not rerun unchanged work; its hosted cost is zero. Finished siblings stay finished. Pin one bible version or none, plus exemplars of matching media. Lore, dialogue, and a corporate letter are separate; show a letter beside its exemplars. No pin means not canon-checked. A missing checklist or bound blocks start. The bound counts re-executions after the first attempt and is shared by misses and model or network failures. Needs decision allows reject, edit-and-rerun, or a higher bound, and refuses accept. Accept and reject are per checksum after a pass in this run. Reject stays on the record and returns to idle. Export copies accepted checksums only. The record appends tier, route, and cost, without the prompt or bible text.

Each tier is local or OpenRouter only. Clearing the credential stops hosted calls before a prompt leaves. Do not choose the local tier, runtime, or weights. Delete drops blob bytes and citing cache rows and keeps the record. A VPS move changes bind address and data directory only. An empty pack and the game pack register with no scheduler, cache, or record change. Success is the three accepted text artifacts exported, both packs registered, and zero hosted share on a local tier.

## Technical Decisions

The kernel is registry, scheduler, cache, gateway, blob index, run record, and both critics. Packs and the kernel never import each other. Register `core.critic-text`, `core.critic-vision`, and `game.text` only. The runner alone writes and mints ids. The canvas renders that state. Web and runner share one command table; web imports that package only. `@xyflow/react` draws the graph; the contract document is the store. No Tailwind or UI kit.

Seed `apps/web`, `apps/runner`, `apps/worker`, `packages/contracts`, `packages/core`, and `packages/pack-game`. One SQLite file plus one blob file per sha256. Pins: Node.js 26.13.1, TypeScript 7.0.2, React 19.3.1, React DOM 19.3.1, Vite 8.3.8, `@xyflow/react` 13.0.2, Zod 4.6.7, Hono 4.13.19, `@hono/node-server` 2.1.9, better-sqlite3 13.2.0. Loopback, one origin. Routes and the credential are database rows. Logs omit the prompt and the credential.

The graph is schema version 1, id, name, nodes, and edges. A node stores id, type id, position, and config; an edge stores id and both ports. Position is layout only. Ids are lowercase UUIDs. One text or image port each way. Critics are portless; `targetNodeId` is the undrawn return, one per node. A ref is lowercase-hex SHA-256, media type, byte length, and string meta. Text is `text/plain; charset=utf-8`; images are `image/png`. `game.text` kinds are lore, dialogue, and corporate-letter. A bible edit mints a new version.

The cache key is type, canonical config, port-order inputs, bible id or empty, start-order exemplars, and the snapshotted route. Do not sort. Retry, edit-and-rerun, and raise-the-bound skip lookup and still save a success. A generator hit is cached and skips the call. A critic hit copies the pass, waits for approval, and is not cached. Edit-and-rerun targets the generator and may update its checklist. Raise-the-bound targets the critic and keeps attempts already spent. Cost is a decimal string. The kernel parses the checklist; an omitted item is a miss with reason `no judgment recorded`. A repeated accept appends nothing, and accept after reject is refused.

Status `delta` is the first miss reason or null. Several executions on one node prefer failed, then needs decision, then waiting for approval, then in-progress, then cached, completed, idle. The gateway alone holds the credential and fails before a socket when it is missing. Local concurrency defaults to 1 per tier, with no shared queue. `split` children are `{parentId}.{index}` and clone the parent's critic. An empty geometry list returns the input ref and skips the worker. Export swaps in hash files plus `manifest.json`, or leaves the target unchanged.

## UX & Interaction Patterns

Light desktop canvas. No phone app and no login screen. Surface `#F3F4F6`, raised `#FFFFFF`, ink `#1B1E23`, muted `#5E6772`, line `#767C88`, accent `#0E6B56`, attention `#8A4B08`, danger `#8E2A2A`, local `#1E4D78`, hosted `#5C3D7A`. Status is the word. Accent fill is only Start and Accept. Local and hosted colors appear only on the route label. IBM Plex Sans for UI, IBM Plex Mono for figures. The inspector is 360px, and half the screen at the gate and at needs decision. Flat, no shadow.

Compare stays in the inspector. Draw the dashed return to `targetNodeId`. A failed read or a failed list must not look empty or successful. Do not add a GPU-queue sentence, a budget stop, an identity score, or a status word for reject. Tier routes list text, image, and vision together. Export opens only after an acceptance. Keyboard matches pointer. Announce status politely and failures assertively, and honor reduced motion. Stack the inspector when 360px will not fit. Do not show a stale run while graphs or bibles are still loading.

## Cross-Story Dependencies

Story 1.1 is the structural seed. Keep the kernel and the game pack separate. Later stories share one runner snapshot and append-only record. This epic also owns tier rows outside the graph, `split` child ids, and the empty-op pass-through, so the image epic does not reopen the scheduler. Icon, portrait, and pixel types, and the Python worker, come next. The engineering record has no screen and is outside this epic.
