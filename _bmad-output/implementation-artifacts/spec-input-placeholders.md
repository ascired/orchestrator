---
title: 'Add placeholders to every text input'
type: 'feature'
created: '2026-11-27'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Every text box in the canvas is blank until the user types. Several of them have no visible label, only an accessible name, so it is not obvious which value belongs in which box.

**Approach:** Put a short English hint in the placeholder of every text input and textarea. Leave selects, checkboxes, and the exemplar file picker unchanged, because a placeholder attribute does not show a hint on those controls. Match the existing English UI copy. Hints describe the expected value; they do not repeat a label that is already on screen when an example or format is clearer.

</frozen-after-approval>

## Implementation Notes

Planning notes for the oneshot. Code Map was omitted by the route gate.

- `apps/web/src/canvas.tsx` is the only UI. Text controls and what to hint:
  - `name-field` (~2039), graph rename: `Graph name`
  - `node-type-field` (~2234): `Type id, for example game.text`
  - `bible-label-field` (~2303): `Version name`
  - `bible-text` (~2311): `Canon text stored with this version`
  - `export-path` (~2560): `Folder on this machine`
  - tier `target` (~2630): local `http://127.0.0.1:11434`; OpenRouter `Model id, for example openai/gpt-4o`; unset `Local URL or OpenRouter model id`. A local target is an absolute http(s) URL; an OpenRouter target is a model id (`spec-1-6`).
  - tier `model` (~2640), local only: `Local model name`
  - tier `concurrency` (~2650), local only: `Jobs at once, 1 or more`
  - OpenRouter credential (~2678), password: `OpenRouter API key`
  - Inspector string/textarea/integer/checklist/string-array/integer-object controls (~2744–2972) are built from `schemaFields` (~3510). Add a placeholder from the field key, not a new schema property.
- Known config keys: `instruction` (what the node should write or draw), `character` (character name), `emotions` (one emotion, for example angry), `palette` (`#rrggbb`), checklist item text (what the critic should check), `bound` (retry limit, 0 or more), `targetNodeId` (id of the node this critic aims at). Geometry integers (`x`, `y`, `width`, `height`, `cellSize`, `columns`, `cellWidth`, `cellHeight`) are pixels or a count; titles fall back to the key because `geometrySettingsSchema` in `packages/contracts/src/graph.ts` has no titles.
- Unknown string fields: a short “Enter …” hint using the field title. Unknown integers: `Whole number`. Unknown string-array rows: `One entry`.
- Do not change `packages/pack-game`, `packages/core`, or `packages/contracts`. Do not change select options, the checkbox, or the exemplar `type="file"` input.
- `apps/web/src/styles.css`: no `::placeholder` rule. Hint text should use `--muted` so it does not look like a typed value. Controls: `.field-control`, `.name-field`, `.node-type-field`, `.bible-label-field`, `.bible-text`.
- Tests live in `apps/web/src/canvas.test.ts`. Assert a few visible placeholders (node type, bible label, export directory, one inspector string, tier target by mode) rather than snapshotting the whole canvas.

Review fixes, still inside the same files:

- Local target hint is `http://127.0.0.1:11434/v1`. `localChatUrl` appends `chat/completions`, and stored local routes use that base.
- Palette hint is `#aabbcc`, which matches `^#[0-9a-f]{6}$`.
- `.field-control` and `::placeholder` set `text-transform: none` so a hint inside `.field-label` stays sentence case.
- An empty checklist or string array shows the same hint in `.field-hint` until a row exists.
- When a credential is already stored, the password placeholder is `Replace the stored key`.
- The node-type hint is `game.text` so it fits the 320px sidebar.

## Review Triage Log

- Local URL omitted `/v1` — medium. `localChatUrl` joins `chat/completions` onto the stored base, and the suite stores `http://127.0.0.1:11434/v1`. Patched. The claim that muted text looks like a filled value is false: that color is the hint style, and the field value stays empty.
- Inspector hints inherit uppercase from `.field-label` — medium. `.field-label` sets `text-transform: uppercase`, and the controls sit inside it. Patched with `text-transform: none` on `.field-control` and `::placeholder`.
- `#rrggbb` fails the palette pattern — medium. `r` and `g` are outside `0-9a-f`, and uppercase from the label would also fail. Patched to `#aabbcc`.
- List hints appear only after Add — medium. `defaultConfig` starts those arrays empty, so there was no control to hold a placeholder. Patched with `.field-hint` while the list is empty.
- A stored OpenRouter key still asks for a key — medium. `credentialDraft` stays empty and the missing-credential sentence is hidden once `credentialPresent` is true. Patched the placeholder to `Replace the stored key`.
- The node-type example is clipped — medium. The sidebar column is 320px and the field is `min-width: 0` beside the label and Place. Patched the hint to `game.text`.
- Tests missed those cases — low. Patched assertions for the local base, `cellWidth`, `cellHeight`, the palette example, the instruction hint, the empty emotion hint, and the stored-key placeholder. The gate textarea calls the same `controlPlaceholder` as the idle textarea.
- A non-string array that is not a critic checklist would still be edited as checklist rows — false as a wrong hint. `schemaFields` already builds that control, and a key other than `checklist` now says `One entry`.
