---
title: 'Focus the new node after Place'
type: 'bugfix'
created: '2026-11-27'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After Place, the new node appears on the canvas and its settings show in the right panel, but the card itself has no focus. Focus stays on Place or the Node type field, so the card does not get the focus ring.

**Approach:** After a successful Place, move focus to that node's card on the canvas. The right panel keeps showing its settings. A blank or unregistered Place does not move focus.

</frozen-after-approval>

## Implementation Notes

- A successful `attemptPlace` records the new id. Focus runs on a timer after the flow node is in the document. Focusing in the same effect that publishes the node loops in the test DOM. The inspector pane stays on the node, which is what already shows the settings.
- Enter in the Node type field uses the same place function, so it focuses the new card too. A blank or unregistered attempt never sets the id.
- The card ring is the existing `.react-flow__node:focus` outline. No new selected-state chrome. Focus uses `preventScroll` and `focusVisible: false`, so the flow does not pan the viewport. A missed lookup clears the request, and a selection that moved on is not focused. The card's accessible name is its type id and title.

## Review Triage Log

- `medium` — a missed card lookup left the focus request set, so a later canvas update could focus the card after the user had moved on. The timer now clears the request before the lookup, and it skips focus when the selection has changed.
- `medium` — keyboard Place could pan the viewport, because the library pans when the card matches `:focus-visible`. Focus now opts out of that match and does not scroll the page. Tab between cards keeps the library pan.
- `medium` — the focused card had no accessible name. The card label is its type id and title.
- `false` — focusing the last card in the document would pass even if it were the wrong card, because the selected card is painted last. The keyboard-edge test requires the first placed card to precede the second while the second is selected, so order stays creation order. The success test also requires the second card to be the selected one.
- `low` — blank and unregistered Place were not checked through `document.activeElement`. Not fixed that way: that read on the refusal screen allocates until the test DOM throws `RangeError: Array buffer allocation failed`. Those tests assert that no card exists.
- `maybe-false` — the card description says Enter or Space selects it and Delete removes it. The installed flow bundle sets `aria-roledescription` to "node" and does not contain that sentence. Reading the described-by element after Place would settle it.
- `low` — arrow keys move a focused card. Pre-existing draggable cards. Deferred. Changing it would alter drag for every focused card.
