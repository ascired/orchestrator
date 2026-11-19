---
title: Universal AI DAG Orchestrator
status: final
created: 2026-11-18
updated: 2026-11-18
---

# PRD: Universal AI DAG Orchestrator

## 0. Document Purpose

This PRD is for Tai, who will build the product, use it on a game Tai is making, and later walk a hiring reader through it. It is the source for downstream UX, architecture, and epics. Vocabulary is fixed in the Glossary. Features group related behavior, and functional requirements nest under them with stable IDs. Remaining inferences are tagged `[ASSUMPTION]` and indexed in §12.

The product narrative comes from Tai's decisions in discovery plus an extract of `ai_orchestrator_pipeline.md`. That blueprint also describes finance and native-mobile packs and names a concrete stack. Those packs are future scope here. The stack, the deferred packs, and the mechanism notes live in `addendum.md`. A separate living document in the product repository, the Engineering record, will hold implementation steps, decisions, and technology explanations for the hiring conversation. This PRD states what the product must do.

## 1. Vision

Universal AI DAG Orchestrator is a visual workspace where one person assembles a hybrid pipeline and runs it until the outputs are good enough to put in a game. Models write and draw. Deterministic steps on the Operator's machine handle exact work such as cropping, resizing, and file packaging. A check can send a weak result back for another attempt, up to a limit the Operator sets. The person accepts or rejects the result. Accepted files land in a folder the person chooses.

The game already has some art and some corporate letters. New lore, dialogue, letters, icons, and emotion portraits have to keep that style, and they have to follow the World Bible. During implementation Tai will run some generative tiers on local models and send the rest through OpenRouter. A tier with a local endpoint stays on that machine. A failed model call must not throw away steps that already succeeded.

The workspace is a personal tool first. The core stays free of game rules so a later need, including a different customer's domain, can be added as a new Pack. The hiring conversation is served by the Engineering record in the product repository: the steps taken, the decisions made, and a plain explanation of each technology actually used. Shipping extra domains now is the wrong way to show that skill.

## 2. Target User

### 2.1 Jobs To Be Done

- Produce lore, dialogue, corporate letters, icons, and emotion portraits that match the World Bible and the style of art and letters already in the game, and export the accepted files into that game.
- Set how many times a check may retry, read why a result failed, and keep completed steps when one call fails.
- Run some generative tiers on local models, send the other tiers through OpenRouter, and see what each Run cost.
- Keep a repository record that explains the steps, the decisions, and the technologies, so a new customer's requirements can be mapped onto a new Pack.

### 2.2 Non-Users (v1)

- A second person with a separate approval role. Tai is the only Operator and is both the author of a Graph and the person who accepts its outputs.
- An accountant, a mobile lead, or an external art director with their own view.
- A paying customer, a team, or a marketplace of Packs.

### 2.3 Key User Journeys

One Operator, one surface. A single journey is enough.

- **UJ-1. Tai accepts one character into the game, in the style the game already has.**
  - **Persona + context:** Tai is building a game alone. Some letters and some art are already in the game. This character needs canon text, a voice, a Corporate Letter, an icon, and portraits for several emotions, consistent with the World Bible and with those existing pieces.
  - **Entry state:** The World Bible is already stored. Tai is at the canvas on a machine Tai controls, with the existing letters and images at hand. Text and images for one character can be one Graph.
  - **Path:** Tai attaches the existing pieces as Style Exemplars, places the text steps and the image steps, names the emotions, sets the retry bound, and starts the Run. Tai reads each Artifact and any Critic notes. Tai accepts the ones that belong in the game and rejects the rest. Tai exports the accepted Artifacts to a chosen folder.
  - **Climax:** The folder holds files Tai will use because they fit the existing style, and the Run record shows which versions were accepted.
  - **Resolution:** A later Run with the same inputs returns completed Nodes from cache and does not call a model again for those Nodes.
  - **Edge case:** An OpenRouter call fails after some Nodes have completed. Those Nodes stay completed. The failed Node retries up to the bound Tai set, then waits for Tai.

## 3. Glossary

- **Operator** — The person who builds a Graph, starts a Run, and accepts or rejects Artifacts. In v1 there is one Operator.
- **Graph** — The directed acyclic pipeline the Operator assembles on the canvas. A Graph contains Nodes and the edges between them.
- **Node** — One step in a Graph. A Node has an input contract, an output contract, and a status for the current Run.
- **Pack** — A set of Nodes for one domain, registered onto the Core. The game Pack is the only Pack in v1.
- **Core** — The domain-agnostic runner: Graph validation, scheduling, cache, Artifact storage, the model Gateway, the Run record, and the Human Gate pause. Game rules do not live in the Core.
- **World Bible** — The canon document set for the game. Text Nodes and image Nodes in a Run read it as binding context.
- **Style Exemplar** — An existing in-game letter or image the Operator attaches so new Artifacts of that kind follow its style.
- **Artifact** — A stored output of a Node, addressed by reference. The Graph passes the reference, not the file bytes.
- **Run** — One execution of a Graph. A Run has an identifier, per-Node status, and a Run record.
- **Run record** — The append-only log of one Run: transformations, Human Gate decisions, checklist results, checksums, and which Tier each generative call used. This is the only name for that log.
- **Tier** — A routing bucket for generative calls. v1 has three Tiers: text, image, and vision. The Operator configures each one. The Operator does not add Tier names in v1.
- **Hosted cost** — The amount OpenRouter reports for a call, in the currency OpenRouter uses, plus token counts when OpenRouter returns them. A local call has zero Hosted cost.
- **Critic** — A Node that judges an Artifact against a stated check and either passes it or returns a reason to try again.
- **Human Gate** — The pause where the Operator accepts or rejects an Artifact before it can be exported for the game.
- **Gateway** — The single route for model calls. Each generative tier targets either a local endpoint or OpenRouter.
- **Corporate Letter** — An in-world document in the game's fiction, generated under the World Bible and, when attached, the letter Style Exemplars.
- **Engineering record** — The living document at `docs/engineering-record.md` in the product repository. It records implementation steps, decisions, and plain-language explanations of the technologies the implementation uses.

## 4. Features

### 4.1 Assemble and run a Graph

**Description:** The Operator builds a Graph on one browser canvas and starts a Run. The canvas shows live Node status. The Core checks contracts at the edges and schedules Nodes whose inputs are ready. This realizes UJ-1.

**Functional Requirements:**

#### FR-1: Author a Graph and start a Run

The Operator can place Nodes, connect them, and start a Run from the canvas.

**Consequences (testable):**

- The canvas shows each Node as idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, or failed. A cache hit is shown as cached. A Critic that is judging an Artifact is shown as validating. A passed check waiting for the Operator is waiting for approval. An exhausted Critic is needs decision.
- The Operator can save a Graph, see the saved Graphs in a list, and open one again.
- The canvas has a Node inspector. The Operator sets that Node's inputs there, including an emotion list and a retry bound, and views an image Artifact there.
- An edge is refused when the upstream output does not satisfy the downstream input contract.
- A Node type that is not registered cannot be placed.
- Status, token progress for model Nodes, and Artifact links update on the canvas during the Run.

#### FR-2: Resume a Run without repeating finished work

The Operator can run a Graph again, or recover from a failed Node, without redoing Nodes whose inputs are unchanged.

**Consequences (testable):**

- A completed Node whose inputs match a previous completion is not executed again and does not call a model.
- When one Node fails on a model or network error, every Node that already completed stays completed.
- The failed Node can be started again on its own. The rest of the Graph is not discarded.
- A cache hit records zero hosted-model cost for that Node.

### 4.2 Hold outputs to the canon and the existing style

**Description:** The Operator attaches a World Bible and any Style Exemplars before generation. Lore, dialogue, Corporate Letters, icons, and portraits in that Run are generated against them. Existing letters carry the voice and format to keep. Existing art carries the visual style to keep. A Run with no World Bible may still execute, and its text is not treated as canon. This realizes UJ-1.

**Functional Requirements:**

#### FR-3: Inject the World Bible and Style Exemplars

The Operator can select a World Bible and attach existing letters and images as Style Exemplars. Every generative Node in the Run receives them.

**Consequences (testable):**

- Lore, dialogue, and Corporate Letters from that Run are produced from the World Bible, the Node's own instruction, and any letter Style Exemplars attached to the Run.
- Image Nodes receive the World Bible's visual constraints, any image Style Exemplars, and the Node's instruction.
- The Operator can store more than one version of a World Bible and choose which version a Run uses. The Run record names that version and the Style Exemplars used.
- Outputs of a Run that has no World Bible are marked as not canon-checked.
- The Operator supplies the exemplar files. The product does not scan the game folder on its own.

#### FR-4: Generate lore, dialogue, and Corporate Letters

The Operator can produce the three text kinds as separate Artifacts.

**Consequences (testable):**

- A text Node declares which kind it produces: lore, dialogue, or Corporate Letter.
- Each result is an Artifact the Operator can read in the canvas before the Human Gate.
- Lore is stored as world fact, dialogue as spoken lines, and a Corporate Letter as an in-world document.
- When letter Style Exemplars are attached, a Corporate Letter Artifact is presented beside those exemplars so the Operator can judge the voice and the format.
- When the World Bible states a dialogue tone or an era, a dialogue Artifact is presented so the Operator can judge the lines against that tone and that era.

### 4.3 Icons and emotion portraits

**Description:** The Operator generates icons and character portraits. For a character, the Operator names the emotions, and the Run produces one portrait Artifact per emotion. Models propose pixels through whichever route FR-10 assigns to the image tier, local or OpenRouter. A deterministic step on the Operator's machine performs exact geometry the Operator asked for, such as background removal, crop, or resize. Pixel-grid size, a fixed palette, and atlas packing apply only when the Operator sets them on that Node. This realizes UJ-1.

**Functional Requirements:**

#### FR-5: Generate icons and emotion portraits

The Operator can generate an icon, or a set of portraits for one character, from an instruction, the World Bible, and any image Style Exemplars.

**Consequences (testable):**

- The Operator names the emotion list for a character. The Run produces one portrait Artifact for each named emotion, tied to that character.
- The portraits of one character in one Run are presented together at the Human Gate. The Operator judges whether they are the same person, the same face and costume, with the named emotion as the change. The product does not claim an automated identity score.
- An icon Run produces one icon Artifact per instruction.
- When image Style Exemplars are attached, each new icon or portrait is presented beside them so the Operator can judge the style.
- When a Node is configured to remove a background, crop, resize, or center the figure, that step is deterministic and repeatable for the same source Artifact and the same settings. The model call is not the step that claims to have finished that geometry.
- When the Operator sets a pixel-grid size, a fixed palette, or atlas packing on that Node, the deterministic step applies that setting. When the Operator does not set it, the step does not apply it.
- Draft versus production quality tiers are not a v1 control.

### 4.4 Check, retry, and accept

**Description:** The Operator writes the Critic's checklist and sets its retry bound. The Critic marks each checklist item met or missed and may try again until the bound is reached. Past the bound, the Node needs a decision and stops calling the model. A passed checklist still waits for the Operator to accept or reject. Export requires both a passed checklist and an acceptance. This realizes UJ-1.

**Functional Requirements:**

#### FR-6: Critic with a checklist and a bound the Operator sets

The Operator writes at least one checklist item on the Critic and sets the retry bound. The Critic marks every item met or missed.

**Consequences (testable):**

- The bound is an integer the Operator can change on the Critic. The Run uses the value set at start.
- A Critic with no bound, or with an empty checklist, does not start. The canvas shows what is missing.
- A text checklist item is met only when the Critic records it met. A text item is missed when the Critic records a written reason. The Operator's items for tone, era, and letter voice are how those qualities are checked.
- An image checklist item is met or missed the same way. The Operator can include items for a Style Exemplar and for composition (how the figure sits in the frame). A miss names the item.
- A pass is every checklist item recorded as met. A fail is one or more items recorded as missed.
- On a fail, the Node may generate again, up to the bound, then enters needs decision and stops calling the model.
- From needs decision the Operator can reject the Artifact, change the checklist or the instruction and run that Node again, or raise the bound and run that Node again. The Operator cannot accept it for export from needs decision.
- A pass enters waiting for approval. Export still requires the Human Gate.

#### FR-7: Accept or reject at the Human Gate

The Operator can accept or reject each Artifact presented at a Human Gate.

**Consequences (testable):**

- The Human Gate is only the waiting-for-approval state, after a passed checklist.
- Reject leaves the Artifact in the Run record and ineligible for export. The Operator can change the instruction and run that Node again.
- Accepted Artifacts are the only ones FR-8 will copy out. Accept is not available from needs decision.
- The decision records the Operator action, the time, the Run, and the Artifact checksum.
- There is no second role and no timeout that accepts on the Operator's behalf.
- Style match is the Operator's judgment at this gate. The Critic's reason is input to that judgment.
- An image Artifact can be viewed at its native size and magnified, so pixel-level comparison with a Style Exemplar is possible.

### 4.5 Keep, export, and record Artifacts

**Description:** Heavy outputs are stored once and passed by reference. The Operator exports accepted Artifacts into a folder. The Run keeps an append-only record of transformations and Human Gate decisions. The internal layout of the game folder is deferred. This realizes UJ-1.

**Functional Requirements:**

#### FR-8: Store Artifacts and export the accepted set

The Operator can open any Artifact from a Run and export the accepted set to a folder the Operator chooses on the local machine or the Ubuntu VPS.

**Consequences (testable):**

- Nodes exchange Artifact references. File bytes are not placed on the queue between Nodes.
- Each Artifact has a checksum. A read-back that does not match the checksum is a failed read.
- Export copies only accepted Artifacts into the chosen folder and leaves the stored originals in place.
- The game's folder convention is not specified yet. Export satisfies this FR by copying into the folder the Operator selected. `[NOTE FOR PM]` Revisit the layout with Tai before the export implementation starts.

#### FR-9: Keep the Run record

The Operator can list prior Runs of a saved Graph, open one, and see what happened to each Artifact.

**Consequences (testable):**

- Each transformation, checklist result, and Human Gate decision is appended to the Run record and points at the Artifact checksum.
- The Run record is not rewritten in place. A later attempt appends a new entry.
- The Run record shows the Tier of each generative call and whether that Tier used a local endpoint or OpenRouter, with the Hosted cost.

### 4.6 Model routing

**Description:** The game pipeline uses both local models and OpenRouter. The Operator assigns each Tier to a local endpoint or to OpenRouter. One or more Tiers used by the game pipeline run locally. A Tier without a local model uses OpenRouter, and the Run record stores the Hosted cost. Deterministic geometry still runs on the Operator's machine and does not call a model. Which of the three Tiers are local is chosen during implementation and written into the Engineering record. A Ubuntu VPS is available when a worker or a local model needs a server. Other cloud hosting is allowed when the machine and the VPS cannot do the job. This realizes the edge of UJ-1.

**Functional Requirements:**

#### FR-10: Route each tier locally or through OpenRouter

The Operator can set each Tier, text, image, or vision, to either a local endpoint or OpenRouter.

**Consequences (testable):**

- A Tier with a local endpoint sends its calls to that endpoint. Those calls do not go to OpenRouter and show zero Hosted cost.
- A Tier without a local endpoint sends its calls to OpenRouter. The Run record says so and shows the Hosted cost.
- By the time the game pipeline meets SM-1 and SM-2, at least one Tier it uses is running on a local endpoint.
- The Operator can clear the OpenRouter credential. Tiers assigned to OpenRouter then fail with a visible error and do not send the prompt out. Tiers assigned to a local endpoint still run.
- Deterministic crop, resize, and background removal do not call a model.

#### FR-11: Run the game pipeline on the Operator's machines plus OpenRouter

The Operator can complete UJ-1 using the local machine or the Ubuntu VPS for the runner, the deterministic steps, and the local models, and OpenRouter for the tiers that stay hosted.

**Consequences (testable):**

- The Operator can move the runner, a deterministic worker, or a local model endpoint to the Ubuntu VPS without changing the Graph.
- A further cloud host is an Operator choice for a worker that fits neither the laptop nor the VPS. It is not a prerequisite for the game outputs.

### 4.7 Add a later Pack without rewriting the Core

**Description:** Game rules live in the game Pack. The Core's scheduling, cache, Run record, and edge checks stay domain-agnostic so a later Pack can be registered beside it. v1 ships the game Pack only. A second demo Pack is not part of v1. This realizes the portfolio goal together with FR-13.

**Functional Requirements:**

#### FR-12: Register a Pack at the boundary

A Pack can be registered with the Core by supplying its Node contracts. The game Pack is the Pack that v1 implements.

**Consequences (testable):**

- The Core has no Nodes whose behavior mentions lore, dialogue, Corporate Letters, icons, portraits, or Style Exemplars. Those Nodes are in the game Pack.
- Registering the game Pack does not require a change to scheduling, cache keying, the Run record, or the rule that edges must match contracts.
- A Pack with no game Nodes can be registered without a change to scheduling, cache keying, or the Run record. That Pack has no domain behavior and is not a product Pack.
- v1 does not implement a second domain Pack.

### 4.8 Engineering record

**Description:** The product repository keeps the Engineering record, separate from this PRD and from `addendum.md`. It is the document Tai uses in a hiring conversation. As implementation proceeds, Tai appends the step taken, the decision made, and a plain explanation of each technology the implementation actually uses. The Engineering record covers the game pipeline that exists, not a catalog of unused options.

**Functional Requirements:**

#### FR-13: Keep the Engineering record in the product repository

The product repository contains the Engineering record, a document a reader who was absent from the build can follow.

**Consequences (testable):**

- The Engineering record is `docs/engineering-record.md` in the product repository. It is not this PRD and it is not stored only under `_bmad-output`.
- Each entry added during implementation states the step, the decision, and what the technology is for.
- A technology the running pipeline does not use is absent from the record.
- A reader can follow the record from an empty repo to a Run that satisfies UJ-1 without also reading the blueprint.

## 5. Non-Goals (Explicit)

- A FinOps pack: invoices, reconciliation, tax filings, or purchase-price checks. The blueprint describes this pack. v1 does not build it. The Core boundary in FR-12 is what keeps it possible later.
- A native-mobile pack: SwiftUI and Jetpack Compose generation, compiler loops, cross-platform screenshot parity, or opening pull requests. Same disposition as FinOps.
- A second Pack implemented only as a demo.
- Accounts, roles, and a split between a pipeline author and an approver.
- Monetization, multi-tenant hosting, and a Pack marketplace.
- Sending real email. Corporate Letters are fiction in the game.
- A specific game-engine importer, and a prescribed layout inside the game folder. Layout is deferred. See the note on FR-8.
- A Critic that retries without a bound the Operator set.
- A second hosted model provider beside OpenRouter.
- Draft and production image-quality modes as separate product controls.
- 3D textures, character stats, and biography as their own Artifacts. A visual prompt may still exist as an internal step of image generation.
- Frame-by-frame animation playback. v1 images are single frames: icons and portraits.

## 6. MVP Scope

### 6.1 In Scope

- Browser canvas, Graph contracts, Run status, cache, isolated retry of a failed Node.
- World Bible and Operator-attached Style Exemplars.
- Lore, dialogue, and Corporate Letters.
- Icons and one portrait Artifact per named emotion, with optional deterministic crop, resize, and background removal.
- Operator-written Critic checklist and bound, Human Gate, export of accepted Artifacts to a chosen folder, Run record.
- Per-tier routing to a local model or to OpenRouter, with at least one game-pipeline tier running locally, and an optional move of the runner or a local model onto the Ubuntu VPS.
- Game Pack registered on a domain-agnostic Core.
- The Engineering record at `docs/engineering-record.md`.

### 6.2 Out of Scope for MVP

- FinOps pack and native-mobile pack. Deferred so the first game pipeline can be real. Revisit when UJ-1 has produced accepted files for the game.
- A second implemented Pack. The hiring artifact is the Engineering record plus the Pack boundary, not a toy domain.
- Batch runs over a folder of unrelated inputs. One character's emotion list is in scope inside FR-5. A general batch iterator is not.
- Sprite sheets, fixed pixel grids, and palette locks, except where the Operator sets them on a Node.
- Retention schedules, encryption at rest, and access control beyond the Operator's machine and VPS. `[ASSUMPTION: Artifacts remain until the Operator deletes them. The process is reachable only by Tai.]`
- Spend caps and automatic fallback across hosted providers. Cost is visible. A cap is not enforced in v1.
- Scanning the game directory to discover Style Exemplars.

## 7. Success Metrics

**Primary**

- **SM-1:** One character in Tai's game has an accepted lore Artifact, an accepted dialogue Artifact, and an accepted Corporate Letter, produced through a Run, judged by Tai as matching the existing letter style, and exported. Validates FR-3, FR-4, FR-6, FR-7, FR-8.
- **SM-2:** That same character has an accepted icon and an accepted portrait for every emotion Tai named, judged by Tai as matching the existing art, and exported from a Run. Validates FR-5, FR-6, FR-7, FR-8.

**Secondary**

- **SM-3:** A Pack that contains no game Nodes can be registered, and the game Pack can be registered, with no change to scheduling, cache keying, or the Run record. The empty Pack ships no domain behavior and is not a second product Pack. Validates FR-12.
- **SM-4:** In a game Run that meets SM-1 and SM-2, at least one Tier runs on a local endpoint, and every OpenRouter call is recorded with its Hosted cost. Validates FR-10.
- **SM-5:** The Engineering record lets a reader follow the steps, the decisions, and the technologies from an empty repository to a Run that meets SM-1 and SM-2. Validates FR-13.

**Counter-metrics (do not optimize)**

- **SM-C1:** Number of Packs implemented. A FinOps or mobile Pack shipped before SM-1 and SM-2 are true does not count as success. Counterbalances SM-3.
- **SM-C2:** Hosted-call share on a Tier configured with a local endpoint. That share should stay at zero. Counterbalances SM-4.
- **SM-C3:** Count of technologies named in the Engineering record. Extra components the game pipeline does not use do not count as success. Counterbalances SM-5.

## 8. Cross-Cutting Quality

- **Integrity.** An Artifact that does not match its checksum is not served as if it did.
- **Durability.** A failed Node does not discard sibling Nodes that completed in the same Run (FR-2).
- **Bounds.** A Critic retries only up to the bound the Operator set, then waits (FR-6).
- **Exact work.** Crop, resize, centering, and background removal are deterministic steps on the Operator's machine when the Operator configures them (FR-5). Models handle wording, depiction, and visual judgment in the Critic.
- **Visibility.** The Operator can tell, per Run, which generative calls stayed on a local endpoint and which went to OpenRouter, and what the hosted calls cost (FR-9, FR-10).
- **Style.** New letters and new images are judged against the Style Exemplars the Operator attached (FR-3, FR-7).
- **Single user.** v1 has no login. Whoever can reach the process is the Operator.

## 9. Constraints and Guardrails

- **Where it runs.** The runner and the deterministic steps run on the local machine. Ubuntu VPS when a worker needs a server. Any other cloud host only for a worker that fits neither.
- **Models.** Each Tier is either a local endpoint or OpenRouter. At least one Tier used by the game pipeline is local. No other hosted provider is in v1.
- **Cost.** Hosted cost is recorded on the Run record. v1 does not block a Run at a budget.
- **Style.** Existing in-game art and letters are the style source. New outputs are for the same game.
- **Safety of outputs.** The product does not send Corporate Letters to real recipients.
- **Privacy.** A call on a local endpoint stays on that endpoint. An OpenRouter call may send the prompt, the World Bible context used for that Node, the Style Exemplars that Node needs, and any image the Node attaches. The Run record must show which route was used.

## 10. Data Handling

- The World Bible, Style Exemplars, generated text, icons, and portraits are the Operator's data, stored with the runner the Operator deployed.
- Artifacts remain until the Operator deletes them. `[ASSUMPTION: there is no retention period and no automatic deletion in v1.]`
- Export copies accepted files to a folder. It does not publish them. The folder layout inside the game is an open decision.
- The Run record stores actions, checksums, and call routing. It does not need to duplicate Artifact bytes.

## 11. Open Questions

1. Which existing files are the Style Exemplars for letters and for art, and which emotions are still missing for the characters Tai will generate? Owner: Tai. Revisit when the first character Graph is assembled. This does not block UX or architecture. The product accepts whatever files and emotion names the Operator supplies.
2. What folder layout should export match for the game as it exists today? Owner: Tai. Revisit before export is implemented. Until then, FR-8 copies accepted Artifacts into a folder the Operator chooses.
3. Which of the three Tiers (text, image, vision) run on a local model, which weights they use, and which stay on OpenRouter? Owner: Tai. Revisit during implementation, and record the choice in the Engineering record. The PRD requires one or more of those Tiers to be local in the game pipeline. It does not name the runtime or the weights.

## 12. Assumptions Index

- §6.2 — Whoever can reach the process is Tai. v1 has no login. Deferred. Owner: Tai. Revisit if a second person must use the process.
- §6.2 and §10 — Artifacts remain until the Operator deletes them. There is no retention period and no automatic deletion. Deferred. Owner: Tai. Revisit if disk use becomes a problem.

Confirmed and no longer tagged: the product name, a single Operator on a browser canvas, Corporate Letters as fiction in the game, one Graph for a character's text and images, one portrait Artifact per named emotion, pixel constraints only when set on a Node, FinOps and native mobile deferred, no second domain Pack, an Operator-written Critic checklist and bound, Style Exemplars taken from art and letters already in the game, OpenRouter plus local models on the text, image, and vision Tiers, the Engineering record at `docs/engineering-record.md`, and export layout deferred.
