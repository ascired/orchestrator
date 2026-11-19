# Spine Pair Review — orchestrator

## Overall verdict

A consumer can build the one journey, the status machine, and the visual tokens from this pair. UJ-1 is a real Key Flow, every named component has both a visual rule and a behavioral rule, and every `{path.to.token}` reference resolves. The pair is not yet a closed contract: five load-bearing behaviors are still ambiguous, so story-dev or architecture will guess on post-reject recovery, portrait and icon cardinality, where a Corporate Letter sits beside its exemplars, whether Style Exemplars fan out to every Node, and whether the Critic is its own Node.

## 1. Flow coverage — adequate

Checked `sources` in both spines against `prd.md` and `addendum.md`. The only user journey is **UJ-1. Tai accepts one character into the game, in the style the game already has.** Requirement names the flows must cover are **FR-1** Author a Graph and start a Run, **FR-2** Resume a Run without repeating finished work, **FR-3** Inject the World Bible and Style Exemplars, **FR-4** Generate lore, dialogue, and Corporate Letters, **FR-5** Generate icons and emotion portraits, **FR-6** Critic with a checklist and a bound the Operator sets, **FR-7** Accept or reject at the Human Gate, **FR-8** Store Artifacts and export the accepted set, **FR-9** Keep the Run record, **FR-10** Route each tier locally or through OpenRouter, **FR-11** Run the game pipeline on the Operator's machines plus OpenRouter, **FR-12** Register a Pack at the boundary, and **FR-13** Keep the Engineering record in the product repository. Addendum blueprint stack names (React, xyflow, Tailwind, Fastify, PostgreSQL, Langfuse, and the rest of addendum §3) are not requirements.

UJ-1 in `EXPERIENCE.md` Key Flows has protagonist Tai, steps 1–8, a climax, a resolution, and a failure path for the PRD edge case (an OpenRouter call fails, completed Nodes stay completed, the failed Node retries up to the bound and waits). FR-1's save, refused edge, and unregistered type, FR-2's cache and isolated retry, FR-3's version choice, FR-6's checklist gate, FR-8's export, FR-9's record, and FR-10's routes are committed in that flow or in the component and state rules it depends on. FR-11's screen-facing part is the chosen folder on this machine or the Ubuntu VPS; moving the runner is not a surface. FR-13 is stated as the repo file `docs/engineering-record.md`, not a screen. Those are not flow misses.

### Findings

- **high** After Reject at waiting for approval, the next state and the rerun are unnamed. FR-7 says Reject leaves the Artifact in the Run record, makes it ineligible for export, and still lets the Operator change the instruction and run that Node again. The Key Flow step 7 and the gate-actions row only attach Edit and rerun and Raise the bound to needs decision (`EXPERIENCE.md` Key Flows, UJ-1 step 7; Component Patterns, gate-actions; State Patterns, waiting for approval). *Fix:* Name the status after Reject, and give that state the instruction edit and rerun FR-7 requires. Keep Accept absent from needs decision.
- **high** FR-5's output counts are not committed. The flow names emotions and shows portraits together, and it never says the Run produces one portrait Artifact per named emotion, tied to that character, or one icon Artifact per instruction (`EXPERIENCE.md` Key Flows, UJ-1 steps 3 and 7; Component Patterns, image-compare). *Fix:* State both counts in the flow and on the inspector, in the PRD's words.
- **medium** A dialogue Artifact is readable on the canvas, and FR-4's presentation against a World Bible tone and era is absent. Corporate Letter comparison is specified; dialogue judgment context is not (`EXPERIENCE.md` Component Patterns, canvas; Key Flows, UJ-1 step 6). *Fix:* Say where the tone and the era are shown beside the dialogue Artifact when the World Bible states them.
- **medium** Opening a stored Artifact from a prior Run is unspecified. FR-8 says the Operator can open any Artifact from a Run. During a Run, Node links open text on the canvas and images in the inspector. A prior Run only leads to "what happened" in the Run record (`EXPERIENCE.md` Component Patterns, run-record and prior-run-row; Information Architecture, Prior runs). *Fix:* Say whether opening a prior Run also opens the Artifact, and on which surface.

## 2. Token completeness — adequate

Checked every frontmatter token and every `{path.to.token}` in `DESIGN.md` prose and in component values, plus the two references in `EXPERIENCE.md`. Colors all have hex: `surface` `#F3F4F6`, `surface-raised` `#FFFFFF`, `ink` `#1B1E23`, `ink-muted` `#5E6772`, `line` `#D8DEE6`, `accent` `#0E6B56`, `accent-foreground` `#FFFFFF`, `attention` `#8A4B08`, `attention-foreground` `#FFFFFF`, `danger` `#8E2A2A`, `danger-foreground` `#FFFFFF`, `local` `#1E4D78`, `hosted` `#5C3D7A`. No dark-mode pair is required until a dark surface is in scope. Typography roles `ui`, `ui-strong`, `label`, and `mono` use the allowed keys. `rounded` (`sm` `md` `lg`) and `spacing` (`1`–`6`, `inspector`, `canvas-gap`) are dimensions. Every component reference (`colors.*`, `typography.*.*`, `spacing.*`, `rounded.*`) resolves. `EXPERIENCE.md` references `{colors.ink}` and `{spacing.inspector}` only; both exist. The stated text pairs (ink, muted, accent, attention, danger, local, and hosted on the named surfaces, and the three foregrounds on their fills) meet WCAG AA for normal text. `{typography.ui}` and the other role-level prose paths resolve to defined objects.

### Findings

- **medium** The elevation pair is outside the contrast target list, and it does not separate. `{colors.surface}` on `{colors.surface-raised}` is about 1.1:1. `{colors.line}` on those surfaces is about 1.2:1 and 1.4:1, under the 3:1 non-text boundary. Depth is defined as that pair plus the 1px line, with no shadow (`DESIGN.md` Colors, the WCAG paragraph; Elevation & Depth). *Fix:* Put the border and the surface pair on the target list and darken `{colors.line}`, or state that the hairline is not the identifier and name what is.
- **low** Single light palette is implicit. Dark mode was an open fast-path concern and is not tagged, and there is no dark token (`DESIGN.md` Colors). *Fix:* One sentence that v1 is light-only.

## 3. Component coverage — adequate

Extracted the component names used in frontmatter, `DESIGN.md` Components, and `EXPERIENCE.md` Component Patterns: `canvas`, `node`, `inspector`, `image-compare`, `gate-actions`, `tier-routes`, `run-record`, `saved-graph-row`, `prior-run-row`, `export-dialog`, `world-bible-picker`. Each has a visual block (fill, border, type, padding, radius) and a behavioral row with real rules, not a one-word description. Start, Save, and the secondary gate actions are specified inside `canvas` and `gate-actions`, including the ink-on-raised treatment that keeps accent for start and accept.

### Findings

- **medium** Delete and "Run this Node again" have behavior and no visual rule. The inspector row places Delete on the Artifact and offers "Run this Node again" from failed. `DESIGN.md` Components never says whether those controls use the secondary ink-and-line treatment or `{colors.danger}` (`EXPERIENCE.md` Component Patterns, inspector; `DESIGN.md` Components, inspector). *Fix:* Name both as the same secondary control as Reject and Save, or state a danger treatment for Delete.

## 4. State coverage — adequate

Walked every Information Architecture surface. Canvas covers empty, cold load, run in progress, critic blocked, all ten status words, edge refused, unregistered Node type, and cached rerun. Network failure is the failed state. Permission-denied does not apply: there is no login, and the list states say no blocked state. Inspector covers before an Artifact, during a Run, image compare, waiting for approval, needs decision, and failed. Saved graphs and prior runs cover empty and load-withheld-until-read. Tier routes covers open, credential missing, and an explicit non-empty tier list. Export covers nothing-accepted (dialog does not open) and open with no separate loading treatment. Run record, reached from prior runs, covers "Not canon-checked." and checksum mismatch. Focus for inspector fields is in the Accessibility Floor.

### Findings

- **high** The Corporate Letter comparison has two surfaces. `DESIGN.md` Components, canvas, reads the letter on the canvas beside its letter Style Exemplars. `EXPERIENCE.md` Component Patterns, inspector, shows that same beside-exemplars view in the inspector. The canvas row in `EXPERIENCE.md` only says the text is readable on the canvas (`DESIGN.md` Components, canvas; `EXPERIENCE.md` Component Patterns, canvas and inspector). *Fix:* Pick one surface, and use that sentence in both spines.
- **medium** List and copy failures have no treatment. Saved graphs and prior runs say the list is withheld until read, and they do not say what appears if the read fails. Export says the dialog opens and copies, and it does not say what appears if the folder write fails (`EXPERIENCE.md` State Patterns, Saved graphs load, Prior runs load, Export open). *Fix:* One visible error for a list that cannot be read, and one for a copy that did not happen, with nothing copied.
- **low** Esc returns focus to "the canvas" without a control (`EXPERIENCE.md` Interaction Primitives). *Fix:* Name the control that receives focus, such as the canvas Start control or the previously selected Node.

## 5. Visual reference coverage — strong

`mockups/` is absent. `wireframes/` is absent. `imports/` exists and is empty. `.working/` holds notes only and is not a mock set. There are no visual files to link, so there are no orphans and no unspecific figure references. Fast path skipped mockups; an absent mock folder is not an orphan. Spines win on conflict is stated once, at the end of `EXPERIENCE.md` Key Flows: "Spines win on conflict with any later mock, wireframe, or import."

### Findings

No findings.

## 6. Bloat & overspecification — adequate

`DESIGN.md` prose carries a short editorial posture (neutral chrome, one green accent, status as a word) and each sentence is tied to a token or a ban. That voice belongs there. `EXPERIENCE.md` stays concrete. Hex and pixel values repeated beside tokens match the shape examples. The Responsive window table earns its place. Hardware defaults (text and vision on OpenRouter, image local, one image at a time on the GPU) are repeated often, and they are a recorded decision for this machine, not decoration.

### Findings

- **medium** The canvas and node rows restate the contract already committed in State Patterns and UJ-1. Those two cells repeat status meanings, the GPU queue, critic start gates, edge refusal, and unregistered types (`EXPERIENCE.md` Component Patterns, canvas and node, compared with State Patterns and Key Flows). *Fix:* Keep each row to what the component does. Leave per-state copy and the failure sentences in State Patterns.

## 7. Inheritance discipline — adequate

Both `sources` lists resolve to `prd.md` and `addendum.md`. The UJ-1 heading matches the PRD heading verbatim. Status strings match FR-1: idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, failed. Glossary terms in use (Operator, Graph, Node, Pack, Core, World Bible, Style Exemplar, Artifact, Run, Run record, Tier, Hosted cost, Critic, Human Gate, Corporate Letter, Engineering record) are not redefined. Gateway is unused, which is not a conflict. The eleven component names match across `DESIGN.md` frontmatter, `DESIGN.md` Components, and `EXPERIENCE.md` Component Patterns. `{colors.ink}` and `{spacing.inspector}` resolve. The tier defaults and the GPU queue match decisions recorded for this UX run; they are not addendum stack names smuggled in as requirements.

### Findings

- **high** Style Exemplar scope does not match FR-3. Both spines attach exemplars on the selected Node. FR-3 says the Operator attaches them and every generative Node in the Run receives them; FR-4 says letter Style Exemplars are attached to the Run (`EXPERIENCE.md` Component Patterns, inspector; `DESIGN.md` Components, inspector; PRD FR-3 and FR-4). *Fix:* State the fan-out in the inspector row: files are attached on the Node, and every generative Node in the Run receives the exemplars that apply, or explicitly narrow FR-3 and tag that override.
- **high** Critic is a Node in the glossary and a field set in the spines. The inspector puts the checklist, the retry bound, and the instruction on the selected Node. Nothing says whether Tai places a Critic Node (`EXPERIENCE.md` Component Patterns, inspector and node; PRD §3 Critic, FR-6). *Fix:* One sentence. Either the Critic is fields on the generative Node and is not placed, or Tai places a Critic Node that owns the checklist and the bound.

## 8. Shape fit — strong

`DESIGN.md` sections are in canonical order: Brand & Style, Colors, Typography, Layout & Spacing, Elevation & Depth, Shapes, Components, Do's and Don'ts. None are dropped. `EXPERIENCE.md` has Foundation, Information Architecture, Voice and Tone, Component Patterns, State Patterns, Interaction Primitives, Accessibility Floor, and Key Flows. Responsive & Platform is present because a window breakpoint is stated (the inspector stacks when the canvas and a 360px inspector cannot sit side by side). Inspiration & Anti-patterns is omitted; the PRD, the addendum, and the memlog name no reference product to lift or reject. No invented section.

### Findings

No findings.

## Mechanical notes

- Both spines are `status: draft`, with `created` and `updated` of 2026-11-18. `DESIGN.md` has `name` and `description`. `EXPERIENCE.md` has `name` and no description, which matches the experience shape examples.
- `sources` paths are repo-relative and both files exist. The same two paths are on both spines.
- `lineHeight` values are bare numbers (`1.45`, `1.3`, `1.4`). `fontWeight` is a quoted string. `letterSpacing: 0.04em` is a string. All are usable CSS.
- No broken `{path.to.token}` reference. No Mermaid.
- Spines-win is one sentence, only in `EXPERIENCE.md`. `DESIGN.md` does not repeat it.
- IA surface labels are title case (`Node inspector`, `Saved graphs`, `Prior runs`, `Tier routes`, `Export`) while component ids are kebab-case (`inspector`, `saved-graph-row`, `prior-run-row`, `tier-routes`, `export-dialog`). The component ids match each other across both files. The surface names are a second vocabulary for the same destinations.
- The focus ring (`{colors.ink}` at 2px) is specified only in `EXPERIENCE.md` Accessibility Floor. `DESIGN.md` has no focus token and no focus rule.
- `imports/` is an empty directory. `mockups/` and `wireframes/` are not present.
