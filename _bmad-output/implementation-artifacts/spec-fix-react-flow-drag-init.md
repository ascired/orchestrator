---
title: 'Fix React Flow drag initialization and edge stability'
type: 'bugfix'
created: '2026-11-25'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Dragging a node warns React Flow #015, edges disappear, and the card changes size. The canvas builds a new node array on every render, so `measured` is lost and React Flow treats the node as uninitialized. Dimension updates are ignored, and the drag writes the graph on every move, which rebuilds those nodes again.

**Approach:** Keep `nodeTypes` and `edgeTypes` stable for the life of the page. Store the React Flow nodes and edges in their own state and apply every node change, including dimensions, so `measured` stays. When the graph's label or status changes, replace `data` on the existing node and leave `measured`, `position`, `dragging`, and `selected` in place. Copy the position into the saved graph only when the drag stops. Lock the card width so the selected and dragging classes do not change its box, and do not write dimension changes into `style.width` or `style.height`.

</frozen-after-approval>

## Implementation Notes

- `nodeTypes` was already module-scoped. `edgeTypes` is an empty stable object beside it. Built-in edges still resolve when the map has no custom type.
- `@xyflow/react` 13.0.2 does not export `applyNodeChanges`. `useNodesState` / `useEdgesState` apply every change with `changes.applyTo(prev)`, which is `applyNodeChanges(nodes, changes)` and includes `dimensions`, so `measured` is stored. Nothing in that handler writes `style.width` or `style.height`.
- Domain updates merge onto the existing flow node (`measured`, `position`, `dragging`, `selected` stay). Reopening a graph adopts that document's positions once, then clears the flag. The saved graph receives positions only from `onNodeDragStop`.
- The card is `width`, `min-width`, and `max-width` 240px with `box-sizing: border-box`. `initialWidth` matches that.
- Web typecheck passed. `npm test --workspace @orchestrator/web` passed, 79 tests, including a merge that keeps `measured` and the in-drag position when the label changes.
- Review: save and rename adopt the returned document so cards follow those coordinates. A position change with `dragging: false` (arrow keys and the end of a drag) is written to the graph without rebuilding the flow nodes. Return strokes read the flow positions. `deleteKeyCode` is null so Backspace cannot drop a card that the graph still has. New cards start with `measured` set, and `initialHeight` is not applied.

## Review Triage Log

- medium — a save or rename replaced the document and left the cards at the previous drag. Patched: those responses are adopted, so the cards take the saved coordinates and keep `measured`.
- medium — arrow-key moves never reached the graph, and return strokes used only the saved coordinates. Patched: a settled position change is written through, and the strokes follow the flow nodes. A live pointer drag is not run by the DOM harness.
- medium — Backspace removed the selected card from the flow state and left the graph unchanged. Patched: `deleteKeyCode` is null. Changes that still arrive, including dimensions, still go through `applyTo`.
- medium — `initialHeight` 64 was applied and then dropped when dimensions arrived. Patched: that hint is gone, and a new card starts with `measured` so error 015 does not fire before the first measurement. Width stays 240px.
- low — the rendered canvas is not dragged in the test harness, so the console warning is not observed there. Rejected: happy-dom does not run React Flow's pointer drag, and the merge test covers the `measured` loss that raises 015.
