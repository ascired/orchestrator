---
title: 'Connect critic nodes on the canvas'
type: 'bugfix'
created: '2026-11-26'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Critic nodes render no connection handle, so a drag, a click, or Enter on the canvas cannot point them at another node. The only aim path is typing that node's id into the inspector.

**Approach:** A critic still declares no ports and still stores its aim as `targetNodeId`. The canvas gives it one source handle. The same connect gestures that store a data edge set that aim instead, and the existing dashed return stroke appears. An illegal aim keeps the previous target, shows the existing critic refusal, and is not stored as an edge.

</frozen-after-approval>

## Implementation Notes

- A critic still has an empty `ports` array. The canvas sets `CardData.aim` from `targetMediaType !== null` and renders one source handle with id `aim`. `sameCardData` compares `aim`, so the handle appears after the type list loads.
- Drag release uses the node under the pointer, including its body or output handle, because a critic usually sits beside its target and the near dot is the output. Clicking the aim handle and then another node, or Enter while that critic is selected, calls the same `aimCritic` path. That path writes `targetNodeId` through `refusedCriticTarget` and does not append an edge.
- React Flow's document `mouseup` can also call `onConnect` after the flow handler, and a neighbor's input can sit inside the 20px connection radius. `gestureAimed` makes the node under the pointer win and skips that second aim. A touch drag still uses `onConnect`, because the flow element does not listen for `touchend`.
- A successful aim selects the target, matching a stored data edge. The inspector field still clears or replaces `targetNodeId`.

## Review Triage Log

- medium — a drag could aim twice, and the second call could retarget a neighbor or show a refusal after a successful aim. `onFlowMouseUp` runs before React Flow's document `mouseup`, which calls `onConnect` when a target handle is inside `connectionRadius` 20. Patched: `gestureAimed` ignores that second call.
- low — an armed critic has no Escape, and a later card click still aims. Rejected: data-edge arms have the same gap, and a card click is the aim gesture.
- false — selecting the target hides the critic field. `storeEdge` selects the target too; the field remains on the critic when it is selected again.
- false — body and source-handle drops go beyond a data-edge's target handle. That is the aim gesture recorded above. `core.critic-vision` uses the same `targetMediaType` path, so it was not given a separate test.
