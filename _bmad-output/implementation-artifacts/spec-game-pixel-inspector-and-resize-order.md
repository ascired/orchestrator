---
title: 'Compact the game.pixel inspector and resize before center'
type: 'bugfix'
created: '2026-12-01'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The `game.pixel` inspector stacks the remove-background checkbox under its label and lays paired geometry numbers in one column. The live pipeline also centers before it resizes, so a large source such as 1024×1024 with `resize` and `center` both set to 64×64 is cropped to the canvas instead of scaled and then placed.

**Approach:** Put the checkbox on one row with the label, lay paired geometry inputs in a two-column grid, and emit `resize` before `center` so the form order matches execution: remove-background, crop, resize, center, palette, pixel-grid, atlas. Keep aria-labels and the geometry config contract unchanged.

</frozen-after-approval>

## Implementation Notes

- The worker applies ops in the order it receives. The live order is `resolveGeometryOps` in `apps/runner/src/geometry.ts`. `resize` is now emitted before `center`. The worker was not given a second sort, because `test_ops_run_in_received_order` requires the received list.
- `geometrySettingsSchema` property order stays `center` then `resize`. That order is the config contract the runner and worker tests lock. The inspector sorts `game.pixel` fields with `pixelInspectorOrder` so the form matches execution.
- Paired inputs for crop, resize, center, and atlas use `.field-pair-grid`. Atlas `columns` spans the row. The checkbox drops text-input border, padding, and background so `accent-color` paints a 16px native box in both themes.
- The worker test posts a 1024×1024 image through resize-then-center and center-then-resize, both at 64×64. Only resize-first keeps the corner pixel.

## Review Triage Log

- false — Schema key order still lists center before resize. That order is the config contract and is not the execution order. `resolveGeometryOps` now emits resize first, and the inspector sort is separate on purpose.
- false — An unknown `game.pixel` field could sort ahead of `atlas` if ordered keys were missing from the schema. The shipped schema includes every key in `pixelInspectorOrder`, so unknown keys sort after `atlas`.
- low, patched — The 16px checkbox still inherited text-input border, padding, and the dark-theme background. Those are cleared, including a dark-theme override, and `accent-color` remains.
- false — The worker test uses the same 64×64 canvas for resize and center. That is the reported case. The corner pixel stays red only when resize runs first; center-first loses it.
- false — Extra assertions for palette position, pixel-grid, and a resize/center save were not missing behavior. Input order, the pair grid, and the atlas span are already asserted, and palette has no input until Add.
- false — The pair grid is keyed by geometry field names. No other node schema uses those integer-object keys. Atlas `columns` is first in the locked schema, so the span occupies the first row.
- low, deferred — The checkbox still has no `onFieldKeyDown`. That predates this change. Native Tab still moves to the next control. Escape on that checkbox does not return focus to the node.
