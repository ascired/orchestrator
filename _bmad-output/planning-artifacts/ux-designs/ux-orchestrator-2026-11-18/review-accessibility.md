# Accessibility Review — orchestrator

## Overall verdict

The named text pairs meet WCAG 2.2 AA for normal text, including 12px labels and 14px status words: the weakest, ink-muted `#5E6772` on white, is 5.74:1, and white on accent is 6.45:1. Status is a word plus color, so the gate stays perceivable when color is lost. The keyboard floor only tabs the inspector, confirms the focused gate action, and uses Esc to close export and the tier panel, so Tai cannot place Nodes, connect them, or export. Thin.

## Findings

- **critical** Placing Nodes, moving focus among them, opening the inspector, choosing the World Bible version, following an Artifact link, and Start have no keyboard operation. The spine specifies a click to open a Node and Tab only inside the inspector (EXPERIENCE.md Interaction Primitives, UJ-1). *Fix:* Add these canvas controls and Nodes to the tab order, with Enter opening the focused Node, Enter on Start starting the Run, and Enter on an Artifact link reading a text Artifact or opening an image in the inspector.

- **critical** Drag to connect Nodes is in scope and is the only connect gesture, so Tai cannot assemble the Graph from the keyboard and a pointer user must drag (EXPERIENCE.md Interaction Primitives). *Fix:* Add a connect action on the focused Node that lets Tai choose the target and confirm with Enter, with the same sequence available as clicks.

- **critical** Export is the last step of UJ-1, and the only key named for it is Esc, which closes the dialog and returns focus to the canvas. Opening it, choosing a folder, and confirming are unspecified (EXPERIENCE.md Interaction Primitives, Export open). *Fix:* Put Export in the canvas tab order, move focus into the dialog when it opens, and let Tab and Enter choose the folder and activate the confirm control.

- **high** Esc returns focus to the canvas only from export and the tier panel. The inspector, saved graphs, prior runs, and the magnified image have no focus order or Esc return, and a dialog does not say which control is focused when it opens (EXPERIENCE.md Interaction Primitives, Accessibility Floor). *Fix:* When export, the tier panel, saved graphs, or prior runs opens, focus the first control inside it, use Esc to close that surface and return focus to the control that opened it, and use Esc from the inspector to return to the selected Node, with Tab able to move from the canvas into the inspector and back out.

- **high** The magnified image's accessible name is only the emotion. The native-size view and the Style Exemplars beside it have no name that marks artifact versus exemplar, including when several portraits of one character are shown together at the Human Gate (EXPERIENCE.md Accessibility Floor, Image compare). *Fix:* Name every native and magnified portrait with its emotion and the word artifact, name each Style Exemplar as a style exemplar, and keep identity scores and same-person judgments out of those names.

- **high** Status words, token progress, queued explanations, critic miss reasons, and errors change on the canvas while focus may stay in the inspector, and no live region is specified (EXPERIENCE.md State Patterns, Accessibility Floor). *Fix:* Announce status, token progress, queued text, and critic notes in a polite live region, and announce failed, checklist and retry-bound blocks, refused edges, the missing OpenRouter credential, and checksum mismatch in an assertive live region, without moving focus.

- **high** "Run this Node again" is the recovery on the UJ-1 failure path, and Delete sits on the Artifact, but the keyboard contract names inspector fields and gate actions only (EXPERIENCE.md inspector, failed). *Fix:* Include both controls in the inspector tab order and activate them with Enter.

- **medium** Saved graphs and prior runs are opened and their rows activated by pointer only (EXPERIENCE.md saved-graph-row, prior-run-row). *Fix:* Place each list and its rows in the tab order and open the focused row with Enter.

- **medium** The tier panel can be dismissed with Esc. Changing text, image, or vision between local and OpenRouter, and clearing the credential, have no keyboard path (EXPERIENCE.md tier-routes). *Fix:* Tab through the three Tiers and the clear-credential control, and use Enter to change the focused Tier or clear the credential.

- **medium** `{colors.line}` `#D8DEE6` is the 1px boundary of Nodes, rows, and secondary actions (Reject, Edit and rerun, Raise the bound, Save, export confirm) and is not an AA target. It is 1.35:1 on `#FFFFFF` and 1.23:1 on `#F3F4F6`, under the 3:1 non-text minimum. The white sheet on the canvas ground is 1.10:1 (DESIGN.md Colors, Components). *Fix:* Add those line pairs to the AA targets and darken `{colors.line}` until it is at least 3:1 on both `{colors.surface}` and `{colors.surface-raised}`.

- **medium** The 2px ink focus ring is not an AA pair. On `{colors.surface}` it is 15.19:1 and on white it is 16.71:1, so a ring drawn outside the control passes, while ink on accent is 2.59:1, on attention is 2.46:1, and on danger is 2.00:1 (EXPERIENCE.md Accessibility Floor, DESIGN.md Colors). *Fix:* Draw that ring outside the control on the surrounding surface, and require it to clear 3:1 there, including around Start and Accept.

- **medium** Reduced motion says status and token progress update without animation. It does not name the platform reduced-motion preference, or connect, magnify, and dialog motion (EXPERIENCE.md Accessibility Floor). *Fix:* State that the UI follows the platform reduced-motion preference, that status and token progress then update with no animation, and that connecting, magnifying, and opening dialogs do not animate.

- **medium** "Checklist needs an item." and "Retry bound is missing." are canvas sentences with no stated tie to those inspector fields (EXPERIENCE.md Critic blocked). *Fix:* Associate each sentence with the checklist or the retry bound so a keyboard user can tell which input blocked the Run.

- **low** Gate actions use 8px padding and 14px text, about 36px tall, which likely meets the 24×24 CSS pixel minimum, and that minimum is never stated. The native and magnified images are views with no control size (DESIGN.md gate-actions, image-compare). *Fix:* State that Accept, Reject, Edit and rerun, and Raise the bound are at least 24 by 24 CSS pixels, and that any control on the native or magnified image meets the same minimum.

- **low** Interface copy is English by assumption, and the UI never identifies that language (EXPERIENCE.md Voice and Tone). *Fix:* Set the page language to English, and do not add a translation system.
