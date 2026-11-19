# Reconcile review — addendum vs architecture spine

Sources: `addendum.md` (candidate stack, mechanisms, and deferred packs) and `ARCHITECTURE-SPINE.md`. The PRD is the requirement filter. Nothing in the addendum is a requirement unless `prd.md` already states the capability in product language.

Rule used here: the spine may adopt, swap, or drop an addendum candidate. A dropped candidate is a finding when the PRD already needs that capability and the spine neither keeps a way to meet it nor names the drop under Deferred. Technology the spine does adopt is an assumption. Marking it `[ADOPTED]`, or stating it as the place a functional requirement lives, treats a candidate as if the PRD had required it.

## Findings

### 1. Critic retry does not send the failure back into the next attempt

- **Severity:** high
- **Addendum:** §4 Critic loop
- **Where:** AD-6, AD-9, Consistency Conventions (status stream)

The PRD's check has to send a weak result back for another attempt, up to the bound the operator set (vision, FR-6). The addendum's mechanism is the one the architecture pass was told to keep in view: the critic returns a defect list and a suggested prompt fix, then the generator runs again. The PRD adds the bound and the Human Gate on top of that return.

The spine keeps the bound, `needs decision`, and the Human Gate. It drops the return. AD-6 says critic notes are not cache-key material, and no rule gives the next execution of the target those notes or a revised prompt. The status stream's `delta` shows the reason to the canvas only. A critic retry skips cache lookup and calls the generator with the same snapshot inputs. On a local tier that returns the same bytes for the same request, the bound is consumed and the artifact does not change. That path is not listed under Deferred.

- **Fix:** On a checklist miss, pass the miss reasons into the next execution of that artifact as attempt-scoped input. If the judgment includes a suggested prompt revision, pass that too. Keep it out of the cache key, and keep lookup skipped for that retry, so the retry cannot replay the sample that just failed. Leave the bound, `needs decision`, and the Human Gate as they are. The field shape of the revision is an `[ASSUMPTION]`; the obligation to send the failure back is the product rule.

### 2. SHA-256 is inside an adopted rule

- **Severity:** high
- **Addendum:** §3 Contracts (`ArtifactRef` checksum algorithm)
- **Where:** AD-5 `[ADOPTED]`

The PRD requires a checksum, a failed read when the bytes do not match, and references instead of bytes on the queue (FR-8, integrity). It does not name an algorithm. SHA-256 is the blueprint's `ArtifactRef` field. AD-5's header is `[ADOPTED]`, and the algorithm sits in the rule body, before the `[ASSUMPTION]` sentence. That sentence covers only media types. The Stack table's blanket assumption line does not cover SHA-256, because SHA-256 is not a row in that table.

Cache keys, export file names, and record entries all use this algorithm. A reader of AD-5 will treat it as a product requirement and the engineering record will explain it that way (FR-13, SM-C3).

- **Fix:** Keep the adopted rule as: an artifact's identity is a checksum of its bytes; refs carry that checksum, media type, length, and string `meta`; a missing or mismatched read is a failed read and is not served as the original. Move "lowercase hex SHA-256" into its own `[ASSUMPTION]` sentence.

### 3. The run record is write-only

- **Severity:** high
- **Addendum:** §3 Observability (the audit capability is FR-9); §7 Audit
- **Where:** AD-2 command set, AD-8, Consistency Conventions (status stream)

FR-9 says the operator can list prior runs of a saved graph, open one, and see what happened to each artifact, including the tier, the route, and the hosted cost. The visibility bar says the same thing. The addendum's mechanism for that capability is the append-only run log.

AD-8 stores `node-started`, `node-finished`, `cache-hit`, `checklist-result`, `gate-decision`, and `model-call`, and `model-call` holds the route and the hosted-cost amount. AD-2's command set is closed. It has `list graphs` and `subscribe to status`. It has no list-runs, open-run, or read-record command. The status event is `{ runId, nodeId, status, delta, tokenIn, tokenOut }`. It has no hosted-cost amount, no currency, and no checklist history, and it exists only while the run is live. Under AD-2 the canvas cannot show a record the runner never returns. The gap is not under Deferred.

- **Fix:** Add `list runs` and `open run` to the AD-2 command set. `open run` returns the snapshot and the append-only entries, including tier, `local` or `openrouter`, hosted-cost amount, and currency. Keep prompts, bible text, and exemplar bytes out of that payload.

### 4. Generative calls are allowed to ignore the bible and the exemplars

- **Severity:** high
- **Addendum:** §4 Domain injectors; §4 Style exemplars
- **Where:** AD-12

FR-3 says lore, dialogue, and corporate letters are produced from the World Bible, the node's instruction, and any letter exemplars, and that image nodes receive the bible's visual constraints and any image exemplars. The addendum leaves the technique open (exemplar text in the prompt, or a reference image on the image call) and assigns the choice to the architecture pass. It does not make use optional.

AD-12 correctly pins one bible version on the run, passes refs, and refuses a game-folder crawl. It then says the pack node may inline those bytes into the gateway request. A pack that never inlines them satisfies the spine and fails FR-3. The technique is not chosen, and it is not under Deferred.

- **Fix:** Require a generative pack node to include the pinned bible and the exemplar bytes that node received in the gateway request for that call. Tag the attachment technique `[ASSUMPTION]` (prompt text, reference image, or both) and record the choice later in `docs/engineering-record.md`. Keep prompt construction out of the kernel.

### 5. Server-sent events are stated as the convention

- **Severity:** medium
- **Addendum:** §3 Canvas ("Live status over WebSocket or SSE")
- **Where:** Consistency Conventions, State row; structural seed `apps/runner`

The PRD requires live status, token progress, and artifact links (FR-1). The addendum leaves the transport as WebSocket or SSE. The spine picks a server-sent stream and the seed labels the runner "HTTP, SSE", with no `[ASSUMPTION]` tag. WebSocket is not in the Deferred rejection list, unlike Fastify, Tailwind, and BullMQ.

- **Fix:** Tag the server-sent stream `[ASSUMPTION]` in the State row and in the seed comment. Add WebSocket to the Deferred list of candidates not used in v1.

### 6. The run log never names the bible version or the exemplars

- **Severity:** medium
- **Addendum:** §4 Domain injectors
- **Where:** AD-7, AD-8

FR-3 says the run record names the World Bible version and the style exemplars used. AD-7 copies the version id and the exemplar refs into the run snapshot. AD-8's entry kinds do not include them. The snapshot and the append-only log are separate objects, and the log is the PRD's name for the run record. Opening a run (finding 3) has to return both, and the log itself still has to name them.

- **Fix:** Append a `run-started` entry that stores the bible version id (or none) and the exemplar checksums. Past entries stay immutable.

### 7. A game run is allowed to have no local tier

- **Severity:** medium
- **Addendum:** §2 (a fully hosted game pipeline is not a valid outcome)
- **Where:** AD-13 `[ADOPTED]`, Deferred

The PRD requires at least one tier used by the game pipeline to run on a local endpoint by the time the run meets SM-1 and SM-2 (FR-10, SM-4). Which tier, which runtime, and which weights are deferred. That split is right. AD-13 binds SM-4, then the rule and the Deferred list only say the choice is not made here. An all-OpenRouter snapshot satisfies the rule text.

- **Fix:** Add one sentence to the AD-13 rule: a snapshot for a game run that is meant to meet SM-1 and SM-2 includes at least one tier whose mode is `local`. Leave which tier, the runtime, and the weights deferred, and do not copy the UX draft's laptop defaults into the kernel.

### 8. SQLite is the named home of the run record

- **Severity:** medium
- **Addendum:** §3 Data (PostgreSQL with pgvector, or SQLite with sqlite-vec)
- **Where:** capability map FR-9; deployment diagram; AD-18; structural seed `packages/contracts`

The PRD does not name a database. The addendum allows PostgreSQL or SQLite and says the vector columns have no v1 job. The Stack table tags `better-sqlite3` as an assumption, and Deferred correctly drops PostgreSQL and pgvector. The capability map then says FR-9 lives in "SQLite record", the deployment diagram has a SQLite node with no assumption tag, and the seed describes contracts as "Zod schemas" in the same untagged voice. AD-18 is `[ADOPTED]`; the SQLite sentence sits in a paragraph that also restates PRD rules (no accounts, VPS move, engineering record).

- **Fix:** Map FR-9 to the run record (AD-8), not to SQLite. Keep "one directory the operator can move" as the adopted rule. Keep the SQLite file and `better-sqlite3` inside the existing stack `[ASSUMPTION]`. Tag the Zod schemas in the seed the same way. Vectors stay deferred.

### 9. The queue has no owner

- **Severity:** medium
- **Addendum:** §3 Runner (BullMQ, Redis); §4 Artifact references on the queue; §7 durable queue
- **Where:** AD-5; Deferred

FR-8 says file bytes are not placed on the queue. The addendum's mechanism is `ArtifactRef` on the queue so the queue is not the blob store. AD-5 keeps the byte rule and still says "the queue". Deferred drops BullMQ and Redis and does not name the replacement. Two implementations can each obey AD-5 and still hand work off differently.

- **Fix:** State that the runner scheduler is the queue and that its durable state is the run snapshot in the data directory. Tag that choice `[ASSUMPTION]`. Keep refs, not bytes, as the adopted rule.

### 10. Several rejected candidates are unnamed

- **Severity:** low
- **Addendum:** §3 (Zustand, Tailwind is already deferred, MinIO, WebSocket)
- **Where:** Deferred

Deferred already lists BullMQ, Redis, PostgreSQL, pgvector, Langfuse, the Vercel AI SDK, Fastify, Tailwind, a UI kit, and `node:sqlite`. Zustand, MinIO/S3, and WebSocket are addendum candidates the spine does not use, and they are absent from that list. A later edit can read the silence as an oversight and put them back.

- **Fix:** Add Zustand, MinIO/S3, and WebSocket to that Deferred bullet as candidates not used in v1. Local disk remains the blob store.

## Deferred packs

Checked against addendum §6 and the finance libraries called out in §3. No finding.

FinOps does not appear in v1. The catalog has no ingest, invoice schema, arithmetic or VAT op, anomaly check, spreadsheet, or tax-declaration output. Pandas, Polars, OpenPyXL, and ReportLab are not in the Stack. Mail ingest is absent.

Native mobile does not appear in v1. There is no SwiftUI or Compose node, no design-token injector, no `Assets.xcassets` or Android density packaging, no `swiftc` or `kotlinc`, no headless screenshot op, and no Git pull request. The worker's closed op set is `remove-background`, `crop`, `resize`, `center`, `palette`, `pixel-grid`, and `atlas`, which is the game geometry FR-5 already allows when the operator sets the optional ones. `game.pixel` returns one image, so the op set is not density slicing.

`pack-game` is the only pack the runner loads. Deferred already holds FinOps, native mobile, a second product pack, and the batch iterator until UJ-1 has exported accepted files. The kernel `split(config)` used for one portrait per emotion is the FR-5 fan-out, and the rule says `game.portrait` is the only v1 split.

## Kept on purpose

These are swaps or drops the PRD allows, and they are tagged or deferred. They are not findings.

- Content-addressed cache and zero hosted cost on a hit (AD-6), tagged `[ASSUMPTION]`.
- References instead of bytes (AD-5), apart from the algorithm tag in finding 2.
- Stack rows tagged `[ASSUMPTION]`, with the explicit line that the PRD does not name a stack.
- Text critic in the kernel (addendum §5 asked the architecture pass to fill the visual-only critic).
- Human gate as `waiting for approval`, not a placeable node.
- Tiers `text`, `image`, and `vision`, with runtime and weights deferred.
- Draft versus production, the batch iterator, Langfuse, and the blueprint tier names `fast` / `reasoning` / `codegen` left out of v1.

GAPS — 0 critical, 4 high
