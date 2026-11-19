---
title: 'Place a node only if the registry lists it'
type: 'feature'
created: '2026-11-19'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'ffc18bc2935251ae7e4ee5c6a5e72be2d7701fbf'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A node type can enter the graph without being registered. The registry stores only a type-id string, and the canvas has no list to offer.

**Approach:** A pack registers a type id, a JSON Schema, and ports. The runner lists those entries. The canvas offers only that list, and Tai attempts a type id from a Node type field and Place. Any other type id is not added, and save graph refuses it.

## Boundaries & Constraints

**Always:** `register` takes `typeId`, `configSchema`, `ports`, and `targetMediaType`. `typeId` is pack id, a dot, and node name. Pack id `core` is reserved: that registration is rejected before listen, and the failure names the type id. A duplicate type id is rejected the same way; the first stays. `targetMediaType` is `text`, `image`, or null. `configSchema` is JSON Schema draft 2020-12, an object whose `$schema` is `https://json-schema.org/draft/2020-12/schema`. A port is `{ id, direction, mediaType, required }` with `direction` `in` or `out` and `mediaType` `text` or `image`. Core does not import a pack. A pack does not import core. Web does not import `packages/pack-game`. No new SQLite table. The loader does not reference a scheduler, a cache, or a run record. `GET /node-types` returns `{ "nodeTypes": [...] }` in registration order, each entry those four fields. A failure is `{ "error": { "code", "message" } }`, never `[]`. The shipped composition loads `packages/pack-game`, which registers nothing, and can load an empty pack beside it. Core registers no type whose behavior mentions lore, dialogue, letters, icons, portraits, emotions, or style exemplars. The canvas lists only returned type ids beside a Node type field and a Place button. Enter in the field makes the same attempt as Place. A blank field is not an attempt. An id that is not in the loaded list adds no node, and the canvas says "That Node type is not registered." An id that is listed adds no node in this story and does not show that sentence. The field and Place stay withheld while the type list is unread. Save writes only through `POST /graphs`. An unregistered node `typeId` is not written; the runner reports `type-unregistered` and a message, and stored nodes stay. While the type list is unread, the canvas does not treat it as empty and does not show that sentence. A failed read says "Couldn't read the list." Loopback, one origin, the `graphs` table, Untitled, rename, and list order stay.

**Never:** `game.text`, critics, edge legality, inspector fields, node chrome, or a status word. A place command that writes. Ajv, or executing a schema. A new table, blobs, runs, Tailwind, a UI kit, login, or a route that touches `docs/engineering-record.md`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Shipped composition | pack-game plus an empty pack | `GET /node-types` is `{ "nodeTypes": [] }` | N/A |
| Duplicate | Same type id twice during load | Runner does not listen; first entry stays | Failure names that type id |
| Reserved pack id | Pack registers `core.example` | Runner does not listen | Failure names `core.example` |
| Listed type | One fixture type | Entry has the four fields; canvas offers that id only | N/A |
| Unregistered place | Empty list; Tai types `game.text` and presses Enter or Place | No node added; canvas says "That Node type is not registered." | Save returns `type-unregistered`; stored nodes unchanged |
| Blank attempt | Field is blank or whitespace | No node added; sentence not shown | N/A |
| Listed attempt | Field matches a returned type id | No node added; sentence not shown | N/A |
| Registered save | Node `typeId` is registered | `POST /graphs` stores it | N/A |
| Type list unread | Read not back | Offer withheld; sentence not shown | N/A |
| Type list failed | Read fails | Does not look empty | "Couldn't read the list." |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` — add `GET /node-types` and `type-unregistered`. Keep the document shape.
- `packages/core/src/registry.ts` — `register(typeId)` is a `Set`. Take the definition. `DuplicateTypeIdError` already names the id. Do not import a pack.
- `packages/pack-game/src/index.ts` — `register` stays a no-op. Widen the registrar type. Do not add `game.text`.
- `apps/runner/src/server.ts` — `loadPacks` throws if any type was registered, and `createApp` never sees the registry. Pass the registry in. `start` loads packs before `serve`. No new table.
- `apps/runner/src/graphs.ts` — leave naming, order, and the `graphs` table. In `graphs.test.ts`, register `note` so the existing edge still stores.
- `apps/web/src/api.ts` — add the type list. A failed read must not become `[]`.
- `apps/web/src/canvas.tsx` — toolbar is Save and Graphs. Add a Node type field and Place. Enter in the field attempts that id. Offer ids from the client beside the field. Do not append a node. The refusal sentence is not prefixed with the error code. `styles.css` gives Place Save's treatment. `package.json` stays on contracts only.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- add the list command, the entry schema, and `type-unregistered`
- [x] `packages/core/src/registry.ts` -- register a definition; reject a duplicate and pack id `core`
- [x] `packages/pack-game/src/index.ts` -- accept the definition and register nothing
- [x] `apps/runner/src/server.ts` -- load pack-game and an optional extra pack; serve the list; refuse an unregistered `typeId` on save without writing
- [x] `apps/web/src/api.ts` -- read the list; a failed read throws
- [x] `apps/web/src/canvas.tsx` -- list returned ids beside a Node type field and Place; Enter in the field attempts that id; an unlisted id shows the sentence and adds no node
- [x] `apps/web/src/styles.css` -- Place uses Save's treatment
- [x] `packages/core/src/registry.test.ts` -- duplicate, reserved pack id, empty list, and one valid entry
- [x] `apps/runner/src/graphs.test.ts` -- empty pack beside the composition, one listed fixture, `type-unregistered` with no write, and the registered `note` edge
- [x] `apps/web/src/canvas.test.ts` -- empty offer, unread field, failed list, Enter and Place on `game.text`, a blank field, and a listed id that adds no node

**Acceptance Criteria:**
- Given the runner starts, when its composition loads, then a pack registers only through the definition call, web does not import `packages/pack-game`, and no new SQLite table exists.
- Given the type list is empty, when Tai types `game.text` and presses Enter or Place, then the canvas shows "That Node type is not registered." and the document gains no node.

## Implementation Notes

## Spec Change Log

## Review Triage Log

- blind-hunter: type-id grammar, `Core.example`, and padded ids — **low** (rejected). `note` without a dot is required so the existing edge still stores. Pack id `core` is matched exactly, so `Core.example` is a different id. A registered dotted id is stored by `registry.has`. A padded id is not a case packs in this story register, and trimming would be a new guard.
- blind-hunter: port cardinality and port ids other than text/image — **false**. `mediaType` is already only `text` or `image`. Port `id` is a free string in the story contract, and that contract accepts an array of those ports. It does not limit count.
- blind-hunter: live registry objects and non-JSON schemas — **low** (rejected). `configSchema` is stored by reference and `list()` returns those objects, but no caller mutates them and the game pack registers nothing. Cloning would be a new guard.
- blind-hunter: refusal stays while the field is blank — **false**. A blank Enter or Place runs `attemptPlace`, which clears the sentence. Changing the text is not an attempt. The blank-field test covers Enter and Place.
- blind-hunter: one `Invalid node type` message — **false**. A bad schema, port, or target media type must name the type id. `Invalid node type: ${typeId}` does that. Separate reasons are not required.
- blind-hunter: Place does not post `type-unregistered` — **false**. This story does not append a node, and a place command does not write. Save posts the document already on screen. `type-unregistered` is the POST path in `graphs.test.ts`.
- blind-hunter: the type offer does not wrap — **low** (rejected). The shipped list is empty and the ids this story shows are short. Wrapping or a max width is extra layout.
- blind-hunter: the id list is not the field's options — **false**. The story asks for the returned ids listed beside a Node type field. The input's label is "Node type".
- blind-hunter: a failed type list never retries — **false**. A failed read shows "Couldn't read the list." and withholds Place. Another read is not required. Reloading the page runs the effect again.
- blind-hunter: sprint status still in-progress — **false**. The implement step sets the story to in-progress. This review step changes the spec status and does not sync the sprint file.
- edge-case-hunter: padded type id bypasses `core` and Place — **low** (rejected). Same padded-id case. No pack in this story registers a padded id, and the fix is a trim guard.
- edge-case-hunter: stored definition is aliased — **low** (rejected). Same live-object case as above. No in-repo caller mutates a registered schema.
- edge-case-hunter: async `extraPack` can reject after listen — **low** (rejected). `start` loads the synchronous game pack. No caller passes a promise. Awaiting one would be a new branch.
- edge-case-hunter: a new client leaves the previous type ids — **false**. The canvas is mounted with the stable `runnerClient` singleton, so the client prop does not change.
- verification-gap: save is only proven for `note` — **medium**. Successful saves go through `setup()`, which always registers `note`. The fixture app that lists `fixture.sample` never posts it. A `typeId !== 'note'` check would still pass. Route: patch.

## Design Notes

Duplicate failure stays `Duplicate type id: ${typeId}`. Reserved pack id fails with `Pack id core is reserved: ${typeId}`. A bad schema or port fails before listen and names the type id. Save refusal message is `Type is not registered: ${typeId}`. `createApp` receives the registry `start` built. This story lists a type and does not append a node. Story 1.3 places `game.text`.

## Verification

**Commands:**
- `npm test` -- expected: an unregistered type is not stored, a failed type list is not `[]`, and the game pack still adds no types
- `npm run typecheck` -- expected: web, runner, contracts, core, and pack-game typecheck
