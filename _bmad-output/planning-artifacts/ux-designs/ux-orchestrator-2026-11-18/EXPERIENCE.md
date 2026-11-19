---
name: Universal AI DAG Orchestrator
status: final
sources:
  - _bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md
  - _bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/addendum.md
created: 2026-11-18
updated: 2026-11-18
---

# Universal AI DAG Orchestrator — Experience Spine

## Foundation

One desktop browser surface on a machine Tai controls. Tai is the Operator: Tai builds the Graph and accepts Artifacts. There is one Operator and no second role. There is no login. Whoever can reach the process is Tai. Stakes are internal. The only Pack in v1 is the game Pack.

No named UI kit. DESIGN.md is the visual identity. The page language is English.

[ASSUMPTION] Do not adopt the addendum's React, xyflow, or Tailwind proposal as the experience contract.

The Engineering record is the repo file docs/engineering-record.md. It is not a product screen. Also not screens: login, a second approver, FinOps or native-mobile packs, a game-engine importer, and sending real email. A Corporate Letter is a text Artifact. The product does not send it.

DESIGN.md and EXPERIENCE.md win on conflict with any later mock, wireframe, or import.

## Information Architecture

| Surface | Reached from | Purpose |
|---|---|---|
| Canvas | App open | Build the Graph, including Critic Nodes. Live status, a short delta, and token progress. The dashed return loop is drawn here. |
| Node inspector | Select a Node | A generative Node's instruction and emotion list, or a Critic Node's checklist, retry bound, and targetNodeId. The full side-by-side diff. At waiting for approval and needs decision the sheet is half the screen. |
| Saved graphs | From the canvas | List saved Graphs and open one. |
| Prior runs | From a saved Graph | List prior Runs, open one, and see what happened to each Artifact in the Run record. |
| Tier routes | From the canvas | Three Tiers, text, image, and vision. Each is a local endpoint or OpenRouter. Tai can clear the OpenRouter credential. [ASSUMPTION] This is a panel on the canvas, not a separate settings app. |
| Export | From the canvas after at least one acceptance | Copy accepted Artifacts into a folder Tai chooses on this machine or the Ubuntu VPS. [NOTE FOR UX] The game folder layout is undecided. |

[ASSUMPTION] World Bible version is a single control on the canvas before the Run starts. The Run record names that version.

## Voice and Tone

Microcopy. Brand posture lives in DESIGN.md.

[ASSUMPTION] The interface copy is English, because the PRD glossary is English. Status strings stay the English PRD strings: idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, failed.

The tool voice is short and concrete, with no cheerleading and no emoji.

| Do | Don't |
|---|---|
| "Checklist needs an item." | "Let's add a checklist so we can get started!" |
| "Retry bound is missing." | "Oops, you forgot the retry bound." |
| "OpenRouter credential is missing. Local Tiers are still running." | "Connection failed." |
| "Queued. The GPU is on another image." | "Hang tight while we make art." |
| "Cached. No model call." | "Saved you a call!" |
| "Hosted cost 0." | A budget warning that stops the Run. |
| "Same person is your call." | An identity score, a percent, or "same person: yes." |
| "That output does not match the next input." | A silent refused edge. |
| "That Node type is not registered." | Placing the Node anyway. |
| "Not canon-checked." | Implying a World Bible was used when none was. |
| "Checksum did not match." | Showing the Artifact as the stored original. |
| "Couldn't read the list." | An empty list when the read failed. |
| "Nothing was copied." | A success line after a failed export. |
| "Returned to idle." | A new status word for Reject. |

## Component Patterns

Behavioral rules. Visual specs live in DESIGN.md.

| Component | Use | Behavioral rules |
|---|---|---|
| canvas | App open | Tai places generative Nodes and Critic Nodes. A Critic is its own Node. Tai sets targetNodeId, and the canvas draws the return loop to that Node. The canvas shows the status word and a short delta. The delta is the missed item's written reason, or that the checklist passed. When the World Bible states tone and era, a dialogue delta names them. Choosing an Artifact link keeps that delta on the canvas and opens the side-by-side in the inspector. Tai can save the Graph from here. [ASSUMPTION] Save is not the accent fill. A refused edge is not drawn, and the canvas says "That output does not match the next input." An unregistered Node type is not placed, and the canvas says "That Node type is not registered." v1 does not block a Run at a budget. |
| node | On the canvas | The status word is always one of idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, failed. cached means a cache hit. validating means the Critic is judging. waiting for approval means the checklist passed and Tai has not accepted. needs decision means the Critic exhausted the retry bound. A generative Node holds its instruction and, for portraits, the emotion list. It does not hold the checklist or the retry bound. One portrait Artifact per named emotion, tied to that character. One icon Artifact per instruction. The Critic holds the checklist and the retry bound, and the Critic routes on its own Tier, independently of the target Node. Image generation on the local GPU runs one at a time. Text and vision on OpenRouter run in parallel. A local text or vision Node stays queued while the GPU is generating an image. Post-process runs on the CPU as each image is ready and does not take the GPU queue. On a miss the return loop sends the target Node to generate again, up to the bound, then the Critic shows needs decision and stops calling the model. The bound is the integer set on the Critic at Run start. |
| inspector | A selected Node | A generative Node shows its instruction, its emotion list, and the Style Exemplars it will receive. A Critic Node shows the checklist, the retry bound, and targetNodeId. Tai attaches Style Exemplars for the Run. Every generative Node receives the exemplars that apply. Letter Style Exemplars are attached to the Run. The product does not scan the game folder. The full side-by-side is this sheet. At waiting for approval and at needs decision the sheet is half the screen. Portraits of one character in one Run are presented together there. "Checklist needs an item." is associated with the Critic checklist. "Retry bound is missing." is associated with the Critic retry bound. Tai can delete an Artifact the product is keeping. [ASSUMPTION] Delete sits on that Artifact. A copy already exported is outside this control. From failed, "Run this Node again" runs that Node without discarding the Graph. Completed Nodes stay completed. Delete and "Run this Node again" use the secondary ink-and-line treatment. |
| image-compare | Inspector side-by-side | Native size and magnified, beside Style Exemplars. A Corporate Letter beside its letter Style Exemplars. A dialogue Artifact beside the World Bible tone and era when those are stated. Portraits of one character in one Run are shown together at waiting for approval. Each portrait is named with its emotion and the word artifact. Each Style Exemplar is named "style exemplar". Same person, same face and costume, with the named emotion as the change, is Tai's judgment. The product does not show an automated identity score. The canvas does not show this side-by-side. |
| gate-actions | Inspector, at waiting for approval or needs decision | Accept is available only in waiting for approval. Human Gate is only waiting for approval. An Artifact can be exported only after its checklist has passed and Tai has accepted it. Reject at waiting for approval keeps the Artifact in the Run record, makes it ineligible for export, and removes Accept. That Node then shows idle, and the canvas says "Returned to idle." Tai can change the instruction and run that Node again. At needs decision, the inspector offers Reject, Edit and rerun, and Raise the bound. Edit and rerun changes the Critic checklist or the target Node's instruction, then runs the target again. Raise the bound changes the Critic's integer and runs the target again. Tai cannot accept for export from needs decision. There is no second approver and no timeout that accepts. |
| tier-routes | Panel from the canvas | Tai sets each Tier, text, image, and vision, to a local endpoint or OpenRouter. Intended defaults on this RTX 4060 8GB machine: text OpenRouter, vision OpenRouter, image local. Local text or local vision is optional and only while the GPU is not generating images. Tai can clear the OpenRouter credential. OpenRouter Tiers then fail with a visible error. Local Tiers still run. The Run is not blocked at a budget. |
| run-record | Opened from a prior Run | Shows the Tier of each generative call, local versus OpenRouter, and Hosted cost. Local calls and cache hits show zero Hosted cost: "Hosted cost 0." The record names the World Bible version the Run used and the Style Exemplars used. A Run that used no World Bible says "Not canon-checked." Choosing an Artifact opens it the same way as during a Run: the delta on the canvas, the side-by-side in the inspector. An acceptance or a rejection records the Operator action, the time, the Run, and the Artifact checksum. If a read-back does not match that checksum, the record says "Checksum did not match." and does not present that read as the stored original. |
| saved-graph-row | Saved graphs list | One saved Graph. Enter on the focused row reopens it on the canvas. |
| prior-run-row | Prior runs of a saved Graph | One prior Run. Enter on the focused row opens the Run record. |
| export-dialog | After at least one acceptance | Export copies only accepted Artifacts into a folder Tai chooses on this machine or the Ubuntu VPS. Stored originals remain. Rejected Artifacts and Artifacts in needs decision are ineligible. If the folder write fails, the dialog says "Nothing was copied." and nothing is copied. [NOTE FOR UX] The game folder layout is undecided. |
| world-bible-picker | Canvas, before the Run starts | More than one World Bible version can be stored. Tai chooses which version a Run uses. The Run record names that version. [ASSUMPTION] This is a single control on the canvas. |
| return-loop | Canvas, from a Critic to its target | Drawn when targetNodeId is set. Dashed. Tai does not draw it. On a checklist miss it is the path that sends the target Node to generate again, up to the bound. |

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| Canvas empty | Canvas | The canvas is open and holds no Nodes. Tai can place text steps and image steps. Stored World Bible versions stay available to choose before a Run. |
| Cold load | Canvas | On open, the canvas is the first surface. Saved Graphs and World Bible versions are not treated as absent while they are still being read. No stale Run is shown in their place. |
| Run in progress | Canvas | Each Node shows its status word and token progress. After a Critic has judged, the canvas also shows the delta. Image generation stays one at a time. Post-process does not take that queue. |
| Critic blocked | Canvas and Critic inspector | The Critic does not start. "Checklist needs an item." is associated with the checklist field. "Retry bound is missing." is associated with the retry bound field. |
| idle | Canvas | The Node has not started, or it has returned here after Reject at waiting for approval. The canvas shows the word idle. After that Reject it also says "Returned to idle." |
| queued | Canvas | The Node is waiting. When the GPU is generating another image, an image Node shows the word queued and "Queued. The GPU is on another image." A text or vision Node set to a local endpoint shows the word queued and "Queued. The GPU is generating an image." until that GPU work finishes. |
| running | Canvas | The Node is calling the model. The canvas shows the word running and token progress while tokens are produced. |
| validating | Canvas | The Critic is judging the Artifact. The canvas shows the word validating. Checklist items are not yet met or missed. |
| retrying | Canvas | A checklist item was missed and the Node is generating again, still inside the bound. The canvas shows the word retrying and the written reason for the miss. |
| cached | Canvas | The Node is a cache hit. The canvas shows the word cached, "Cached. No model call.", and "Hosted cost 0." |
| completed | Canvas | The Node has finished. The canvas shows the word completed. The Artifact remains in the Run record. Nodes that have completed stay completed if a later Node fails. |
| failed | Canvas and Node inspector | [ASSUMPTION] When a model call fails, as distinct from a missed checklist item, the Node retries up to the Critic's retry bound, then shows failed and waits for Tai. The canvas and the inspector show a visible error. Completed Nodes stay completed. A missed checklist that exhausts the bound is needs decision, not failed. |
| waiting for approval | Canvas and Node inspector | The checklist passed. The canvas shows the word waiting for approval and the delta "checklist passed". The inspector is half the screen and shows the side-by-side. Accept and Reject are available. Accept is the primary act. Portraits of one character in this Run are shown together. "Same person is your call." |
| needs decision | Canvas and Node inspector | The Critic exhausted the retry bound and has stopped calling the model. The canvas shows the word needs decision and the missed reason as the delta. The inspector is half the screen. It offers Reject, Edit and rerun, and Raise the bound. Accept is absent. |
| Inspector before an Artifact | Node inspector | A generative Node shows its instruction, emotion list, and the Style Exemplars it will receive. A Critic Node shows its checklist, retry bound, and targetNodeId. |
| Inspector during a Run | Node inspector | While the selected Node is running, validating, or retrying, the inspector shows that status word and the token progress. The resting width stays {spacing.inspector} until waiting for approval or needs decision. |
| Image compare | Node inspector | The side-by-side shows the Artifact at native size and magnified, beside its Style Exemplars. Names are the emotion plus the word artifact, and "style exemplar". The product does not show an automated identity score. |
| Edge refused | Canvas | The edge is not drawn. The canvas says "That output does not match the next input." |
| Node type refused | Canvas | The Node is not placed. The canvas says "That Node type is not registered." |
| No World Bible | Run record | The record says "Not canon-checked." Outputs are not presented as canon-checked. |
| Checksum mismatch | Run record | The record says "Checksum did not match." The read is not presented as the stored original. |
| Credential missing | Tier routes | The panel shows "OpenRouter credential is missing. Local Tiers are still running." OpenRouter Tiers fail with that visible error. Local Tiers still run. The three Tiers stay listed. There is no empty Tier list. |
| Tier routes open | Tier routes | Opening the panel shows text, image, and vision and the route set for each. Intended defaults on this machine are text OpenRouter, vision OpenRouter, and image local. [ASSUMPTION] The panel is on the canvas. |
| Export with nothing accepted | Export | [ASSUMPTION] Export does not open. Nothing is copied. |
| Export open | Export | Focus moves to the first control in the dialog. Tai chooses a folder on this machine or the Ubuntu VPS. Only accepted Artifacts are copied. If the write fails, the dialog says "Nothing was copied." and nothing is copied. [NOTE FOR UX] The game folder layout is undecided. |
| Saved graphs empty | Saved graphs | [ASSUMPTION] The list reads "No saved Graphs." Tai returns to the canvas to build one. |
| Saved graphs load | Saved graphs | The list is withheld until it has been read, then shows one saved-graph-row per Graph. Enter on the focused row reopens that Graph on the canvas. |
| Saved graphs unreadable | Saved graphs | The list says "Couldn't read the list." It does not show an empty list. |
| Prior runs empty | Prior runs | [ASSUMPTION] The list reads "No prior Runs." Tai can start a Run from the canvas. |
| Prior runs load | Prior runs | The list is withheld until it has been read, then shows one prior-run-row per Run. Enter on the focused row opens the Run record. Choosing an Artifact there opens the delta on the canvas and the side-by-side in the inspector. |
| Prior runs unreadable | Prior runs | The list says "Couldn't read the list." It does not show an empty list. |
| Cached rerun | Canvas | A later Run with the same inputs shows completed Nodes as cached and does not call a model again for those Nodes. Those Nodes show "Hosted cost 0." |

## Interaction Primitives

[ASSUMPTION] Pointer-first. The same actions are available from the keyboard.

Tab order on the canvas: World Bible control, Start, Save, Export, the Node list in graph order, each Node's Artifact link, then into the inspector when it is open. Enter on a focused Node opens the inspector. Enter on Start starts the Run. Enter on an Artifact link opens the side-by-side and leaves the delta on the canvas. Enter on Save saves the Graph.

Connect: when a Node is focused, Tai can link it to another Node. Tai chooses the target and confirms with Enter. The same sequence is available as clicks. Drag remains available. No library is named. The Critic's return loop is not this gesture. It appears when targetNodeId is set.

Inspector: Tab through fields, Delete, "Run this Node again", and gate actions. Enter activates the focused one. Tab moves back out to the canvas. Esc from the inspector returns focus to the selected Node.

When Export, Tier routes, Saved graphs, or Prior runs opens, focus moves to the first control inside it. Esc closes that surface and returns focus to the control that opened it. In Export, Tab and Enter choose the folder and activate confirm. In Tier routes, Tab reaches text, image, vision, and clear credential. Enter changes the focused Tier or clears the credential. In the lists, Enter opens the focused row.

Banned: a second approver, a timeout that accepts, a budget block, an automated identity score, celebratory motion, and a draft-versus-production quality control.

## Accessibility Floor

Behavioral. Contrast targets live in DESIGN.md. The page language is English.

[ASSUMPTION] WCAG 2.2 AA is the target for the text pairs named in DESIGN.md. The 1px line and the focus ring meet the 3:1 non-text target named there.

Status is the word plus color, so the word remains if color is lost.

A polite live region announces status, token progress, the queued sentence, and critic notes, without moving focus. An assertive live region announces failed, "Checklist needs an item.", "Retry bound is missing.", a refused edge, the missing OpenRouter credential, and "Checksum did not match.", without moving focus.

The focus ring uses {colors.ink} at 2px, drawn outside the control on the surrounding surface, including around Start and Accept.

A native or magnified portrait is named with its emotion and the word artifact. A Style Exemplar is named "style exemplar". Those names do not contain an identity judgment.

The UI follows the platform reduced-motion preference. Status, token progress, connecting, magnifying, and opening a dialog then update with no animation.

Accept, Reject, Edit and rerun, Raise the bound, and any control on a native or magnified image are at least 24 by 24 CSS pixels.

## Responsive & Platform

| Window | Behavior |
|---|---|
| Desktop, the canvas and a 360px inspector fit side by side | [ASSUMPTION] This is the primary window. The resting inspector width is {spacing.inspector}. |
| Waiting for approval, or needs decision | The inspector expands to {spacing.inspector-review}. |
| The window cannot hold the canvas and a 360px inspector side by side | [ASSUMPTION] The inspector stacks under the canvas. The half-screen review width still applies when the stack has room. |
| Phone | There is no phone app and no native mobile surface. |

## Key Flows

### UJ-1. Tai accepts one character into the game, in the style the game already has.

Tai is building a game alone. Some letters and some art are already in the game. This character needs canon text, a voice, a Corporate Letter, an icon, and portraits for several emotions, consistent with the World Bible and with those existing pieces.

Entry: The World Bible is already stored. Tai is at the canvas on a machine Tai controls. Text and images for one character can be one Graph. [ASSUMPTION] Tai chooses the World Bible version with the single control on the canvas before the Run starts.

1. Tai attaches the existing pieces as Style Exemplars. The product does not scan the game folder for those files. Every generative Node in the Run receives the exemplars that apply. Letter Style Exemplars are attached to the Run.
2. Tai places the text steps, the image steps, and a Critic Node for each step that must be checked. Tai sets each Critic's targetNodeId. The dashed return loop appears. Tai does not draw it.
3. Tai names the emotions. The Run produces one portrait Artifact per named emotion, tied to that character, and one icon Artifact per instruction.
4. On each Critic, Tai writes at least one checklist item and sets the retry bound, the integer the Run will use at start.
5. Tai starts the Run. A Critic with an empty checklist or no retry bound does not start, and the message is tied to that field. Otherwise live status and token progress update. If two image Nodes are ready together, the second stays queued, and Tai sees "Queued. The GPU is on another image."
6. Tai reads each Artifact and any Critic notes. The canvas shows the status and the delta. The inspector shows the side-by-side, and at the Human Gate it is half the screen. A missed checklist item has a written reason. When the World Bible states tone and era, the dialogue delta names them.
7. Tai accepts the ones that belong in the game and rejects the rest. Accept is only at waiting for approval, after a passed checklist. Portraits of one character in this Run are shown together there, and same person is Tai's judgment: "Same person is your call." Reject keeps the Artifact in the Run record, makes it ineligible for export, and returns that Node to idle so Tai can change the instruction and run it again. From needs decision Tai can reject the Artifact, change the checklist or the instruction and run the target Node again, or raise the bound and run that Node again. Tai cannot accept for export from needs decision.
8. Tai exports the accepted Artifacts to a chosen folder on this machine or the Ubuntu VPS. [NOTE FOR UX] The game folder layout is undecided.

**Climax:** The folder holds files Tai will use because they fit the existing style, and the Run record shows which versions were accepted. The Run record names the World Bible version and the Style Exemplars used. The routes are text and vision on OpenRouter with Hosted cost, and image local with zero Hosted cost.

**Resolution:** A later Run with the same inputs shows completed Nodes as cached and does not call a model again for those Nodes.

**Failure:** An OpenRouter call fails after some Nodes have completed. Those Nodes stay completed. The failed Node retries up to the bound, then waits for Tai. [ASSUMPTION] The Node shows needs decision if the Critic exhausted the bound, and failed if the call itself failed.
