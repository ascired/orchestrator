- source_spec: `d:\orchestrator\_bmad-output\implementation-artifacts\spec-1-1-save-and-reopen-a-graph.md`
  summary: The epic 1 context cache no longer restates several spine rules, including unsorted cache inputs, decimal hosted cost, accept-after-reject, and reduced motion.
  evidence: The working copy was already changed before this story's implementation. Those rules are absent from the cache and still live in the architecture spine. Save and reopen does not read the file.
- source_spec: `d:\orchestrator\_bmad-output\implementation-artifacts\spec-1-4-connect-a-legal-edge-and-aim-a-critic.md`
  summary: A touch drag may store an edge and then show a refusal when a later synthetic mouseup repeats the connect.
  evidence: `storeEdge` treats a repeat as a second edge once the microtask clears the dedupe key. Unverified, and it would be medium if true. A touch or pointer sequence that fires `onConnect` and the flow `mouseup` as separate tasks would settle it.
