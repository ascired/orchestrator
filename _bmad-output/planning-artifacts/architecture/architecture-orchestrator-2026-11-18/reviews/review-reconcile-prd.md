# Reconcile review — PRD vs architecture spine

**PRD (binding):** `_bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md` (status: final)
**Spine (reviewed, not edited):** `_bmad-output/planning-artifacts/architecture/architecture-orchestrator-2026-11-18/ARCHITECTURE-SPINE.md`
**Lens:** Requirements, constraints, and quiet consequences the spine dropped, weakened, or contradicted. The spine is a consistency contract, so a finding is a binding PRD consequence two units could miss while obeying every AD. This review does not ask the spine to restate the PRD.

## Correctly deferred (not findings)

These stay deferred. The PRD defers them, and the spine defers them with a revisit condition.

- Game-folder layout. AD-17's hash files plus `manifest.json` are the v1 contract. Open question 2.
- Which of text, image, and vision is local, the local runtime, and the weights. Open question 3. The UX draft's laptop defaults are correctly not a kernel rule.
- Local adapter wire format, inside the gateway.
- World-bible internal schema. Tone, era, and letter voice are operator checklist items (FR-6).
- FinOps pack, native-mobile pack, a second product pack, batch folder iteration, spend caps, a second hosted provider, retention jobs, login, draft-versus-production quality, 3D, and animation.

One constraint travels with the deferred tier choice and is a finding below: the game pipeline still has to run at least one tier locally (FR-10, §9, SM-4). Deferring the choice does not defer that floor.

## Landed (no action)

Checked and held by the spine, so they are not restated as findings.

- FR-1 status vocabulary, save/list/open graph, schema-driven inspector, refused edges, unregistered types unplaceable, token fields on the status stream (AD-3, AD-4, AD-9, AD-16, State convention).
- FR-2 cache identity, zero hosted cost on a hit, and the intent that a retry does not discard completed siblings (AD-5, AD-6, AD-7, AD-9).
- FR-3 multiple immutable bible versions, operator-supplied exemplars, no game-folder scan, text exemplars to text nodes and image exemplars to image nodes (AD-2, AD-12).
- FR-4 three text kinds on `game.text`; FR-5 one portrait per emotion, `meta.character` / `meta.emotion`, no identity score; pixel ops exist and do not go through the gateway (AD-10, AD-11, AD-14).
- FR-6 bound snapshotted at start, empty checklist or missing bound does not start, omitted checklist item is a miss, pass then `waiting for approval`, no accept from `needs decision` (AD-7, AD-9, AD-10, AD-11).
- FR-7 gate is a status, decision stores action/time/run/checksum, no second role, no accepting timeout, magnify named once in the web app (AD-10, AD-16).
- FR-8 refs not bytes, checksum failed-read, export copies accepts only and leaves originals, layout deferred (AD-5, AD-17).
- FR-9 append-only record; `model-call` stores tier, local vs OpenRouter, hosted cost, currency, and token counts, and omits prompt and bible text (AD-8).
- FR-10 three tier names, one gateway, local or OpenRouter, local cost 0, no budget block, no second provider (AD-13).
- FR-11 runner move is bind-address and data-directory, not a graph change; any other cloud host is only a worker that fits neither laptop nor VPS (AD-18).
- FR-12 kernel never imports a pack, empty pack registers, v1 ships `pack-game` only (AD-1).
- FR-13 `docs/engineering-record.md` is a repo file, not a screen and not read by the running product (AD-18).
- §8 single user, §10 artifacts stay until the operator deletes them, record does not duplicate artifact bytes (AD-5, AD-8, AD-18, Deferred).

---

## Findings

### C1 — Style exemplars have no command

- **Severity:** critical
- **PRD:** FR-3; UJ-1 path ("attaches the existing pieces as Style Exemplars"); §6.1; §6.2 non-goal is scanning the game folder, which makes operator upload the only path
- **Spine:** AD-2's closed command set stores and lists bible versions. It has no store, list, or attach command for exemplars. AD-12 says exemplars "are blobs the operator uploads" and that text nodes receive text exemplars and image nodes receive image exemplars. AD-5 says the browser writes bytes through the runner by hash, which AD-2's closed list does not name as a command. A web client and a runner that both obey AD-2 never acquire exemplar bytes.
- **Fix:** In **AD-2**, add `store exemplar` (bytes in, ref out, media type text or image) and `list exemplars`. Selection for a run is the start-run payload in H4. The kernel still does not scan a directory.

### C2 — Generative calls are not required to use the World Bible or the exemplars

- **Severity:** critical
- **PRD:** FR-3 ("produced from the World Bible, the Node's own instruction, and any letter Style Exemplars"; image nodes "receive the World Bible's visual constraints, any image Style Exemplars, and the Node's instruction"); FR-4 and FR-5 depend on that delivery; §8 Style; §9 Privacy (an OpenRouter call may include the bible context and the exemplars that node needs, which presumes the call has them)
- **Spine:** AD-12 pins a bible version id on the run and says generative nodes receive exemplar refs. It never puts the bible ref in the execution context. "The pack node may inline those bytes into a gateway request" makes use of the bytes optional. AD-11 puts `instruction` on pack config and says the kernel does not build a prompt. A pack that calls the gateway with only `instruction` satisfies the spine and misses SM-1. The deferred bible schema is a separate, correct deferral: delivery is the whole pinned blob, not extracted fields.
- **Fix:** In **AD-12**, define the generative execution context: pinned bible ref or none, the exemplar refs that node already receives, and the node's instruction from config. A generative gateway request includes the instruction, the exemplar bytes, and the bible bytes when a version is pinned. The kernel still does not assemble the prompt string. "May" becomes required for those inputs. When the pin is none, the request omits bible bytes and C2's outputs take the mark in M1.

### C3 — Clearing the credential does not keep the prompt on the machine

- **Severity:** critical
- **PRD:** FR-10 ("Tiers assigned to OpenRouter then fail with a visible error and do not send the prompt out"); §9 Privacy (a local call stays on that endpoint; an OpenRouter call is the path that may send the prompt, the bible context, the exemplars, and any attached image)
- **Spine:** AD-13 says clearing the credential "makes OpenRouter tiers fail with a visible error and leaves local tiers running." The visible error and the surviving local tiers are present. Nothing requires the failure to happen before a connection opens. A gateway that POSTs the prompt and then surfaces OpenRouter's auth error complies with the AD and violates FR-10.
- **Fix:** In **AD-13**, an OpenRouter tier with no credential fails in the gateway, with the standard error object, before any socket to OpenRouter opens. Prompt, bible, exemplar, and image bytes stay on the machine. Local tiers still run.

### C4 — The operator cannot open a run, and the record does not name the bible or the exemplars

- **Severity:** critical
- **PRD:** FR-9 (list prior runs of a saved graph, open one, see what happened to each artifact, including tier, route, and hosted cost); FR-3 ("The Run record names that version and the Style Exemplars used"); UJ-1 climax (the record shows which versions were accepted); §8 Visibility
- **Spine:** AD-8 stores append-only entries, and `model-call` has tier, route, and cost. AD-7 puts the bible version id and exemplar refs on the run snapshot. AD-2's command set has no list-runs and no open-run. The snapshot fields are not record entries, so the log the PRD names never states the pin or the exemplars. The canvas, which may only send AD-2 commands, cannot show cost, route, acceptances, or canon version.
- **Fix:** In **AD-2**, add `list runs` (for a graph id) and `open run`. In **AD-8**, the open-run payload includes the snapshot's bible version id or none, the exemplar sha256 list, and the entries. Add those two snapshot fields to the record header for that run so FR-3's "names that version and the Style Exemplars" is the record, not a side structure. Per-entry checklist and decision payloads are H1.

### H1 — A checklist result does not record the item, the verdict, or the reason

- **Severity:** high
- **PRD:** FR-6 (each item met or missed; a miss has a written reason and names the item; a pass is every item met); FR-7 (the critic's reason is input to the operator's judgment); FR-9 (each checklist result is appended and points at the checksum); JTBD "read why a result failed"
- **Spine:** AD-11 requires a judgment that includes every checklist item id, and an omitted item is a miss with reason `no judgment recorded`. AD-8's `checklist-result` stores the time and the artifact sha256s only. The State convention's `delta` is a single "critic reason or null." A multi-item miss has nowhere to live. "Recorded pass" in AD-10 has no fields that would let a later reader see which items passed.
- **Fix:** In **AD-8**, a `checklist-result` stores the checksum plus one row per item: item id, `met` or `missed`, and a reason string required on `missed`. In the **State convention**, `delta` may carry the latest summary, and the durable copy is the entry. The kernel still parses the judgment; pack code still does not.

### H2 — A retry does not receive the reason the critic returned

- **Severity:** high
- **PRD:** Glossary **Critic** ("returns a reason to try again"); FR-6 (on a fail the node may generate again, up to the bound)
- **Spine:** AD-4 feeds the critic the target's latest output refs. AD-6 excludes critic notes from the cache key and skips lookup on critic retry, explicit retry, edit-and-rerun, and raise-the-bound. No rule puts the miss list into the next execution of the target. The next sample is a blind re-roll that still satisfies every AD.
- **Fix:** In **AD-11**, a re-execution after a checklist miss receives the miss list (item id and reason) in the execution context. The pack includes that list in the gateway request for that attempt. Cache-key material stays as AD-6 already states: critic notes are not part of the key. Model or network retries that have no checklist row still re-execute; they simply have an empty miss list.

### H3 — The critic never sees the exemplars its checklist is allowed to judge

- **Severity:** high
- **PRD:** FR-6 (an image checklist item may be about a style exemplar and about composition; letter voice is checked the same way, by an operator item; a miss names the item)
- **Spine:** AD-4 feeds the critic only the target's latest output refs. Exemplar delivery in AD-12 is to generative nodes. A `core.critic-vision` item about the exemplar, or a `core.critic-text` item about letter voice, has no bytes to judge. This stays media-typed refs so FR-12's ban on lore, portrait, and style-exemplar behavior inside kernel node types still holds.
- **Fix:** In **AD-4** or **AD-11**, `core.critic-text` receives the target text refs and the run's text exemplar refs. `core.critic-vision` receives the target image refs and the run's image exemplar refs. The checklist itself remains the operator's config. The product still stores no identity score (AD-10).

### H4 — Start and export drop the operator's choices

- **Severity:** high
- **PRD:** FR-3 (choose which bible version a run uses; attach the exemplars for that run); FR-8 (export to a folder the operator chooses on the local machine or the Ubuntu VPS)
- **Spine:** AD-7 says start copies a bible version id and exemplar refs into the snapshot, without a command argument that carries them. AD-2 names `start run` and `export` only. AD-17 writes "a directory path the runner can write" and does not say the path is the operator's argument. The web client and the runner can pin the latest bible, attach every exemplar or none, and export to a fixed directory, and both match the spine. `decide`'s stored fields are already in AD-10 and are not part of this finding.
- **Fix:** In **AD-2**, `start run` takes graph id, bible version id or none, and the exemplar ref list (refs created by C1). `export` takes the run id and the destination directory path the operator chose. The runner writes that path; the browser does not write a second copy (AD-17 stays).

### H5 — The geometry step can change pixels the operator did not ask to change, and two workers can disagree

- **Severity:** high
- **PRD:** FR-5 (background removal, crop, resize, and centering run when that node is configured to do them, are deterministic and repeatable for the same source and the same settings, and are not claimed by the model call; pixel-grid, palette, and atlas apply only when set, and do not apply when unset); §8 Exact work; FR-10 (those steps do not call a model)
- **Spine:** AD-14's closed set is `remove-background`, `crop`, `resize`, `center`, `palette`, `pixel-grid`, and `atlas`. Only the last three "run only when the node config sets them." The worker can always remove a background, crop, resize, and center. The rule does not say the same source sha256 and the same settings produce the same bytes, and it does not fix op order. "Does not call the gateway" and "`image/png`" are present and stay.
- **Fix:** In **AD-14**, every op runs only when that node's config sets it. Configured ops run in one order: `remove-background`, `crop`, `center`, `resize`, `palette`, `pixel-grid`, `atlas`. The same source sha256 and the same settings always yield the same output bytes. The worker still does not call the gateway. The order is the invariant the runner and the worker would otherwise pick independently; the PRD requires repeatability and leaves the sequence to this AD.

### H6 — Bound exhaustion on a model error is `failed`, so an exhausted critic is not `needs decision`

- **Severity:** high
- **PRD:** FR-1 ("An exhausted Critic is needs decision"); UJ-1 edge (an OpenRouter failure retries up to the bound, then waits for Tai); FR-6 (from `needs decision` the operator can reject, change the checklist or the instruction and run that node again, or raise the bound; accept is refused)
- **Spine:** AD-9 sends checklist exhaustion to `needs decision` and model or network exhaustion to `failed`. The shared counter and "siblings stay completed" match FR-2 and UJ-1. The end word does not. An exhausted critic whose last attempts were transport errors never enters the FR-6 recovery state. `failed` is still a real status word in FR-1; it is the wrong word for bound exhaustion.
- **Fix:** In **AD-9**, exhaustion of the bound is `needs decision` for both a checklist miss and a model or network error. The FR-6 actions apply: reject, edit-and-rerun, raise-the-bound. Accept stays refused. Use `failed` for a node the scheduler stops outside that bound (missing blob, refused contract at execution), which the operator can `retry node` (FR-2).

### H7 — The game pipeline can ship with every tier on OpenRouter

- **Severity:** high
- **PRD:** FR-10 ("at least one Tier it uses is running on a local endpoint" by the time the pipeline meets SM-1 and SM-2); §9 Models ("At least one Tier used by the game pipeline is local"); SM-4; SM-C2
- **Spine:** AD-13 and Deferred correctly refuse to choose which tier is local, the runtime, and the weights, and correctly refuse the UX draft's laptop defaults. They also drop the floor. A runner with all three routes on OpenRouter satisfies every AD and fails SM-4.
- **Fix:** In **AD-13**, one sentence: the shipped game pipeline that meets SM-1 and SM-2 has at least one of the three tiers on a local endpoint. **Deferred** keeps which tier, the runtime, and the weights, recorded later in `docs/engineering-record.md`. This AD does not name them.

---

## Medium

### M1 — "Not canon-checked" has no field

- **Severity:** medium
- **PRD:** FR-3 (outputs of a run with no World Bible are marked not canon-checked)
- **Spine:** AD-12 states the mark and does not give it a home. Canvas, record, and AD-17's manifest can each omit it. `meta` values are strings (AD-5), and the manifest already copies `meta`.
- **Fix:** In **AD-12**, every generative output sets `meta.canon` to `checked` or `not-checked` from the snapshot pin. The kernel sets it. Export then carries it without a new layout.

### M2 — A critic that refuses to start does not say what is missing

- **Severity:** medium
- **PRD:** FR-6 (a critic with no bound, or with an empty checklist, does not start, and the canvas shows what is missing)
- **Spine:** AD-11 says that critic does not start. The error convention is `{ "error": { "code", "message" } }` with no code for this refusal, and the canvas is not required to surface it.
- **Fix:** In the **Commands** or **State** convention, start is refused with a code that names the gap, `checklist` or `bound`. The canvas renders that code on the critic.

### M3 — One character's portraits are not required to appear as one set

- **Severity:** medium
- **PRD:** FR-5 (the portraits of one character in one run are presented together at the Human Gate so the operator can judge same person, same face and costume)
- **Spine:** AD-11 shows the parent node and aggregates child status with AD-9. The inspector shows each artifact's own word. Nothing requires those portrait artifacts to be presented as one set. AD-10 correctly leaves same-person judgment to the operator and stores no identity score.
- **Fix:** In **AD-11**, the parent inspector lists that character's portrait artifacts together, with each child's status word, at `waiting for approval`.

### M4 — Lore, dialogue, and the Corporate Letter collapse to `game.text` at export

- **Severity:** medium
- **PRD:** FR-4 (the text node declares lore, dialogue, or Corporate Letter; lore is stored as world fact, dialogue as spoken lines, and a Corporate Letter as an in-world document)
- **Spine:** AD-11 keeps `kind` on node config, so the snapshot still has it. AD-17's manifest lists sha256, media type, node type, and meta. Node type is `game.text` for all three, and text outputs set no `meta.kind`. This is not the deferred game-folder layout; it is the kind distinction FR-4 stores.
- **Fix:** In **AD-11**, a `game.text` output sets `meta.kind` to `lore`, `dialogue`, or `corporate-letter`. AD-17 already copies `meta`.

### M5 — Live status does not carry the artifact link

- **Severity:** medium
- **PRD:** FR-1 (status, token progress for model nodes, and artifact links update on the canvas during the run)
- **Spine:** The State convention's event is `{ runId, nodeId, status, delta, tokenIn, tokenOut }`. Token progress is present. The event has no artifact ref. `read artifact` exists, and the client has no ref to read until some other fetch, which C4 also withholds.
- **Fix:** In the **State convention**, the status event includes the artifact refs produced by that update, or an empty list when the update produced none.

### M6 — A local tier is only forbidden from calling OpenRouter

- **Severity:** medium
- **PRD:** §9 Privacy ("A call on a local endpoint stays on that endpoint")
- **Spine:** AD-13 says a local route never contacts OpenRouter and records hosted cost 0. Another host is still allowed. C3 covers the cleared-credential case; this is the local route's own destination.
- **Fix:** In **AD-13**, a local-tier connection opens only to that route's configured base URL.

### M7 — Compare and magnify are not tied to the exemplars

- **Severity:** medium
- **PRD:** FR-4 (a Corporate Letter is presented beside the letter exemplars); FR-5 (each new icon or portrait is presented beside the image exemplars); FR-7 (an image can be viewed at native size and magnified for pixel-level comparison with a style exemplar)
- **Spine:** AD-16 puts text compare, image compare, and magnify in the web app once. It does not say the other side of the compare is the run's exemplars, and it does not say native size. The presentation home is right; the pair is unbound.
- **Fix:** In **AD-16**, text compare shows the text artifact beside the run's text exemplars; image compare shows the icon or portrait beside the run's image exemplars; magnify includes native size. One implementation, not one per pack.

### M8 — After edit or retry, unchanged siblings are preserved and dirty downstream is not scheduled

- **Severity:** medium
- **PRD:** FR-1 (the core schedules nodes whose inputs are ready); FR-2 (a completed node is not executed again when its inputs match; a failed node restarts alone and the rest of the graph is not discarded; changed inputs are the condition that allows execution)
- **Spine:** AD-7's prevent-clause is the right one: do not let a canvas edit change an in-flight attempt, and do not let a retry discard siblings. The rule then says retry "leaves every other node as it is," and edit-and-rerun executes the affected node. A scheduler can freeze waiting downstream nodes, and can leave a completed downstream node completed after its input refs change. Both readings obey the written rule.
- **Fix:** In **AD-7**, completed nodes whose input refs are unchanged stay completed and are not discarded. Nodes that were waiting on the retried node, and completed nodes whose input refs changed, are scheduled. Cache lookup applies on that schedule except for the node named by retry, edit-and-rerun, or raise-the-bound.

---

## Low

### L1 — `bypass` re-executes unchanged work and is not a command

- **Severity:** low
- **PRD:** FR-2 (a completed node whose inputs match a previous completion is not executed again and does not call a model). The PRD's re-execution paths are the failed node, an edited instruction or checklist, and a raised bound (FR-2, FR-6).
- **Spine:** AD-6 says a new sample requires a `bypass` command that names one execution node. AD-2 does not list `bypass`. Skip-cache on retry, edit-and-rerun, and raise-the-bound already covers the PRD paths.
- **Fix:** Delete `bypass` from **AD-6**. Leave the three skip-cache commands. A later operator override, if Tai wants one, is a new command in AD-2 with an explicit revisit, not an unnamed path.

### L2 — Nothing binds the safety rule that a Corporate Letter is not sent to a real recipient

- **Severity:** low
- **PRD:** §5 Safety of outputs; §5 non-goal "Sending real email. Corporate Letters are fiction in the game."
- **Spine:** The v1 catalog has no mail node, and the gateway is the model path. Pack code is not forbidden from opening its own socket. The non-goal is a constraint, and the catalog alone is how it is held.
- **Fix:** In the **Auth** or a short **convention** row: pack code reaches the network only through the gateway port; the worker accepts jobs only from the runner. No SMTP and no other outbound channel in v1.

---

## Counts

| Severity | Count | IDs |
| --- | --- | --- |
| Critical | 4 | C1, C2, C3, C4 |
| High | 7 | H1, H2, H3, H4, H5, H6, H7 |
| Medium | 8 | M1–M8 |
| Low | 2 | L1, L2 |

GAPS — 4 critical, 7 high
