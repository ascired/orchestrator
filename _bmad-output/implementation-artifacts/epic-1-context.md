# Epic 1 Context: Accept one character's text into a folder Tai chooses

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Tai pins a bible and letter exemplars, produces lore, dialogue, and a corporate letter, and exports what he accepts. The game pack sits on a kernel that does not know the game, and routes stay on the runner.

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

One operator. No login, second role, accepting timeout, spend cap, identity score, or automatic deletion. Letters are never sent. Do not scan a game folder or parse the bible. Tone, era, and letter voice are checklist items.

Statuses: idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, failed. A generator hit is cached, judging is validating, and a pass is waiting for approval. Exhaustion is needs decision. Failed is outside the bound. Do not store a cycle, a media mismatch, a missing port, or a second edge.

Skip unchanged work at zero hosted cost, and leave finished siblings in place. Input hashes stay unsorted. Pin one bible or none, plus matching exemplars. Lore, dialogue, and a corporate letter stay separate. No pin means not canon-checked. A missing checklist or bound blocks start. The bound is re-executions after the first try, shared by misses and model or network failures. Needs decision can reject, edit and rerun, or raise the bound, and cannot accept. Decisions are per checksum after a pass in this run. Accept after reject is refused. Reject returns to idle. Export copies accepted checksums only, and a letter is shown beside its exemplars. The record appends tier, route, and hosted cost as a decimal string, and omits the prompt and bible text.

A tier is local or OpenRouter only. Clearing the credential stops hosted calls before a prompt leaves. Do not choose the local tier, runtime, or weights, and do not encode a laptop default. Delete drops blob bytes and citing cache rows and keeps the record. A VPS move changes bind address and data directory only. An empty pack and the game pack register with no change to scheduling, cache keying, or the record.

## Technical Decisions

The kernel is registry, scheduler, cache, gateway, blobs, the record, and both critics. Neither it nor a pack imports the other. Register `core.critic-text`, `core.critic-vision`, and `game.text` only. The runner alone writes and mints ids. The canvas does not compute status. Web imports the shared command table only. `@xyflow/react` is the view. No Tailwind or UI kit.

Seed `apps/web`, `apps/runner`, `apps/worker`, `packages/contracts`, `packages/core`, and `packages/pack-game`. One SQLite file plus one blob file per sha256. Pins: Node.js 26.13.1, TypeScript 7.0.2, React 19.3.1, React DOM 19.3.1, Vite 8.3.8, `@xyflow/react` 13.0.2, Zod 4.6.7, Hono 4.13.19, `@hono/node-server` 2.1.9, better-sqlite3 13.2.0. Loopback, one origin. Routes and the credential are database rows. Logs omit the prompt and the credential.

Graph: schema version 1, id, name, nodes, and edges. Position is layout only. Lowercase UUID ids. One text or image port each way. Critics are portless; `targetNodeId` is not a data edge. Identity is lowercase-hex SHA-256. Text is UTF-8; images are PNG. `game.text` kind is lore, dialogue, or corporate-letter. A bible edit is a new version.

The cache key includes type, config, ordered inputs, the bible pin, ordered exemplars, and the snapshotted route. Those input hashes stay unsorted. Explicit retry skips lookup. A generator hit is cached and skips the call. A critic hit copies the pass and waits for approval; it is not cached. Edit-and-rerun targets the generator. Raise-the-bound targets the critic and keeps spent attempts. An omitted checklist item is a miss, reason `no judgment recorded`. Hosted cost is a decimal string. Accept after reject is refused.

Status delta is the first miss reason or null. On one node, failed outranks needs decision, then waiting for approval, then in-progress, cached, completed, and idle. The gateway alone holds the credential and fails before a socket when it is missing. Local concurrency is 1 per tier, with no shared queue. Split children are `{parentId}.{index}` and clone the parent's edges and critic. An empty geometry list returns the input ref and skips the worker. Export swaps in hash files and `manifest.json`, or leaves the target unchanged.

## UX & Interaction Patterns

Desktop browser. Surface `#F3F4F6`, raised `#FFFFFF`, ink `#1B1E23`, muted `#5E6772`, line `#767C88`, accent `#0E6B56`, attention `#8A4B08`, danger `#8E2A2A`, local `#1E4D78`, hosted `#5C3D7A`. Accent fill is only Start and Accept. Route colors stay on the route label. Inspector 360px, and half the screen at the gate and at needs decision.

Compare stays in the inspector. Draw the dashed return to `targetNodeId`. A failed read is not the original, and a failed list is not an empty one. Do not add a GPU-queue sentence, a budget stop, an identity score, or a status for reject.

## Cross-Story Dependencies

Story 1.1 is the seed. Keep the kernel and the game pack separate. This epic also owns tier rows outside the graph, split into child executions and critic clones, and the empty-op pass-through. Icon, portrait, pixel, and the Python worker come next. The engineering record is not a screen.
