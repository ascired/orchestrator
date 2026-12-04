- source_spec: `d:\orchestrator\_bmad-output\implementation-artifacts\spec-1-1-save-and-reopen-a-graph.md`
  summary: The epic 1 context cache no longer restates several spine rules, including unsorted cache inputs, decimal hosted cost, accept-after-reject, and reduced motion.
  evidence: The working copy was already changed before this story's implementation. Those rules are absent from the cache and still live in the architecture spine. Save and reopen does not read the file.
- source_spec: `d:\orchestrator\_bmad-output\implementation-artifacts\spec-1-4-connect-a-legal-edge-and-aim-a-critic.md`
  summary: A touch drag may store an edge and then show a refusal when a later synthetic mouseup repeats the connect.
  evidence: `storeEdge` treats a repeat as a second edge once the microtask clears the dedupe key. Unverified, and it would be medium if true. A touch or pointer sequence that fires `onConnect` and the flow `mouseup` as separate tasks would settle it.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-1-6-route-each-tier-outside-the-graph.md`
  summary: A page on another origin can clear or replace the OpenRouter credential and rewrite a tier route, because a simple POST is handled even when CORS withholds the allow-origin header.
  evidence: The new handlers parse JSON without checking Origin, and clear is a body-less POST. The runner already does this for graph save: the origin test only asserts that a foreign Origin does not get Access-Control-Allow-Origin. This story keeps CORS to GET and POST, so the gate belongs on the shared middleware, with a status this spec does not name.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-1-8-expand-a-split-into-child-executions.md`
  summary: Unsplit idle executions remain absent from the inspector because no initial idle status event is emitted for them.
  evidence: The runner suppressed all non-queued initial events before this story and still does; the split work adds initial idle events only for the explicitly required critic clones.

- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-1-12-accept-or-reject-a-passed-artifact.md`
  summary: Accept accent chrome is asserted via stylesheet source text and class name, not computed styles on the rendered control.
  evidence: Runtime only checks className `decision-accept`; CSS rules are matched with regex on `styles.css`. A class-wired button with cleared accent declarations, or unused rules that still match the regex, would still pass.

- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-1-13-rerun-finished-work-from-cache.md`
  summary: The cross-run cache table has no TTL, size cap, or eviction and grows with every successful write.
  evidence: Spec Never excludes delete-blob cache GC for this story; eviction belongs with Story 1.15 when blob delete drops citing cache rows.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-3-1-record-the-step-the-decision-and-what-it-is-for.md`
  summary: The 2026-11-18 documents list still calls the UX notes a draft and points at the folder, while DESIGN.md and EXPERIENCE.md are both final.
  evidence: Both UX files have `status: final`. The line was already in the record, and this story's frozen approach keeps it.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-3-1-record-the-step-the-decision-and-what-it-is-for.md`
  summary: The record's open-choices sentence does not say the local adapter wire format is still unchosen.
  evidence: The spine defers that format to this file. This story's acceptance list is runtime, weights, and which tier is local, and the frozen approach keeps that sentence.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-save-tier-routes.md`
  summary: A later tier can still be refused after an earlier tier in the same Save was already stored.
  evidence: Save writes text, then image, then vision. A bad local concurrency is refused before any write. A runner refusal of a later tier leaves the earlier rows stored, because each tier is its own command.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: Closing Tier routes stores a typed OpenRouter key, including on Esc, and the tests require that store.
  evidence: `writeSetTiers` sends a non-empty credential draft on Save, close, Esc, backdrop, Graphs, Prior runs, and Export. This was already in the working tree before the exemplar delete.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: A tier save can close over drafts and a credential captured at the start of the request.
  evidence: `writeSetTiers` copies the drafts once and reuses one in-flight promise. A change typed while that request is running is not the payload that gets stored. Pre-existing tier-route work.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: A refused later tier leaves earlier tiers stored, and no test holds a valid tier back when a sibling concurrency is refused.
  evidence: Each tier is its own command. The local pre-check returns before any write, but only a single invalid tier is tested. Pre-existing tier-route work.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: A tier-panel failure other than an invalid route or credential stays on the canvas notice, and a successful Enter clears it.
  evidence: Only `invalid-route` and `invalid-credential` are shown in the dialog. Pre-existing tier-route work.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: Prior runs and Export persist open tier edits, and no test covers those two exits.
  evidence: Both buttons call `persistSetTiers`, and the only covered exit is Graphs. Removing those two calls would still leave the current tests green. Pre-existing tier-route work.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: Some selection paths set the selected node without switching the inspector to the node pane.
  evidence: Start's field error, artifact publish, critic aim, and edge store set `selectedId` only. Pre-existing inspector pane.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: The exemplar pane still uses the selected node's preview filter and still shows that node's gate chrome.
  evidence: Choosing a letter while a non-text node is selected clears previews, and the decision footer is not tied to the pane. Pre-existing inspector pane.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: A selected text or image node no longer shows its style exemplar beside its settings.
  evidence: The style-exemplar block renders only on the exemplar pane. Pre-existing inspector pane.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: The exemplar pane's png image is never asserted.
  evidence: Pane tests check the text `Hold the tone.` A png branch that rendered nothing would still pass. Pre-existing inspector pane.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-fix-deleted-exemplar-reload.md`
  summary: The tier-route spec is marked done while its notes disagree with storing the credential on close.
  evidence: `spec-save-tier-routes.md` says close does not store the credential. The working tree stores a non-empty draft on close. Pre-existing spec file.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-focus-new-node-after-place.md`
  summary: A focused card can still be moved with the arrow keys.
  evidence: Nodes were already draggable and focusable. Place now focuses the new card, so those keys apply immediately. Changing that would alter drag for every focused card.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-focus-new-node-after-place.md`
  summary: The card description may still tell the user that Enter or Space selects it and Delete removes it.
  evidence: Unverified. The installed flow bundle sets aria-roledescription to "node" and points aria-describedby at another element, and that bundle does not contain the Enter, Space, and Delete sentence. Reading the described-by element after Place would prove it. Medium if the sentence is actually announced.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-close-deferred-work.md`
  summary: Enter between a connect mouseup and a later onConnect can clear the dedupe key and then refuse the edge that gesture already stored.
  evidence: Unverified. `onFlowKeyDown` clears `recentConnection` on Enter before `storeEdge`. A pointer sequence that delivers mouseup, then Enter, then `onConnect` as separate tasks would show `edge-refused` for one gesture. Medium if that order happens.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-ui-color-themes.md`
  summary: A throwing localStorage get or set is untested.
  evidence: `readStoredTheme` and `applyTheme` catch storage failures, and every theme test uses working happy-dom storage. Removing the catch would still leave the suite green. Blocked storage is outside the theme matrix.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-ui-color-themes.md`
  summary: The native select popup in dark theme was not opened in Chrome on Windows.
  evidence: Unverified. `[data-theme="dark"]` sets `color-scheme: dark`. Opening a `<select>` in that theme on Chrome for Windows would show whether the popup stays white. Medium if it does.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-openrouter-image-and-provider-errors.md`
  summary: A counted image failure after a successful image does not keep the provider text when the run is reopened.
  evidence: `afterPermit` skips the empty `node-finished` once `latestRef` is set, and `stopForDecision` only puts the text on the live critic event. Reopening that run has no `errorMessage` row. Medium for a later failure after one good image.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-openrouter-image-and-provider-errors.md`
  summary: A 200 response that is not a single PNG still fails as "The model call failed." with no card text.
  evidence: `isPng` and `extractImageRef` throw `bad-result` without an HTTP status prefix, and `providerNote` stores only messages that start with a status code. `output_format: 'png'` is sent. A provider that returns JPEG anyway still shows a bare `failed`.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-game-pixel-inspector-and-resize-order.md`
  summary: Escape and Tab on the remove-background checkbox do not use the inspector field key handler.
  evidence: The checkbox never had `onKeyDown={onFieldKeyDown}`. Other inspector controls use it to return focus to the node on Escape and to move between `.field-control` elements on Tab. Native Tab still reaches the next control.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-export-lineage.md`
  summary: Raise-the-bound still relaunches the judged execution and leaves its followers on the previous finish.
  evidence: On the baseline, `raiseTheBound` sets the target to `queued` and calls `launchTextRun`. This story does not requeue followers there. The frozen text says raise-the-bound does not rerun the judged node, and the existing raise-the-bound test expects the pair to rerun. Medium because a new checksum then fails lineage matching.
- source_spec: `D:\orchestrator\_bmad-output\implementation-artifacts\spec-openrouter-image-endpoint.md`
  summary: A chat image response with an empty `images` array and the picture in `content` would fail before reading `content`.
  evidence: Unverified medium. `extractImageRef` was not changed. It returns null when `message.images` exists and its length is not 1, and it does not then read `message.content`. A captured OpenRouter chat body with that shape would settle it.
