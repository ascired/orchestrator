---
title: 'Save tier routes from the panel'
type: 'bugfix'
created: '2026-11-27'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Tier routes panel has no Save control. Edits stay in the open panel, and closing it drops them. The next open reads the stored rows, so the form looks reset.

**Approach:** A Save control writes every tier the operator set, then closes the panel. Closing with the close control, the backdrop, or Esc writes those same tiers before the panel goes away. A tier left unset is not written and is not deleted. The OpenRouter credential still stores only on Enter and still does not store on Esc. A route the runner refuses keeps the panel open and shows the existing notice.

</frozen-after-approval>

## Implementation Notes

- Save, the close control, the backdrop, and Esc call `persistSetTiers` before the panel closes. A tier whose mode is still unset is skipped, so it is not deleted. The OpenRouter credential is not written on those paths.
- Graphs, Prior runs, and Export also persist open routes before they dismiss the panel. A refused route leaves the panel open and does not switch away.
- `sendTier` returns whether the row was stored. A local concurrency that is not an integer of 1 or more is refused for every set tier before any request. The refusal is shown inside the panel. A successful route write does not clear a canvas notice other than `invalid-route`.
- Overlapping Save or close calls share one in-flight write, and that write reads the drafts at the moment it starts.

## Review Triage Log

- Notice sits under the modal. Verdict: medium. The route refusal is now a `role="alert"` inside the panel, and the canvas copy is hidden while that panel is open.
- Earlier tiers commit before a later one fails. Verdict: medium. A bad local concurrency is refused before any write. A later runner refusal can still leave earlier rows stored, because each tier is its own command. Deferred.
- Overlapping saves use a stale draft and can close after a failure. Verdict: medium. One in-flight write reads the drafts when it starts, and a second Save or close waits for that same result.
- Unset still closes and the stored row remains. Verdict: false. The intent says an unset tier is not written and is not deleted. There is no delete command.
- Save discards a typed OpenRouter key. Verdict: false. The intent says the credential is stored only on Enter, including when the panel closes.
- Closing routes clears an unrelated canvas notice. Verdict: medium. A route write now clears only an `invalid-route` notice. A graph failure stays, covered by the Graphs test.
- Export reads the run before saving, and a thrown read skips the save. Verdict: false for data loss. The panel stays open when the read throws, so the drafts remain for the next close. The write reads the current drafts when it runs.
- Tests only press Save. Verdict: false. The save test also uses the close control, Esc, and the backdrop. Tab now lands on Save, Graphs persists a set tier, and the refusal text is asserted inside the panel.
