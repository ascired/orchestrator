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
