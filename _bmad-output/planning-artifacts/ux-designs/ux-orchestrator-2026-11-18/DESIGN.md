---
name: Universal AI DAG Orchestrator
description: Browser canvas where one operator builds a model graph and accepts its outputs.
status: final
sources:
  - _bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/prd.md
  - _bmad-output/planning-artifacts/prds/prd-orchestrator-2026-11-18/addendum.md
created: 2026-11-18
updated: 2026-11-18
colors:
  surface: '#F3F4F6'
  surface-raised: '#FFFFFF'
  ink: '#1B1E23'
  ink-muted: '#5E6772'
  line: '#767C88'
  accent: '#0E6B56'
  accent-foreground: '#FFFFFF'
  attention: '#8A4B08'
  attention-foreground: '#FFFFFF'
  danger: '#8E2A2A'
  danger-foreground: '#FFFFFF'
  local: '#1E4D78'
  hosted: '#5C3D7A'
typography:
  ui:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 1.45
  ui-strong:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 1.45
  label:
    fontFamily: IBM Plex Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 1.3
    letterSpacing: 0.04em
  mono:
    fontFamily: IBM Plex Mono
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 1.4
rounded:
  sm: 2px
  md: 4px
  lg: 6px
spacing:
  '1': 4px
  '2': 8px
  '3': 12px
  '4': 16px
  '5': 24px
  '6': 32px
  inspector: 360px
  inspector-review: 50%
  canvas-gap: 12px
components:
  canvas:
    background: '{colors.surface}'
    foreground: '{colors.ink}'
    muted: '{colors.ink-muted}'
    action: '{colors.accent}'
    actionForeground: '{colors.accent-foreground}'
    border: '{colors.line}'
    fontFamily: '{typography.ui.fontFamily}'
    fontSize: '{typography.ui.fontSize}'
    fontWeight: '{typography.ui.fontWeight}'
    lineHeight: '{typography.ui.lineHeight}'
    gap: '{spacing.canvas-gap}'
    padding: '{spacing.4}'
    radius: '{rounded.sm}'
  node:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    muted: '{colors.ink-muted}'
    border: '{colors.line}'
    statusActive: '{colors.accent}'
    statusAttention: '{colors.attention}'
    statusFailed: '{colors.danger}'
    fontFamily: '{typography.ui-strong.fontFamily}'
    fontSize: '{typography.ui-strong.fontSize}'
    fontWeight: '{typography.ui-strong.fontWeight}'
    lineHeight: '{typography.ui-strong.lineHeight}'
    padding: '{spacing.3}'
    radius: '{rounded.md}'
  inspector:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    border: '{colors.line}'
    fontFamily: '{typography.ui.fontFamily}'
    fontSize: '{typography.ui.fontSize}'
    fontWeight: '{typography.ui.fontWeight}'
    lineHeight: '{typography.ui.lineHeight}'
    labelFamily: '{typography.label.fontFamily}'
    labelSize: '{typography.label.fontSize}'
    labelWeight: '{typography.label.fontWeight}'
    labelLineHeight: '{typography.label.lineHeight}'
    labelTracking: '{typography.label.letterSpacing}'
    width: '{spacing.inspector}'
    padding: '{spacing.4}'
    radius: '{rounded.lg}'
  image-compare:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    border: '{colors.line}'
    fontFamily: '{typography.mono.fontFamily}'
    fontSize: '{typography.mono.fontSize}'
    fontWeight: '{typography.mono.fontWeight}'
    lineHeight: '{typography.mono.lineHeight}'
    labelFamily: '{typography.label.fontFamily}'
    labelSize: '{typography.label.fontSize}'
    labelWeight: '{typography.label.fontWeight}'
    labelLineHeight: '{typography.label.lineHeight}'
    labelTracking: '{typography.label.letterSpacing}'
    gap: '{spacing.3}'
    padding: '{spacing.3}'
    radius: '{rounded.md}'
  gate-actions:
    acceptBackground: '{colors.accent}'
    acceptForeground: '{colors.accent-foreground}'
    attention: '{colors.attention}'
    attentionForeground: '{colors.attention-foreground}'
    foreground: '{colors.ink}'
    border: '{colors.line}'
    fontFamily: '{typography.ui-strong.fontFamily}'
    fontSize: '{typography.ui-strong.fontSize}'
    fontWeight: '{typography.ui-strong.fontWeight}'
    lineHeight: '{typography.ui-strong.lineHeight}'
    padding: '{spacing.2}'
    radius: '{rounded.md}'
  tier-routes:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    border: '{colors.line}'
    local: '{colors.local}'
    hosted: '{colors.hosted}'
    fontFamily: '{typography.ui.fontFamily}'
    fontSize: '{typography.ui.fontSize}'
    fontWeight: '{typography.ui.fontWeight}'
    lineHeight: '{typography.ui.lineHeight}'
    labelFamily: '{typography.label.fontFamily}'
    labelSize: '{typography.label.fontSize}'
    labelWeight: '{typography.label.fontWeight}'
    labelLineHeight: '{typography.label.lineHeight}'
    labelTracking: '{typography.label.letterSpacing}'
    padding: '{spacing.4}'
    radius: '{rounded.md}'
  run-record:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    muted: '{colors.ink-muted}'
    border: '{colors.line}'
    fontFamily: '{typography.mono.fontFamily}'
    fontSize: '{typography.mono.fontSize}'
    fontWeight: '{typography.mono.fontWeight}'
    lineHeight: '{typography.mono.lineHeight}'
    padding: '{spacing.4}'
    radius: '{rounded.sm}'
  saved-graph-row:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    border: '{colors.line}'
    fontFamily: '{typography.ui.fontFamily}'
    fontSize: '{typography.ui.fontSize}'
    fontWeight: '{typography.ui.fontWeight}'
    lineHeight: '{typography.ui.lineHeight}'
    padding: '{spacing.3}'
    radius: '{rounded.sm}'
  prior-run-row:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    muted: '{colors.ink-muted}'
    border: '{colors.line}'
    fontFamily: '{typography.ui.fontFamily}'
    fontSize: '{typography.ui.fontSize}'
    fontWeight: '{typography.ui.fontWeight}'
    lineHeight: '{typography.ui.lineHeight}'
    metaFamily: '{typography.mono.fontFamily}'
    metaSize: '{typography.mono.fontSize}'
    metaWeight: '{typography.mono.fontWeight}'
    metaLineHeight: '{typography.mono.lineHeight}'
    padding: '{spacing.3}'
    radius: '{rounded.sm}'
  export-dialog:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    border: '{colors.line}'
    fontFamily: '{typography.ui.fontFamily}'
    fontSize: '{typography.ui.fontSize}'
    fontWeight: '{typography.ui.fontWeight}'
    lineHeight: '{typography.ui.lineHeight}'
    padding: '{spacing.5}'
    radius: '{rounded.lg}'
  world-bible-picker:
    background: '{colors.surface-raised}'
    foreground: '{colors.ink}'
    border: '{colors.line}'
    fontFamily: '{typography.ui.fontFamily}'
    fontSize: '{typography.ui.fontSize}'
    fontWeight: '{typography.ui.fontWeight}'
    lineHeight: '{typography.ui.lineHeight}'
    labelFamily: '{typography.label.fontFamily}'
    labelSize: '{typography.label.fontSize}'
    labelWeight: '{typography.label.fontWeight}'
    labelLineHeight: '{typography.label.lineHeight}'
    labelTracking: '{typography.label.letterSpacing}'
    padding: '{spacing.2}'
    radius: '{rounded.md}'
  return-loop:
    color: '{colors.line}'
    width: 1px
    pattern: dashed
---

## Brand & Style

Universal AI DAG Orchestrator is the browser canvas where one Operator, Tai, builds a Graph and accepts Artifacts. Stakes are internal. There is no login and no second role. The only Pack in v1 is the game Pack.

[ASSUMPTION] Every visual choice is an assumption because Tai has not chosen a brand.

[ASSUMPTION] The posture is a dense desktop tool. Neutral gray keeps pixel-art color in the Artifacts, not in the chrome. One green accent is used for the primary act, start and accept. Attention brown is used only when Tai must act, at waiting for approval and needs decision. Local and hosted are route colors, used only on the route label. There are no gradients, no decorative illustration, and no second brand.

[ASSUMPTION] No named UI kit. This file is the visual identity.

## Colors

[ASSUMPTION] The palette is neutral so the Artifacts carry the color.

- **{colors.surface}** (`#F3F4F6`) is the canvas ground.
- **{colors.surface-raised}** (`#FFFFFF`) is the Node, the inspector, rows, and dialogs.
- **{colors.ink}** (`#1B1E23`) is primary text. idle, completed, and cached use it.
- **{colors.ink-muted}** (`#5E6772`) is secondary text. queued uses it.
- **{colors.line}** (`#767C88`) is the 1px border. It is the edge of a Node, a row, a secondary action, and the dashed return loop. It is not a shadow. v1 is light-only. There is no dark palette.
- **{colors.accent}** (`#0E6B56`) with **{colors.accent-foreground}** (`#FFFFFF`) is the primary act: start and accept. [ASSUMPTION] Accent as a fill is only start and accept. The status words running, validating, and retrying use {colors.accent} as text on {colors.surface-raised}, with no accent fill behind the word.
- **{colors.attention}** (`#8A4B08`) with **{colors.attention-foreground}** (`#FFFFFF`) is only for when Tai must act. [ASSUMPTION] The statuses waiting for approval and needs decision use {colors.attention} as the status word on {colors.surface-raised}. The word is not a dot, and the Artifact is not sitting on an attention fill.
- **{colors.danger}** (`#8E2A2A`) with **{colors.danger-foreground}** (`#FFFFFF`) marks failed. [ASSUMPTION] The status word failed is {colors.danger} text on {colors.surface-raised}. A danger fill, if one is drawn, uses {colors.danger-foreground} on {colors.danger}.
- **{colors.local}** (`#1E4D78`) and **{colors.hosted}** (`#5C3D7A`) are route labels only. [ASSUMPTION] A local endpoint's route label uses {colors.local}. An OpenRouter route label uses {colors.hosted}. Neither color is used on a Node, an Artifact, or a gate action.

[ASSUMPTION] Text pairs that must meet WCAG AA are {colors.ink} on {colors.surface}, {colors.accent-foreground} on {colors.accent}, {colors.attention-foreground} on {colors.attention}, {colors.danger-foreground} on {colors.danger}, and the status and route words drawn as text on {colors.surface-raised}: {colors.ink}, {colors.ink-muted}, {colors.accent}, {colors.attention}, {colors.danger}, {colors.local}, and {colors.hosted}. The 1px {colors.line} on {colors.surface} and on {colors.surface-raised} must clear 3:1. The focus ring is {colors.ink} at 2px, drawn outside the control on the surrounding surface, and that ring must clear 3:1 there, including around Start and Accept. The tonal step from {colors.surface} to {colors.surface-raised} is not the boundary.

## Typography

[ASSUMPTION] UI text is IBM Plex Sans. Figures in the Run record, token progress, and native image size are IBM Plex Mono.

- **{typography.ui}** is the canvas, the inspector fields, and rows. IBM Plex Sans, 14px, weight 400, line height 1.45.
- **{typography.ui-strong}** is the status word and gate actions. IBM Plex Sans, 14px, weight 600, line height 1.45.
- **{typography.label}** is field labels, the emotion name, and Tier names. IBM Plex Sans, 12px, weight 600, line height 1.3, letter spacing 0.04em.
- **{typography.mono}** is token progress, Hosted cost, and the route line in the Run record. IBM Plex Mono, 13px, weight 400, line height 1.4.

Status strings stay the English words idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, and failed.

## Layout & Spacing

The scale is {spacing.1} (4px), {spacing.2} (8px), {spacing.3} (12px), {spacing.4} (16px), {spacing.5} (24px), and {spacing.6} (32px). Related controls use {spacing.2} or {spacing.3}. The inspector padding is {spacing.4}. A dialog padding is {spacing.5}.

[ASSUMPTION] Desktop browser is the primary window. The canvas and a 360px inspector sit side by side. The resting inspector width is {spacing.inspector}. At waiting for approval and at needs decision the inspector expands to {spacing.inspector-review}. The gap is {spacing.canvas-gap}. When the window cannot hold the canvas and a 360px inspector side by side, the inspector stacks under the canvas. There is no phone app.

## Elevation & Depth

[ASSUMPTION] Elevation is flat. The inspector and dialogs are {colors.surface-raised} with a 1px {colors.line} border. No drop shadow.

The 1px {colors.line} is what separates a sheet from the ground. The tonal step from {colors.surface} to {colors.surface-raised} is not that separator. Hierarchy also comes from {typography.ui-strong} and from the status word.

## Shapes

[ASSUMPTION] Corners are 2 / 4 / 6. {rounded.sm} (2px) is the canvas inset, the Run record, and list rows. {rounded.md} (4px) is the Node, gate actions, Tier routes, image compare, and the World Bible control. {rounded.lg} (6px) is the inspector and the export dialog.

[ASSUMPTION] Status is a word, not a dot. There is no pill and no status circle.

## Components

**canvas** — Ground {colors.surface}, text {colors.ink} in {typography.ui}, gap {spacing.canvas-gap}, padding {spacing.4}, corners {rounded.sm}. Each Node shows its status word and a short delta in {typography.ui}. The delta is the missed checklist reason, or that the checklist passed. When the World Bible states tone and era, a dialogue delta names them. The full side-by-side is not drawn here. [ASSUMPTION] Token progress and an Artifact link sit on the Node in {typography.mono} and {colors.ink-muted}. Start is the primary act: {colors.accent} fill, {colors.accent-foreground} text, corners {rounded.md}, at least 24 by 24 CSS pixels. [ASSUMPTION] Save uses {colors.ink} on {colors.surface-raised} with a {colors.line} border, not the accent fill. The return loop is return-loop.

**node** — Sheet {colors.surface-raised}, 1px {colors.line} border, padding {spacing.3}, corners {rounded.md}. The status word is {typography.ui-strong} and is always one of these strings: idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, failed. [ASSUMPTION] Color is secondary to the word. idle, completed, and cached are {colors.ink} on {colors.surface-raised} with a {colors.line} border. queued is {colors.ink-muted}. running, validating, and retrying are {colors.accent} text on {colors.surface-raised}. waiting for approval and needs decision are {colors.attention} text on {colors.surface-raised}. failed is {colors.danger} text on {colors.surface-raised}.

**inspector** — [ASSUMPTION] The resting sheet is {colors.surface-raised} with a 1px {colors.line} border, width {spacing.inspector}, padding {spacing.4}, and corners {rounded.lg}. At waiting for approval and at needs decision the width is {spacing.inspector-review}. [ASSUMPTION] Fields use {typography.ui}. Labels use {typography.label}. A generative Node shows its instruction and emotion list. A Critic Node shows its checklist, retry bound, and targetNodeId. The full side-by-side lives in this sheet. Delete and "Run this Node again" use {colors.ink} on {colors.surface-raised} with a 1px {colors.line} border, the same secondary treatment as Save. Both are at least 24 by 24 CSS pixels.

**image-compare** — The inspector's side-by-side. The image Artifact at native size, and the same Artifact magnified, beside its Style Exemplars. A Corporate Letter sits beside its letter Style Exemplars. A dialogue Artifact sits beside the World Bible tone and era when those are stated. [ASSUMPTION] The views sit on {colors.surface-raised} with a 1px {colors.line} border, gap {spacing.3}, padding {spacing.3}, corners {rounded.md}. The artifact label is {typography.label} and reads as the emotion name followed by the word artifact. A Style Exemplar label reads "style exemplar". Native size is {typography.mono}. Any control on these views is at least 24 by 24 CSS pixels. Chrome around the pixels stays {colors.surface-raised} and {colors.ink}.

**gate-actions** — Accept is available only at waiting for approval: {colors.accent} fill, {colors.accent-foreground} text, {typography.ui-strong}, padding {spacing.2}, corners {rounded.md}. Accept, Reject, Edit and rerun, and Raise the bound are each at least 24 by 24 CSS pixels. Reject is beside Accept in that state. At needs decision, the cluster offers Reject, Edit and rerun, and Raise the bound. Accept is absent there. [ASSUMPTION] Reject, Edit and rerun, and Raise the bound use {colors.ink} on {colors.surface-raised} with a 1px {colors.line} border. [ASSUMPTION] When Tai must act, that cluster uses a 1px {colors.attention} border. Those three actions do not use an accent fill or an attention fill. The focus ring is drawn outside the accent fill, on the surrounding surface.

**tier-routes** — Sheet {colors.surface-raised}, 1px {colors.line} border, padding {spacing.4}, corners {rounded.md}, body {typography.ui}, Tier names in {typography.label}. Three Tiers: text, image, vision. [ASSUMPTION] The route word local uses {colors.local}. The route word OpenRouter uses {colors.hosted}. Those two colors appear on the route label only.

**run-record** — [ASSUMPTION] The sheet is {colors.surface-raised} with a 1px {colors.line} border, padding {spacing.4}, corners {rounded.sm}, and text {typography.mono} in {colors.ink}. [ASSUMPTION] Secondary lines use {colors.ink-muted}. The record shows the Tier of each generative call, local versus OpenRouter, and Hosted cost.

**saved-graph-row** — [ASSUMPTION] The row is {colors.surface-raised} with a 1px {colors.line} border, padding {spacing.3}, corners {rounded.sm}, and text {typography.ui} in {colors.ink}. One row is one saved Graph.

**prior-run-row** — [ASSUMPTION] The row uses the saved-graph-row sheet and border, padding {spacing.3}, corners {rounded.sm}, the title in {typography.ui}, and the Run's route and Hosted cost in {typography.mono} and {colors.ink-muted}. One row is one prior Run of that saved Graph.

**export-dialog** — {colors.surface-raised}, 1px {colors.line} border, padding {spacing.5}, corners {rounded.lg}, text {typography.ui} in {colors.ink}. [ASSUMPTION] The confirm control is {colors.ink} on {colors.surface-raised} with a {colors.line} border, because accent is reserved for start and accept. No drop shadow.

**world-bible-picker** — {colors.surface-raised}, 1px {colors.line} border, padding {spacing.2}, corners {rounded.md}. The label is {typography.label}. The version name is {typography.ui} in {colors.ink}. [ASSUMPTION] It is a single control on the canvas.

**return-loop** — A 1px dashed stroke in {colors.line} from the Critic Node to the Node named by targetNodeId. It is not a solid edge. Tai does not draw it. The canvas draws it when targetNodeId is set.

## Do's and Don'ts

| Do | Don't |
|---|---|
| Show status as the words idle, queued, running, validating, retrying, cached, waiting for approval, needs decision, completed, failed | Replace a status word with a dot, an icon, or a different word |
| Keep chrome on {colors.surface} and {colors.surface-raised} | Put Artifact color into the chrome |
| Use {colors.accent} only for the primary act, start and accept | Use accent for a route, a cost, or decoration |
| Use {colors.attention} only when Tai must act: waiting for approval, needs decision | Use attention on a running Node or on Hosted cost |
| Leave same-person judgment to Tai | Show an automated identity score |
| Offer Accept only at waiting for approval | Accept from needs decision |
| Show status and a short delta on the canvas, and the side-by-side in the inspector | Draw the full exemplar comparison on the canvas |
| Draw the Critic's return loop as a dash when targetNodeId is set | Ask Tai to draw the retry edge |
| Keep the Engineering record out of the product. It is the repo file docs/engineering-record.md | Add a login screen, an Engineering record screen, or model-file chrome |
