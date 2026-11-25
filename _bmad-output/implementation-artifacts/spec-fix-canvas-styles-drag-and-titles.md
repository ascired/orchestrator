---
title: 'Fix React Flow canvas styles, drag, and titles'
type: 'bugfix'
created: '2026-11-25'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** New nodes land on top of each other near the origin and cannot be dragged one by one, because the canvas never writes a dragged position back into the graph. The card shows the status word (usually idle) as its only title, so the operator cannot see the node type or which node it is. The React Flow stylesheet is already imported, but the flow pane is sized only by a minimum height, so the pane can fail to fill the canvas.

**Approach:** Keep the `@xyflow/react` stylesheet import. Give the flow container an explicit width and height. Place each new node on a four-column grid offset from the origin, allow dragging, and store the resulting position on the graph node so a rerender does not put it back. On the card, show the type id and a name — `config.kind` when that string is set, otherwise the node id — and keep the status word as its own badge. Leave the instruction line and the status vocabulary as they are.

</frozen-after-approval>

## Implementation Notes

- `apps/web/src/main.tsx` already imports `@xyflow/react/dist/style.css`. Left that import in place.
- `.flow` now has an explicit `width: 100%` and `height: 70vh` as well as `min-height: 480px`. The `.react-flow` pane already fills that box.
- A new node starts at index `nodes.length` on the grid `x: 80 + (index % 4) * 260`, `y: 80 + floor(index / 4) * 140`. If that cell is already occupied, the index advances until the cell is free. Saved positions on an opened graph are left as stored.
- `@xyflow/react` 13.0.2 does not export `applyNodeChanges`. `onNodesChange` receives a `NodeChangeset`, and `changes.applyTo(nodes)` is the helper that runs `applyNodeChanges` (v13 order is nodes, then changes). Only position changes are copied onto `document.nodes` and `documentRef`. Remove and select changes are not written into the graph. `nodesDraggable` is set.
- The card shows `typeId`, then `config.kind` when that string is non-empty, otherwise the node id. The instruction line stays. The status word stays in `.node-status`, styled as a badge.
- Web typecheck passed. `npm test --workspace @orchestrator/web` passed, 78 tests.
- Review: dropped `height: 70vh` so the pane does not stack a second viewport height on the toolbar. The flow keeps `width: 100%`, `flex: 1 1 480px`, and `min-height: 480px`.
- Cards are `width: 240px` with wrapping titles so a node id stays inside the 260px column. A new cell is skipped when an existing node is within 240 by 120, which is inside the grid pitch, so a dragged node blocks the cell it covers.
- The dashed return stroke still starts at `position + {12, 32}`. Retargeting it would need measured card height.

## Review Triage Log

- medium — `.flow { height: 70vh }` stacked on the toolbar and scrolled the page. Patched: explicit width and a 480px flex basis, no second viewport height.
- medium — a full node id is wider than the 260px column, and nothing wrapped it. Patched: card width 240px and overflow wrap. The return stroke still uses `y + 32`; that anchor was already approximate, and aiming it at the handle needs measured height, so it was left.
- false — starting placement at `nodes.length` skips empty earlier cells. That index is the requested grid formula. The nearby overlap is real and was patched with a 240 by 120 box, which does not bridge the 260 by 140 pitch.
- false — shared `kind` values share a title. The card shows `kind` when it is set and the id otherwise, which is the requested title. The empty instruction element stays so a blank instruction is still that line.
- false — position is written on every drag move. This flow is controlled, so React Flow does not keep the move unless the graph stores it. A pointer-drag test in the DOM harness would be a new harness, not a small correction; place and save already check stored positions.
