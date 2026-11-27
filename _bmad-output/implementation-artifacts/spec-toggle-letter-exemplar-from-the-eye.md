---
title: 'Show or hide a letter exemplar from the eye'
type: 'feature'
created: '2026-11-27'
status: 'done'
route: 'dispatch'
baseline_commit: '2fb6be1bcd9efe8fb3e3ac68ddf54e158be4b1b0'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** In Letter Exemplars, clicking the media-type label opens that file in the inspector, and a second click leaves it open. The row has no eye control.

**Approach:** Each row gets an eye button that shows or hides that file. The media-type label is text, so clicking it does not open the file. Showing uses the existing style-exemplar preview in the inspector.

**Decision:** Hiding keeps the file attached until Remove. A hidden file is still sent on Start. Showing attaches it when it is not already attached. The label keeps today's attached mark: the accent and the choice index, for as long as it stays in the run order.

## Boundaries & Constraints

**Always:** The eye is a toggle on every row in that list, including an image row. Showing a letter switches to the exemplar pane and reveals its text as "style exemplar". Hiding removes that preview and leaves any other shown file in place. A failed read still says "Checksum did not match." and does not show the stored body. The eye sits after the label and before Remove, and its pressed state means the file is shown. The label's accent and choice index mean attached, including while the file is hidden.

**Never:** Do not change Place focus, letter Remove, upload, the runner, or tier routes. Do not add a second viewer in the sidebar. Do not change which media type the current selection is allowed to preview.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Show a letter | Stored text, not attached, eye off | Inspector shows that text as "style exemplar", and the letter joins the run order | N/A |
| Hide a letter | That letter is shown and attached | Its style exemplar is gone; it stays in the run order, and the label stays marked attached | N/A |
| Label click | Any row | The list and the inspector stay as they were | N/A |
| Two files | One letter shown | Showing the other leaves the first shown; hiding one leaves the other | N/A |
| Bad bytes | The read fails | "Checksum did not match." and no stored body | Same copy as today |

</frozen-after-approval>

## Code Map

- `apps/web/src/canvas.tsx` — `chooseExemplar` (`1599`) only appends to `chosen` and sets the exemplar pane. The preview effect (`498–562`) loads `chosen` and draws "style exemplar" at `2852–2871`. Start sends `chosen` (`585`). The row (`2446–2472`) is a `.exemplar-choose` button plus Remove. Keep `chosen` as the run order. Track shown ids separately so a hidden file stays in `chosen`. Do not change `removeExemplar` or `uploadExemplar`.
- `apps/web/src/styles.css` — `.exemplar-choose` (`1151–1168`) is the label button. `.exemplar-list li` (`1141–1149`) is the row. Add the eye there; leave Remove's size alone.
- `apps/web/src/canvas.test.ts` — `exemplarButton` (`1609`) finds `.exemplar-choose`. Choose/remove (`1722`), letter preview (`1878`), checksum (`1916`), no selection (`1937`), and pane switch (`1962`) all click that label to open. Point the open gesture at the eye. Image rows (`5072`, `5231`, `5716`) use the same label to attach a png; give them the eye too.

## Tasks & Acceptance

**Execution:**
- [x] `apps/web/src/canvas.tsx` -- Replace the label button with text and an eye toggle that shows or hides that row's preview without dropping it from the run order -- the label must not open the file
- [x] `apps/web/src/styles.css` -- Draw the eye in the row, after the label and before Remove, and keep the attached accent on the label -- the pressed eye is the shown state
- [x] `apps/web/src/canvas.test.ts` -- Cover show, hide-while-attached, a label click that changes nothing, and the checksum row -- the I/O matrix stays true after the control moves

**Acceptance Criteria:**
- Given a stored letter that is not attached, when its eye is pressed, then the inspector shows that letter, the run order includes it, and the media-type label is not a button.
- Given that letter is shown, when its eye is pressed again, then that preview is gone, the run order still includes it, the label stays marked attached, and any other shown file remains.
- Given a row, when its media-type label is clicked, then the preview and the run order do not change.

## Implementation Notes

- The media-type label is a span. `chosen` stays the run order. `shown` is the separate visibility list, and the preview effect skips a chosen id that is not shown.
- The eye is a 24px button after the label. Its pressed state is visibility. The label's accent and choice index stay while the id remains in `chosen`.
- Remove is unchanged. A later effect drops a shown id once that exemplar leaves the list.

## Spec Change Log

## Review Triage Log

- `low` — `deferred-work.md` lists “After Place, focus the new node” at the earlier entry and again in the entry this change appended. A reader can schedule that follow-up twice.
- `low` — `deferred-work.md` still defers the eye toggle after this change adds the control. The next pass can treat the shipped control as undone.
- `false` — `canvas.test.ts` `the game.text inspector shows text exemplars and hides pngs` still clicks the text eye at the first `exemplarButton(textMediaType)` before the png click. Only the later second text click was removed, because that click now hides the letter. The test passed with one style exemplar reading `Hold the tone.` and both ids in the run order.
- `false` — Hiding does not restore node settings, and an image eye can be pressed while the text-node filter draws nothing. `toggleExemplar` switches the pane only when showing (`canvas.tsx` show branch). The hide row requires the preview to be gone, not a pane change. The preview effect still skips a media type the current selection cannot show, which the spec forbids changing, and the game.text test still expects the png not to be drawn.
- `low` — Every eye’s accessible name is `Show exemplar` (`canvas.tsx` eye button), so two rows are the same button name. The attached mark is the accent and choice index, as the decision required, not an ARIA state on the label.
- `low` — The eye glyph is the same open path in both states, and `.exemplar-eye` has no hover rule. Rejected: pressed is already accent color and a border, which is the specified shown state, and a second glyph or a hover fill is more than a direct correction.
- `low` — No test shows a letter that is already attached. `toggleExemplar` appends to `chosen` only when the id is absent (`canvas.tsx` show branch), and `startGraph` copies `chosen` into `exemplarSha256s`. Dropping that guard would send the id twice and the current eye tests would stay green. Image-only hide and a Start click are the same `chosen` list the order attribute already checks.
- `low` — The Code Map still names `chooseExemplar` and a `.exemplar-choose` button. Rejected: the fix is an edit to this build’s spec.
- `false` — Edge case: the text-exemplar click was not removed before the preview assertion. The remaining `exemplarButton(textMediaType)` click is that assertion’s setup, and the test passed.
- `low` — Verification gap: after hide, no test presses the eye to show the same letter again. The filed demonstration holds: without the `current.includes` guard, `data-exemplar-order` becomes the sha twice while a preview `Map` still draws it once. Disposition weighed: patch the eye test.

## Verification

**Commands:**
- `npm test --workspace @orchestrator/web` -- expected: canvas tests pass, including show, hide, and a label click that does not open the file
