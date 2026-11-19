# Reconcile review — EXPERIENCE.md against the architecture spine

Reviewer: experience reconcile. The spine was not edited.

Sources:

- Experience: `_bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/EXPERIENCE.md`
- Spine: `_bmad-output/planning-artifacts/architecture/architecture-orchestrator-2026-11-18/ARCHITECTURE-SPINE.md`
- Winner on conflict: `_bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md` (FR-1 through FR-13, UJ-1, open question 3)

A finding is an experience rule that would make two implementers build different behavior, which the spine drops or contradicts, or an experience assumption the spine has adopted as product law against the PRD. Exact status sentences, focus-ring pixels, and keyboard tab order stay in the experience draft. They are findings only where dropping the underlying behavior lets the runner and the web disagree.

## Findings

### C1 — The gate has no status owner, and reject does not return the node to idle

- **Severity:** critical
- **Experience:** Node rules and gate-actions, lines 70 and 74. State rows `idle`, `waiting for approval`, and `needs decision`, lines 90, 98, and 99. UJ-1 step 7, line 174. PRD FR-1, FR-6, and FR-7 agree: a passed check is `waiting for approval`, an exhausted critic is `needs decision`, accept exists only there, and reject leaves the artifact in the record, ineligible for export, so the operator can change the instruction and run that node again.
- **Spine:** AD-9 (adopted) assigns `running` to a generator call and `validating` to a critic call, then stops. AD-10 (adopted) records accept and reject per checksum and refuses accept from `needs decision`. Neither rule says which node shows `waiting for approval`, `needs decision`, or `retrying`, or what status accept and reject write next.
- **Divergence:** The runner is the only writer of status (AD-2). One runner puts the gate on the critic, another on the generator, another on both. The web then opens Accept on the wrong selection. After reject, one runner leaves `waiting for approval`, so Accept stays available; the experience requires `idle` and Accept withdrawn.
- **Fix:** Add one transition table to AD-9, and point AD-10 at it.
  - The critic shows `validating` while it judges. The target shows `retrying` while it generates again inside the bound.
  - A recorded pass sets that artifact and its critic to `waiting for approval`. Accept and reject are offered only then.
  - Accept sets that artifact to `completed`.
  - Reject from `waiting for approval` sets that artifact to `idle`, appends the decision, withdraws Accept, keeps the bytes and the checksum in the record, and leaves that checksum ineligible for export. The operator can change the instruction and retry that node. The rest of the graph stays.
  - Checklist exhaustion sets `needs decision` and stops model calls for that artifact. Model or network exhaustion sets `failed`. Those two words are not interchangeable (see H1).
  - A node with no critic may enter `completed` when its call finishes. A node that is `waiting for approval`, `needs decision`, `idle` after reject, or `failed` is not `completed`.
  - The canvas word for a portrait parent is the AD-9 aggregate. The inspector shows each artifact's own word. The status stream includes the artifact checksum when one node owns several.

### H1 — One shared retry counter is adopted law the experience assumption does not state

- **Severity:** high
- **Experience:** The failed-versus-needs-decision split is an assumption, lines 97 and 181. A model or network failure retries, then shows `failed`. A checklist miss that exhausts the bound shows `needs decision`, not `failed`. The assumption does not say one remaining-attempt pool serves both.
- **Spine:** AD-9 (adopted) says the bound "is shared by checklist misses and model or network failures of that artifact," then picks the terminal word from whichever class exhausted that same integer.
- **Why this is a wrongful promotion:** The PRD already separates the two endings (FR-6 checklist fail ends in `needs decision`; FR-2 and the UJ-1 edge case end a model or network failure as a failed node that waits). Adopting that split is right. Adopting one pool is not. A network error can then consume the checklist's remaining attempts, and the last event picks `failed` or `needs decision` for a mixed sequence. Two runners will disagree on the word the web must render.
- **Fix:** Keep both terminal words in the adopted rule. Give checklist misses and model or network failures separate counters, each limited by the critic integer snapshotted at start. State that integer as re-executions after the first attempt, so the off-by-one stays decided. Checklist exhaustion writes only `needs decision`. Model or network exhaustion writes only `failed`. Neither counter changes the other ending.

### H2 — The cache stores a generator the critic has not passed, and resampling depends on a command that does not exist

- **Severity:** high
- **Experience:** Cached rerun, line 117, and UJ-1 resolution, line 179: a later run shows completed nodes as cached and does not call a model for those nodes. Reject returns the node to `idle` (line 74), which is not completed. PRD FR-2 caches a completed node whose inputs match.
- **Spine:** AD-6 (assumption, written as the rule) writes a non-critic node when it reaches `completed`, and then says a generator is replayed even when its critic has not passed. A new sample requires a bypass command. AD-2's command list has no bypass: save graph, list graphs, open graph, store bible version, list bible versions, list node types, start run, retry node, edit and rerun, raise the bound, decide, subscribe to status, read artifact, delete artifact, set tier route, clear the OpenRouter credential, export.
- **Divergence:** One unit replays a rejected or not-yet-accepted artifact on the next run. Another, following the experience and FR-2, regenerates it because it never became `completed`. The unit that follows AD-6 also has no command to name in the route table when it wants a new sample.
- **Fix:** Rewrite the AD-6 write rule to follow C1. Write a generator cache entry only on the transition to `completed`. Delete the sentence that replays a generator whose critic has not passed. Delete the bypass command. Keep the existing lookup skip for critic retry, `retry node`, edit-and-rerun, and raise-the-bound. A later run replays an artifact only when a previous run left it `completed` with the same cache key.

### H3 — Portraits of one character are not required to be judged together

- **Severity:** high
- **Experience:** Inspector and image-compare, lines 72 and 76. State row `waiting for approval`, line 98. UJ-1 step 7, line 174. PRD FR-5: the portraits of one character in one run are presented together at the human gate, and same person is the operator's judgment. The product stores no identity score.
- **Spine:** AD-11 replaces a portrait node at snapshot with one child per emotion and clones the critic per child. The canvas shows the parent aggregate. AD-10 says same-person is the operator's judgment and stores no score. Nothing requires the gate to show that character's portraits in one view.
- **Divergence:** Child executions make a one-emotion inspector the natural build. Another unit shows the set. The operator cannot make the FR-5 judgment from a single portrait, so the two webs are different products.
- **Fix:** In AD-10, at `waiting for approval` for a portrait parent, the inspector presents every portrait artifact of that character in the run together. Accept and reject stay per checksum. The canvas still shows the parent and the delta, not the compare (see M4). AD-11's split can stay behind that parent.

### H4 — Dialogue tone and era, and letter exemplars, are not part of the compare

- **Severity:** high
- **Experience:** Canvas delta, line 69. Image-compare, line 72. Run record and UJ-1 step 6, lines 76 and 173. When the world bible states tone and era, the dialogue delta names them and the dialogue artifact is shown beside them. A corporate letter is shown beside its letter style exemplars. PRD FR-4 states the same presentation. FR-6 still makes tone, era, and letter voice operator checklist items.
- **Spine:** The consistency table sets `delta` to the critic reason or null. Deferred says a structured bible schema is out, and that tone, era, and letter voice are checklist items. That deferral erases the presentation. AD-16 puts text compare and image compare in the web app once, without requiring either pairing.
- **Divergence:** One web shows the letter alone and a dialogue with only the critic reason. Another parses the bible, or shows the whole blob, or invents fields. Both can claim the deferred bullet.
- **Fix:** Do not add a bible schema, and do not move tone, era, or letter voice out of the checklist. Add a presentation rule: when the pinned version states a dialogue tone or an era, the dialogue compare shows those statements beside the artifact and the canvas delta names them; a corporate letter is presented beside the letter exemplars attached to the run. Checklist met or missed remains the only automatic judgment. Exact sentences stay in EXPERIENCE.md.

### H5 — The run record does not name the bible version or the exemplars

- **Severity:** high
- **Experience:** Information architecture, line 36. World-bible picker, line 79. Run-record component, line 76. UJ-1 climax, line 177. PRD FR-3: the run record names the version the run used and the style exemplars used. With no version, outputs are marked not canon-checked.
- **Spine:** AD-7 copies a version id or none, and the exemplar refs, into the snapshot. AD-12 marks outputs not canon-checked when the pin is none. AD-8's entry kinds (`node-started`, `node-finished`, `cache-hit`, `checklist-result`, `gate-decision`, `model-call`) store neither the version label nor the exemplar identities. The glossary defines the run record as that log.
- **Divergence:** The prior-run screen built from AD-8 entries cannot name the version or the exemplars. A second unit joins the snapshot and shows them. FR-3 is then true in only one of the two builds.
- **Fix:** State that the operator-visible run record includes the pinned version id and label, or the not-canon-checked mark, and the exemplar refs used. Keep AD-8's ban on storing prompt text, bible bytes, and exemplar bytes. Names and refs are enough.

### H6 — A generative node is not required to receive the pinned bible

- **Severity:** high
- **Experience:** UJ-1 is generation against the chosen world bible (lines 163–168). The run record's "Not canon-checked." state (line 105) is the exception. PRD FR-3: every generative node in the run receives the bible and the exemplars; text nodes receive letter exemplars; image nodes receive image exemplars and the bible's visual constraints.
- **Spine:** AD-12 pins one version id and routes exemplars by media type. "The kernel passes refs" does not say the execution context includes the bible ref. "The pack node may inline those bytes" does not say which bytes are in the context.
- **Divergence:** One pack inlines the pinned bible into every generative call. Another generates from the instruction and the exemplars only, while the cache key still changes when the version id changes. Same graph, different canon.
- **Fix:** In AD-12, the execution context for every generative node includes the pinned bible ref, or an explicit none. Text nodes also receive the text exemplars. Image nodes also receive the image exemplars. The kernel still does not author the prompt and does not scan the game folder.

### H7 — Local concurrency can be built as the RTX 4060 stall

- **Severity:** high
- **Experience:** Node rules, line 70, and the queued state, line 91: image generation on the local GPU runs one at a time; a local text or vision node stays queued while that GPU is generating an image. Tier routes, lines 75 and 108, and the UJ-1 climax, line 177, place text and vision on OpenRouter and image on the local RTX 4060 8GB. Those placements are the draft's intended defaults.
- **Spine:** AD-13 (adopted) and Deferred already refuse to encode which tier is local, the runtime, the weights, or the laptop defaults. That part is correct. AD-15 (assumption) then says each local route has a concurrency limit, the local image default is 1, and "OpenRouter calls do not take that permit."
- **Divergence:** The OpenRouter sentence has two builds. In one, each local tier takes only its own permit, so local text runs during a local image call. In the other, local text and local vision take the image permit, which is the experience's single-GPU stall. The PRD open question 3 defers which tier is local and never names a GPU lock. Shipping the stall would make the deferred hardware choice into kernel law.
- **Fix:** In AD-15, state that a local call takes only its own tier's permit. A local text or vision call does not wait on the local image permit. OpenRouter calls take no local permit. `game.pixel` takes none. The v1 default of 1 applies to a local image route only; do not default local text or vision to 1. Leave which tier is local, the runtime, and the weights in Deferred and `docs/engineering-record.md`. Do not write RTX 4060, "text on OpenRouter," or "image local" into an adopted rule.

### H8 — A failed export can leave a partial copy

- **Severity:** high
- **Experience:** Export dialog, lines 78 and 110. If the folder write fails, nothing is copied. Export copies only accepted artifacts onto a folder on this machine or the Ubuntu VPS, and stored originals remain. Rejected artifacts and artifacts in `needs decision` are ineligible. PRD FR-8 matches the destination, the accepted-only copy, and the originals remaining. The all-or-nothing failure is experience behavior the PRD does not contradict.
- **Spine:** AD-17 (assumption) copies artifacts whose latest decision is accept, skips rejected, `needs decision`, and undecided artifacts, and leaves the blobs in place. It does not say a failed write leaves the destination unchanged.
- **Divergence:** One runner writes files as it goes and stops on the first error, so the game folder holds a partial set while the web says nothing was copied. Another writes to a temporary directory and publishes only after every file and `manifest.json` succeed.
- **Fix:** In AD-17, export is all-or-nothing. If any write fails, the chosen directory is left as it was before the command, and the command returns the error envelope. Keep hash filenames plus `manifest.json` as the v1 layout contract, and keep the game directory structure deferred. The dialog sentence stays in EXPERIENCE.md. The path is any directory the runner can write, which covers the laptop or the Ubuntu VPS once the runner is on that machine (AD-18).

## Medium

### M1 — The critic return is not required to appear on the canvas

- **Severity:** medium
- **Experience:** Information architecture, line 29. Canvas and return-loop rows, lines 69 and 80. Connect gesture, line 125. UJ-1 step 2, line 169. The return is drawn when `targetNodeId` is set. The operator does not draw it. Dash styling can stay in DESIGN.md.
- **Spine:** AD-4 (adopted) says the return is not a data edge and the operator does not draw it. A canvas that only renders data edges will not show it.
- **Fix:** When `targetNodeId` is set, the canvas renders that control return to the target. The operator does not create it as a data edge. Cycle detection stays on data edges only.

### M2 — Edit-and-rerun and raise-the-bound are legal from any status

- **Severity:** medium
- **Experience:** Gate-actions, line 74, and `needs decision`, line 99. From `needs decision` the actions are reject, edit and rerun, and raise the bound. From `waiting for approval` the actions are accept and reject. After reject, the operator changes the instruction and runs that node again. PRD FR-6 lists edit, raise, and reject from `needs decision`.
- **Spine:** AD-7 defines the three commands and does not bind them to a status. AD-2 lists them as general commands.
- **Fix:** Accept `edit and rerun` and `raise the bound` only from `needs decision`. Accept `decide` accept only from `waiting for approval`. Accept `decide` reject from `waiting for approval` and from `needs decision`. After reject has set `idle`, `retry node` is the command that runs that node again. Refuse each command from every other status.

### M3 — A passed checklist has no delta

- **Severity:** medium
- **Experience:** Canvas, line 69, and `waiting for approval`, line 98. The delta is the missed item's written reason, or that the checklist passed.
- **Spine:** The consistency table sets `delta` to the critic reason or null. A pass is indistinguishable from "no note yet."
- **Fix:** On a recorded pass, `delta` is a pass marker. On a miss, `delta` is the written reason. Tone and era, when stated, are additional delta content under H4. The English sentences stay in EXPERIENCE.md.

### M4 — The side-by-side has no home, including when a prior run is reopened

- **Severity:** medium
- **Experience:** Canvas and image-compare, lines 69 and 72: choosing an artifact keeps the delta on the canvas and opens the side-by-side in the inspector; the canvas does not show the compare. Run record, line 76, and prior runs, line 115: opening an artifact from a prior run uses that same pair of surfaces. PRD FR-1 puts image viewing in the inspector.
- **Spine:** AD-16 says text compare, image compare, and magnify live in the web app once. It does not say they are inspector-only, and it does not say a prior run reuses them.
- **Fix:** The compare is the inspector. The canvas keeps the status word and the delta. Opening an artifact from a prior run uses that same inspector compare and the same canvas delta. H3 and H4 say what the compare contains.

### M5 — The critic can be scheduled on the target's tier

- **Severity:** medium
- **Experience:** Node rules, line 70. The critic routes on its own tier, independently of the target node.
- **Spine:** AD-11 says `core.critic-text` and `core.critic-vision` differ by the tier they call, and that the image tier is not a critic tier. It does not say the call uses the critic's route rather than the target's snapshotted route.
- **Fix:** The critic's gateway call uses the snapshot of its own tier: text for `core.critic-text`, vision for `core.critic-vision`. It does not use the target node's tier. The image tier is never a critic tier.

## Low

### L1 — A failed list read can be shown as an empty library

- **Severity:** low
- **Experience:** Saved graphs unreadable, line 113, and prior runs unreadable, line 116. A failed read says it failed. It does not show an empty list. Empty is a successful read with no rows (lines 111 and 114).
- **Spine:** The error envelope exists. List commands are not required to use it instead of `[]`.
- **Fix:** `list graphs` and list-prior-runs return the error envelope when the read fails, and an empty array only when the read succeeds and there are no rows. The sentences stay in EXPERIENCE.md.

### L2 — Clearing the credential can be built as clearing the three routes

- **Severity:** low
- **Experience:** Credential missing, line 107. The three tiers stay listed. OpenRouter tiers fail with a visible error. Local tiers still run. There is no empty tier list.
- **Spine:** AD-13 fails OpenRouter tiers and leaves local tiers running. It does not say the three route rows survive the clear.
- **Fix:** `clear the OpenRouter credential` removes the secret only. The text, image, and vision routes remain, each still local or OpenRouter.

### L3 — Cold load can flash empty or show a stale run

- **Severity:** low
- **Experience:** Cold load, line 87. Saved graphs and world-bible versions are not treated as absent while they are still being read. No stale run is shown in their place.
- **Spine:** No read-model rule for the first paint.
- **Fix:** Until `list graphs` and `list bible versions` succeed or fail, the client has no value for those lists. It does not substitute `[]` or a previous run. L1 covers the failure once the read returns.

## Checked, and not findings

These experience items were compared and left out of the findings on purpose.

- **Tier defaults stay out of product law.** EXPERIENCE.md lines 75, 108, and 177 intend text and vision on OpenRouter, image local, on an RTX 4060 8GB machine. The PRD open question 3 defers which of the three tiers is local, and defers the runtime and the weights. AD-13 and Deferred already say those laptop defaults are not a kernel rule. Do not "fix" the spine by adopting them. H7 only closes the permit sentence so the single-GPU stall is not smuggled back in.
- **Local image concurrency 1 is the right level of the "one image at a time" rule.** It is an assumption on the local image route, and it does not require the image tier to be local. Keep it.
- **`failed` versus `needs decision` is PRD behavior.** The experience tags lines 97 and 181 as assumptions. FR-1, FR-2, FR-6, and the UJ-1 edge case already require the two endings. AD-9 may keep that split. H1 removes only the single shared counter.
- **The world-bible "single control on the canvas" is placement.** Lines 36, 79, and 166. The behavior that must stay is one version, chosen before start, pinned on the snapshot (AD-7), with more than one version stored. H5 and H6 are the parts two units would still get wrong.
- **Export opening only after an acceptance** (line 109, an assumption) is the web dialog. AD-17 already copies nothing when no artifact's latest decision is accept. The dialog rule can stay in the experience draft. H8 is the write semantics.
- **Hash files plus `manifest.json` do not decide the game folder.** Both documents defer that layout. AD-17's manifest is the interim contract. Leave it.
- **Status vocabulary matches.** The ten words in experience line 42 and AD-9 are the PRD list, including the spaces in `waiting for approval` and `needs decision`.
- **Already aligned, so not repeated here:** one operator and no login; no second approver and no timer that accepts; no budget block; no identity score; critic is its own node and holds the checklist, bound, and `targetNodeId`; the generator holds instruction and emotions; one portrait per emotion and one icon per instruction; empty checklist or missing bound does not start the critic; refused data edge is not stored; unregistered type is not placed; checksum failure is not served as the original; delete removes blob bytes and leaves the record, so an exported copy is outside that delete; `game.pixel` does not take the image permit and does not claim the model's geometry; OpenRouter calls record hosted cost and local calls and cache hits record zero; the engineering record is not a screen; React, xyflow, and Tailwind are not the experience contract. The spine keeps xyflow and React as stack assumptions and leaves Tailwind deferred. That does not adopt them as experience law.
- **Left in the experience draft on purpose:** the voice table, "Returned to idle." as a sentence, "Nothing was copied.", "Couldn't read the list.", "Hosted cost 0.", "Same person is your call.", focus order, Esc, 24px targets, reduced motion, inspector widths, and the half-screen review layout. C1 carries the idle transition. H8 carries the failed write. L1 carries the list error. The sentences and the tab order do not.

GAPS — 1 critical, 8 high
