# UX source extract — Universal AI DAG Orchestrator

**Sources (only):**
- `prd-orchestrator-2026-11-18/prd.md` (cited as **PRD**)
- `prd-orchestrator-2026-11-18/addendum.md` (cited as **Addendum**)

**Operator brief comparison:** § Conflicts with operator brief

---

## Product in one sentence

**PRD §1 Vision:** Universal AI DAG Orchestrator is a visual workspace where one person assembles a hybrid pipeline and runs it until the outputs are good enough to put in a game.

---

## Operator, roles, auth

| Topic | Source fact |
| :--- | :--- |
| **Operator** | **PRD §3 Glossary:** The person who builds a Graph, starts a Run, and accepts or rejects Artifacts. In v1 there is one Operator. |
| **Named user** | **PRD §0 Document Purpose:** PRD is for Tai. **PRD §2.2 Non-Users:** Tai is the only Operator and is both the author of a Graph and the person who accepts its outputs. |
| **Non-users (v1)** | **PRD §2.2:** A second person with a separate approval role; an accountant, mobile lead, or external art director with their own view; paying customer, team, or Pack marketplace. |
| **Auth / login** | **PRD §8 Cross-Cutting Quality — Single user:** v1 has no login. Whoever can reach the process is the Operator. **PRD §5 Non-Goals:** Accounts, roles, and a split between a pipeline author and an approver. **PRD §12 Assumptions Index (§6.2):** Whoever can reach the process is Tai. |
| **Human Gate** | **PRD §3:** The pause where the Operator accepts or rejects an Artifact before it can be exported for the game. **PRD FR-7:** No second role and no timeout that accepts on the Operator's behalf. |

---

## Form factor and surfaces the PRD actually names

Surfaces and UI-adjacent capabilities named in **PRD** product language (not blueprint stack):

| Surface / capability | Citation |
| :--- | :--- |
| **Browser canvas** | **PRD §1 Vision, §6.1 MVP, FR-1:** Graph assembly; live Node status; status and token progress update during Run. **PRD §2.3 UJ-1 Entry state:** Tai is at the canvas on a machine Tai controls. |
| **Node inspector** | **PRD FR-1:** The canvas has a Node inspector. The Operator sets that Node's inputs there, including an emotion list and a retry bound, and views an image Artifact there. |
| **Saved Graphs list** | **PRD FR-1:** The Operator can save a Graph, see the saved Graphs in a list, and open one again. |
| **Reading Artifacts on canvas** | **PRD FR-4:** Each text result is an Artifact the Operator can read in the canvas before the Human Gate. |
| **Presentation beside Style Exemplars** | **PRD FR-4, FR-5, FR-7:** Corporate Letters beside letter Style Exemplars; icons/portraits beside image Style Exemplars; image Artifact at native size and magnified for pixel-level comparison. |
| **Prior Runs of a saved Graph** | **PRD FR-9:** The Operator can list prior Runs of a saved Graph, open one, and see what happened to each Artifact. |
| **Run record (per Run)** | **PRD §3 Run record:** Append-only log of one Run. **PRD FR-9:** Shows Tier of each generative call, local endpoint vs OpenRouter, Hosted cost. |

**Addendum (not PRD requirement unless mirrored in PRD):** **Addendum §1:** Nothing in the addendum is a committed requirement unless `prd.md` already states the capability in product language.

**Addendum §3 (blueprint proposal):** Canvas layer described as React, TypeScript, `@xyflow/react`, Zustand, TailwindCSS with live status over WebSocket or SSE — **proposal, not PRD-named product surface**.

---

## Glossary (UX must mirror verbatim)

### Node statuses (**PRD FR-1**)

idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, failed

**Status semantics (PRD FR-1):**
- A cache hit is shown as **cached**.
- A Critic that is judging an Artifact is shown as **validating**.
- A passed check waiting for the Operator is **waiting for approval**.
- An exhausted Critic is **needs decision**.

### Core product terms (**PRD §3 Glossary**)

Operator, Graph, Node, Pack, Core, World Bible, Style Exemplar, Artifact, Run, Run record, Tier, Hosted cost, Critic, Human Gate, Gateway, Corporate Letter, Engineering record

### Tiers (PRD product language)

**PRD §3 Tier:** v1 has three Tiers: **text**, **image**, and **vision**. The Operator configures each one. The Operator does not add Tier names in v1.

**PRD FR-10:** Each Tier set to either a local endpoint or OpenRouter.

### Text Artifact kinds (**PRD FR-4**)

lore, dialogue, Corporate Letter

### Pack (v1)

**PRD §3, FR-12:** The **game Pack** is the only Pack in v1.

### Addendum blueprint-only tier names (not PRD Tier vocabulary)

**Addendum §3:** Blueprint model tiers in the source are `fast`, `reasoning`, `vision`, and `codegen`. **Addendum §1:** Not a committed requirement unless PRD states it — PRD uses text / image / vision **Tier** routing buckets instead.

### Blueprint game node names (architecture mapping, not PRD UX terms)

**Addendum §5:** e.g. `LoreInjectorNode`, `PromptCompilerNode`, `ImageGeneratorNode`, `PixelProcessorNode`, `VisionCriticNode`, `Core.HumanGate`, `Core.Input` — "Names are source names, not PRD terms."

---

## User journeys

**PRD §2.3:** One Operator, one surface. A single journey is enough.

**Design journey:** **UJ-1** (only journey with full narrative in PRD).

### UJ-1 (full)

**ID + title (**PRD §2.3**):** **UJ-1. Tai accepts one character into the game, in the style the game already has.**

| Beat | PRD text (closely quoted) |
| :--- | :--- |
| **Protagonist + context** | Tai is building a game alone. Some letters and some art are already in the game. This character needs canon text, a voice, a Corporate Letter, an icon, and portraits for several emotions, consistent with the World Bible and with those existing pieces. |
| **Entry state** | The World Bible is already stored. Tai is at the canvas on a machine Tai controls, with the existing letters and images at hand. Text and images for one character can be one Graph. |
| **Path (numbered steps)** | 1) Tai attaches the existing pieces as Style Exemplars. 2) Tai places the text steps and the image steps. 3) Tai names the emotions. 4) Tai sets the retry bound. 5) Tai starts the Run. 6) Tai reads each Artifact and any Critic notes. 7) Tai accepts the ones that belong in the game and rejects the rest. 8) Tai exports the accepted Artifacts to a chosen folder. |
| **Climax** | The folder holds files Tai will use because they fit the existing style, and the Run record shows which versions were accepted. |
| **Resolution** | A later Run with the same inputs returns completed Nodes from cache and does not call a model again for those Nodes. |
| **Edge case / failure path** | An OpenRouter call fails after some Nodes have completed. Those Nodes stay completed. The failed Node retries up to the bound Tai set, then waits for Tai. |

**Other journeys:** None listed in PRD beyond UJ-1.

---

## Critic, checklist, retry bound, approval, export rules

### Critic setup and checklist (**PRD FR-6**)

- Operator writes **at least one checklist item** on the Critic and sets the **retry bound**.
- Critic marks every item **met** or **missed**.
- **Bound:** integer the Operator can change on the Critic; Run uses value set at **start**.
- Critic with **no bound** or **empty checklist** does **not start**; canvas shows what is missing.
- Text checklist: met only when Critic records met; missed when Critic records a written reason. Operator's items for tone, era, letter voice are how those qualities are checked.
- Image checklist: same met/missed rule; Operator can include items for Style Exemplar and composition (how the figure sits in the frame). A miss names the item.
- **Pass:** every checklist item recorded as met. **Fail:** one or more missed.
- On fail: Node may generate again, **up to the bound**, then enters **needs decision** and stops calling the model.

### From needs decision (**PRD FR-6**)

Operator can:
- reject the Artifact,
- change the checklist or the instruction and run that Node again,
- raise the bound and run that Node again.

Operator **cannot accept it for export** from needs decision.

### Waiting for approval and Human Gate (**PRD FR-6, FR-7**)

- A pass enters **waiting for approval**. Export still requires the Human Gate.
- **Human Gate** is only the **waiting-for-approval** state, after a passed checklist.
- **Export requires both** a passed checklist **and** an acceptance (**PRD §4.4 Feature 4.4 description, FR-6, FR-7**).
- Reject: Artifact stays in Run record, ineligible for export; Operator can change instruction and run Node again.
- **Accept** not available from needs decision.
- Accepted Artifacts are the only ones FR-8 will copy out.
- Decision records Operator action, time, Run, Artifact checksum.
- Style match is the Operator's judgment at this gate. The Critic's reason is input to that judgment.

### Export (**PRD FR-8**)

- Export copies **only accepted** Artifacts into chosen folder; stored originals remain.
- Game folder convention **not specified yet**; export copies into folder Operator selected.

---

## Image viewing and portrait "same person" rules

**PRD FR-5:**
- Operator names the emotion list; one portrait Artifact per named emotion, tied to that character.
- Portraits of one character in one Run are **presented together at the Human Gate**.
- Operator judges whether they are **the same person, the same face and costume, with the named emotion as the change**.
- **The product does not claim an automated identity score.**

**PRD FR-5 / FR-7:**
- New icon or portrait **presented beside** image Style Exemplars when attached.
- Image Artifact can be viewed at **its native size and magnified**, so pixel-level comparison with a Style Exemplar is possible.

**PRD FR-5 (deterministic geometry):** Background removal, crop, resize, center — deterministic on Operator's machine; optional pixel-grid size, fixed palette, atlas packing only when set on Node. **Draft versus production quality tiers are not a v1 control.**

---

## Model Tier locality, OpenRouter, cost display

**PRD FR-10:**
- Operator sets each Tier (**text**, **image**, **vision**) to **local endpoint** or **OpenRouter**.
- Local endpoint: calls do not go to OpenRouter; **zero Hosted cost**.
- No local endpoint: OpenRouter; Run record says so and shows **Hosted cost**.
- Operator can clear OpenRouter credential; OpenRouter-assigned Tiers fail with **visible error**; local Tiers still run.

**PRD §3 Hosted cost:** Amount OpenRouter reports (OpenRouter currency) plus token counts when returned. Local call has zero Hosted cost.

**PRD FR-9:** Run record shows Tier of each generative call and whether local or OpenRouter, with Hosted cost.

**PRD §9 Constraints — Cost:** Hosted cost recorded on Run record. v1 does **not** block a Run at a budget. **PRD §6.2:** Spend caps and automatic fallback across hosted providers — cost is visible; cap not enforced in v1.

**PRD FR-2:** Cache hit records zero hosted-model cost for that Node.

**Addendum §2:** OpenRouter for tiers not on local endpoint; local runtime/weights implementation choice in engineering record.

---

## Saved graphs, past runs, export, game folder layout

| Topic | Source |
| :--- | :--- |
| **Save / reopen Graph** | **PRD FR-1:** save Graph, list saved Graphs, open one again. |
| **Past Runs** | **PRD FR-9:** list prior Runs of a saved Graph, open one, see what happened to each Artifact. |
| **Export destination** | **PRD FR-8:** folder Operator chooses on **local machine or the Ubuntu VPS**. |
| **Game folder layout** | **PRD FR-8:** game's folder convention **not specified yet**; `[NOTE FOR PM]` revisit layout with Tai before export implementation. **PRD §5 Non-Goals:** prescribed layout inside game folder deferred. **PRD §10:** folder layout inside game is an **open decision**. |
| **Style Exemplar discovery** | **PRD FR-3:** Operator supplies exemplar files; product does **not** scan the game folder on its own. **PRD §6.2 Out of Scope:** scanning game directory to discover Style Exemplars. |
| **World Bible versions** | **PRD FR-3:** store more than one World Bible version; choose which version a Run uses; Run record names version and Style Exemplars used. |

---

## Explicitly NOT a product screen

| Item | Citation |
| :--- | :--- |
| **Engineering record** | **PRD §3, FR-13:** `docs/engineering-record.md` in the **product repository** — living document for hiring conversation; **not this PRD**; not stored only under `_bmad-output`. **Not described as an in-app screen.** |
| **This PRD and addendum paths** | **PRD §0, FR-13:** PRD vs Engineering record distinction. **Addendum §1:** Hiring-facing writeup is engineering record, **not** addendum file. |
| **Addendum file** | **Addendum §1:** Mechanism/stack notes; not requirement narrative unless PRD already states capability. |
| **Deferred packs UI** | **PRD §5, §6.2:** FinOps pack, native-mobile pack — non-goals / out of MVP scope. |
| **Second role / approver UI** | **PRD §5, §2.2:** non-goals. |
| **Accounts / login** | **PRD §5, §8:** non-goals / no login. |
| **Game-engine importer** | **PRD §5 Non-Goals.** |
| **Real email** | **PRD §5:** Corporate Letters are fiction; no sending real email. |

---

## Open questions or undecided items affecting UX

**PRD §11 Open Questions:**

1. Which existing files are Style Exemplars for letters and art, and which emotions are missing? Owner: Tai. Revisit at first character Graph. Does not block UX. Product accepts whatever files and emotion names Operator supplies.
2. What folder layout should export match for the game as it exists today? Owner: Tai. Revisit before export implementation. Until then, FR-8 copies to Operator-chosen folder.
3. Which of text, image, vision Tiers run locally, which weights, which stay on OpenRouter? Owner: Tai. During implementation; record in Engineering record. PRD requires one or more local in game pipeline; does not name runtime or weights.

**PRD FR-8 note:** Game folder convention not specified; revisit with Tai before export implementation.

**Addendum §4 (architecture, not UX-decided):** How Style Exemplar files reach the model (letter text in prompt vs reference-image on OpenRouter) — neither technique chosen; requirement is Operator attaches files and judges result.

**Addendum §3:** PostgreSQL vs SQLite, Fastify vs Hono — unresolved in blueprint source.

---

## Concern scan (only if stated in sources)

| Topic | Stated? |
| :--- | :--- |
| **Accessibility** | not stated |
| **Motion** | not stated |
| **i18n** | not stated |
| **Dark mode** | not stated |
| **Offline** | not stated |
| **Notifications** | not stated |
| **Density** | not stated |
| **Input modalities** | not stated |

---

## Visual, brand, or UI-system constraints stated in sources

**PRD:** Names **browser canvas**, **Node inspector**, live status on canvas — no design system, color, typography, or brand stated.

**Addendum §3 (blueprint proposal, not PRD requirement):** React, TypeScript, `@xyflow/react`, Zustand, TailwindCSS; live status over WebSocket or SSE.

**Otherwise:** not stated (in PRD product requirements).

---

## Conflicts with operator brief

| Brief claim | Source | Verdict |
| :--- | :--- | :--- |
| One operator Tai, browser canvas, builds graph and accepts outputs | **PRD §2.2, §2.3, FR-1** | Aligns |
| No login, no second role | **PRD §8, §5, FR-7** | Aligns |
| One canvas + Node inspector; emotion list, critic checklist, retry bound, image artifacts in inspector | **PRD FR-1** | Aligns |
| Node status list | **PRD FR-1** | Aligns (exact same nine statuses) |
| Critic: checklist + retry bound; after bound → needs decision (reject, edit/rerun, raise bound); accept for export only after checklist passes at waiting for approval | **PRD FR-6, FR-7** | Aligns |
| Images native + magnified beside Style Exemplars; same person is Operator judgment, no auto score | **PRD FR-5, FR-7** | Aligns |
| Each Tier local or OpenRouter; run shows which + Hosted cost | **PRD FR-9, FR-10** | Aligns (Run **record** shows Tier, route, Hosted cost) |
| Saved graphs and past runs reopen; export to chosen folder; game folder layout undecided | **PRD FR-1, FR-8, FR-9, §11** | Aligns |
| Engineering record `docs/engineering-record.md`, not product screen | **PRD FR-13** | Aligns |
| Journey UJ-1: Tai accepting one character in existing game style | **PRD §2.3** | Aligns |
| Stakes: internal; fast path | Not in PRD/addendum | Brief-only framing; **not a source conflict** |

**Result:** **no conflicts** (brief matches PRD where PRD speaks; brief additions not contradicted by source).

**Glossary note for brief readers:** PRD **Tier** names are **text**, **image**, **vision** — not Addendum blueprint labels `fast`, `reasoning`, `vision`, `codegen`.