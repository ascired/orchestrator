# Validation Report — orchestrator

- **DESIGN.md:** `_bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/DESIGN.md`
- **EXPERIENCE.md:** `_bmad-output/planning-artifacts/ux-designs/ux-orchestrator-2026-11-18/EXPERIENCE.md`
- **Run at:** 2026-11-18T18:40:00+03:00

## Overall verdict

A consumer can build the one journey, the status machine, and the visual tokens from this pair. UJ-1 is a real Key Flow, every named component has both a visual rule and a behavioral rule, and every `{path.to.token}` reference resolves. The pair is not yet a closed contract: five load-bearing behaviors are still ambiguous, so story-dev or architecture will guess on post-reject recovery, portrait and icon cardinality, where a Corporate Letter sits beside its exemplars, whether Style Exemplars fan out to every Node, and whether the Critic is its own Node.

The accessibility review shifts that picture. Named text pairs meet WCAG 2.2 AA, and status is a word plus color, but the keyboard floor only covers the inspector, the focused gate action, and Esc on export and the tier panel. Tai cannot place Nodes, connect them, or export from the keyboard. The floor is thin.

## Category verdicts

- Flow coverage — adequate
- Token completeness — adequate
- Component coverage — adequate
- State coverage — adequate
- Visual reference coverage — strong
- Bloat & overspecification — adequate
- Inheritance discipline — adequate
- Shape fit — strong
- Accessibility review — thin

## Findings by severity

### Critical (3)

**[Accessibility]** — Canvas has no keyboard operation (EXPERIENCE.md Interaction Primitives, UJ-1)
Placing Nodes, moving focus among them, opening the inspector, choosing the World Bible version, following an Artifact link, and Start have no keyboard operation. The spine specifies a click to open a Node and Tab only inside the inspector.
Fix: Add these canvas controls and Nodes to the tab order, with Enter opening the focused Node, Enter on Start starting the Run, and Enter on an Artifact link reading a text Artifact or opening an image in the inspector.

**[Accessibility]** — Connect is drag-only (EXPERIENCE.md Interaction Primitives)
Drag to connect Nodes is in scope and is the only connect gesture, so Tai cannot assemble the Graph from the keyboard and a pointer user must drag.
Fix: Add a connect action on the focused Node that lets Tai choose the target and confirm with Enter, with the same sequence available as clicks.

**[Accessibility]** — Export has no keyboard path (EXPERIENCE.md Interaction Primitives, Export open)
Export is the last step of UJ-1, and the only key named for it is Esc, which closes the dialog and returns focus to the canvas. Opening it, choosing a folder, and confirming are unspecified.
Fix: Put Export in the canvas tab order, move focus into the dialog when it opens, and let Tab and Enter choose the folder and activate the confirm control.

### High (9)

**[Flow coverage]** — Reject has no next state (EXPERIENCE.md Key Flows, UJ-1 step 7; gate-actions; waiting for approval)
After Reject at waiting for approval, the next state and the rerun are unnamed. FR-7 says Reject leaves the Artifact in the Run record, makes it ineligible for export, and still lets the Operator change the instruction and run that Node again. Edit and rerun and Raise the bound are attached only to needs decision.
Fix: Name the status after Reject, and give that state the instruction edit and rerun FR-7 requires. Keep Accept absent from needs decision.

**[Flow coverage]** — Portrait and icon counts are unstated (EXPERIENCE.md Key Flows, UJ-1 steps 3 and 7; image-compare)
FR-5's output counts are not committed. The flow names emotions and shows portraits together, and it never says the Run produces one portrait Artifact per named emotion, tied to that character, or one icon Artifact per instruction.
Fix: State both counts in the flow and on the inspector, in the PRD's words.

**[State coverage]** — Corporate Letter comparison has two surfaces (DESIGN.md Components, canvas; EXPERIENCE.md canvas and inspector)
DESIGN.md reads the letter on the canvas beside its letter Style Exemplars. EXPERIENCE.md shows that same view in the inspector. The canvas row in EXPERIENCE.md only says the text is readable on the canvas.
Fix: Pick one surface, and use that sentence in both spines.

**[Inheritance discipline]** — Style Exemplars do not fan out (EXPERIENCE.md inspector; DESIGN.md inspector; PRD FR-3 and FR-4)
Both spines attach exemplars on the selected Node. FR-3 says the Operator attaches them and every generative Node in the Run receives them. FR-4 says letter Style Exemplars are attached to the Run.
Fix: State the fan-out in the inspector row, or explicitly narrow FR-3 and tag that override.

**[Inheritance discipline]** — Critic may be a Node or a field set (EXPERIENCE.md inspector and node; PRD §3 Critic, FR-6)
The inspector puts the checklist, the retry bound, and the instruction on the selected Node. Nothing says whether Tai places a Critic Node.
Fix: One sentence. Either the Critic is fields on the generative Node and is not placed, or Tai places a Critic Node that owns the checklist and the bound.

**[Accessibility]** — Focus return is incomplete (EXPERIENCE.md Interaction Primitives, Accessibility Floor)
Esc returns focus to the canvas only from export and the tier panel. The inspector, saved graphs, prior runs, and the magnified image have no focus order or Esc return, and a dialog does not say which control is focused when it opens.
Fix: When export, the tier panel, saved graphs, or prior runs opens, focus the first control inside it. Esc closes that surface and returns focus to the control that opened it. Esc from the inspector returns to the selected Node. Tab moves from the canvas into the inspector and back out.

**[Accessibility]** — Image names omit artifact versus exemplar (EXPERIENCE.md Accessibility Floor, Image compare)
The magnified image's accessible name is only the emotion. The native-size view and the Style Exemplars beside it have no name that marks artifact versus exemplar, including when several portraits of one character are shown together at the Human Gate.
Fix: Name every native and magnified portrait with its emotion and the word artifact, name each Style Exemplar as a style exemplar, and keep identity scores and same-person judgments out of those names.

**[Accessibility]** — Status changes are not announced (EXPERIENCE.md State Patterns, Accessibility Floor)
Status words, token progress, queued explanations, critic miss reasons, and errors change on the canvas while focus may stay in the inspector, and no live region is specified.
Fix: Announce status, token progress, queued text, and critic notes in a polite live region, and announce failed, checklist and retry-bound blocks, refused edges, the missing OpenRouter credential, and checksum mismatch in an assertive live region, without moving focus.

**[Accessibility]** — Recovery controls are outside the keyboard contract (EXPERIENCE.md inspector, failed)
"Run this Node again" is the recovery on the UJ-1 failure path, and Delete sits on the Artifact, but the keyboard contract names inspector fields and gate actions only.
Fix: Include both controls in the inspector tab order and activate them with Enter.

### Medium (12)

**[Flow coverage]** — Dialogue has no World Bible context (EXPERIENCE.md canvas; UJ-1 step 6)
A dialogue Artifact is readable on the canvas, and FR-4's presentation against a World Bible tone and era is absent. Corporate Letter comparison is specified. Dialogue judgment context is not.
Fix: Say where the tone and the era are shown beside the dialogue Artifact when the World Bible states them.

**[Flow coverage]** — A prior Run does not open the Artifact (EXPERIENCE.md run-record, prior-run-row, Prior runs)
Opening a stored Artifact from a prior Run is unspecified. FR-8 says the Operator can open any Artifact from a Run. A prior Run only leads to "what happened" in the Run record.
Fix: Say whether opening a prior Run also opens the Artifact, and on which surface.

**[Token completeness]** — The hairline does not separate surfaces (DESIGN.md Colors, Elevation & Depth)
`{colors.surface}` on `{colors.surface-raised}` is about 1.1:1. `{colors.line}` on those surfaces is about 1.2:1 and 1.4:1, under the 3:1 non-text boundary. Depth is that pair plus the 1px line, with no shadow.
Fix: Put the border and the surface pair on the target list and darken `{colors.line}`, or state that the hairline is not the identifier and name what is.

**[Component coverage]** — Delete and rerun have no visual rule (EXPERIENCE.md inspector; DESIGN.md inspector)
Delete and "Run this Node again" have behavior and no visual rule. DESIGN.md never says whether those controls use the secondary ink-and-line treatment or `{colors.danger}`.
Fix: Name both as the same secondary control as Reject and Save, or state a danger treatment for Delete.

**[State coverage]** — List and copy failures are silent (EXPERIENCE.md Saved graphs load, Prior runs load, Export open)
Saved graphs and prior runs do not say what appears if the read fails. Export does not say what appears if the folder write fails.
Fix: One visible error for a list that cannot be read, and one for a copy that did not happen, with nothing copied.

**[Bloat & overspecification]** — Canvas and node rows repeat the contract (EXPERIENCE.md Component Patterns, canvas and node)
Those two cells repeat status meanings, the GPU queue, critic start gates, edge refusal, and unregistered types that State Patterns and UJ-1 already commit.
Fix: Keep each row to what the component does. Leave per-state copy and the failure sentences in State Patterns.

**[Accessibility]** — Saved graphs and prior runs are pointer-only (EXPERIENCE.md saved-graph-row, prior-run-row)
Saved graphs and prior runs are opened and their rows activated by pointer only.
Fix: Place each list and its rows in the tab order and open the focused row with Enter.

**[Accessibility]** — Tier changes have no keyboard path (EXPERIENCE.md tier-routes)
The tier panel can be dismissed with Esc. Changing text, image, or vision between local and OpenRouter, and clearing the credential, have no keyboard path.
Fix: Tab through the three Tiers and the clear-credential control, and use Enter to change the focused Tier or clear the credential.

**[Accessibility]** — `{colors.line}` misses the 3:1 boundary (DESIGN.md Colors, Components)
`{colors.line}` `#D8DEE6` is the 1px boundary of Nodes, rows, and secondary actions and is not an AA target. It is 1.35:1 on white and 1.23:1 on `#F3F4F6`. The white sheet on the canvas ground is 1.10:1. This is the same hairline the rubric flagged.
Fix: Add those line pairs to the AA targets and darken `{colors.line}` until it is at least 3:1 on both `{colors.surface}` and `{colors.surface-raised}`.

**[Accessibility]** — The focus ring fails on accent fills (EXPERIENCE.md Accessibility Floor, DESIGN.md Colors)
The 2px ink focus ring is 15.19:1 on `{colors.surface}` and 16.71:1 on white, so a ring drawn outside the control passes. Ink on accent is 2.59:1, on attention is 2.46:1, and on danger is 2.00:1.
Fix: Draw that ring outside the control on the surrounding surface, and require it to clear 3:1 there, including around Start and Accept.

**[Accessibility]** — Reduced motion is not the platform preference (EXPERIENCE.md Accessibility Floor)
Reduced motion says status and token progress update without animation. It does not name the platform reduced-motion preference, or connect, magnify, and dialog motion.
Fix: State that the UI follows the platform reduced-motion preference, that status and token progress then update with no animation, and that connecting, magnifying, and opening dialogs do not animate.

**[Accessibility]** — Block messages are not tied to fields (EXPERIENCE.md Critic blocked)
"Checklist needs an item." and "Retry bound is missing." are canvas sentences with no stated tie to those inspector fields.
Fix: Associate each sentence with the checklist or the retry bound so a keyboard user can tell which input blocked the Run.

### Low (4)

**[Token completeness]** — Light-only is implicit (DESIGN.md Colors)
Dark mode was an open fast-path concern and is not tagged, and there is no dark token.
Fix: One sentence that v1 is light-only.

**[State coverage]** — Esc names no receiving control (EXPERIENCE.md Interaction Primitives)
Esc returns focus to "the canvas" without a control.
Fix: Name the control that receives focus, such as the canvas Start control or the previously selected Node.

**[Accessibility]** — Target size is unstated (DESIGN.md gate-actions, image-compare)
Gate actions use 8px padding and 14px text, about 36px tall, which likely meets the 24×24 CSS pixel minimum, and that minimum is never stated. The native and magnified images are views with no control size.
Fix: State that Accept, Reject, Edit and rerun, and Raise the bound are at least 24 by 24 CSS pixels, and that any control on the native or magnified image meets the same minimum.

**[Accessibility]** — The page language is unset (EXPERIENCE.md Voice and Tone)
Interface copy is English by assumption, and the UI never identifies that language.
Fix: Set the page language to English, and do not add a translation system.

## Reviewer files

- `review-rubric.md`
- `review-accessibility.md`
