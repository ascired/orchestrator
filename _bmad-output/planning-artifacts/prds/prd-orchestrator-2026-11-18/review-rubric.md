# PRD Quality Review — Universal AI DAG Orchestrator

## Overall verdict

The scope cut is decisive and usable: one Operator, game outputs first, FinOps and native mobile named as non-goals, a domain-agnostic Core, and counter-metrics that punish extra Packs and unused technologies. Architecture can source the shell from it — Graph, cache, export, routing constraints, Pack boundary — without inventing a second product. It is not safe to slice the quality loop into epics yet: Critic exhaustion and the Human Gate share one status while a passed check is required for export, portrait identity is written as a system result the Operator can only judge by eye, and the critic's check is never defined, all on the §1 thesis "runs it until the outputs are good enough to put in a game."

## Decision-readiness — adequate

Most product choices are stated as choices, with the thing given up named beside them. §1 says "Shipping extra domains now is the wrong way to show that skill." §5 refuses a second demo Pack, a second approver, a second hosted provider, draft-versus-production controls, and real email. §6.2 refuses spend caps ("Cost is visible. A cap is not enforced in v1.") and a game-folder scan. §11's three Open Questions are actually open. Question 1 says the missing exemplar files and emotion names: "This does not block UX or architecture." Export layout is deferred until implementation. Model weights are left to the engineering record, while "one or more local tiers" stays required. The single `[NOTE FOR PM]` on FR-8 is a real deferral, not a checkpoint.

The quality loop is the exception. Two rules in §4.4 do not compose into an action. FR-6 says "After the bound, the Node enters waiting for approval and stops calling the model." The same FR says "A passed check is necessary and not sufficient for export." FR-1 uses one canvas status, "waiting for approval," for that wait. FR-7 then defines the Human Gate as accept or reject, and says "Style match is the Operator's judgment at this gate." A reader cannot tell whether an exhausted Critic may be overridden, sent back with a new instruction, or only rejected. §1's promise that the Operator "runs it until the outputs are good enough to put in a game" has no decision behind the failure path. That is the decision a builder will stall on.

### Findings

- **high** Exhausted Critic and Human Gate are one status (§4.1 FR-1, §4.4 FR-6, §4.4 FR-7) — FR-6 parks a failed check in "waiting for approval" and stops model calls, and also says "A passed check is necessary and not sufficient for export." FR-7's accept action is the only approval defined, and FR-1 has no separate status for the two waits. The Operator's legal moves after the bound (override, edit the instruction, raise the bound, retry that Node, or reject only) are unnamed, so §1's "runs it until the outputs are good enough to put in a game" cannot be implemented. *Fix:* Name the allowed transitions after critic exhaustion and after a Human Gate reject, and give those waits different statuses if they are different decisions. Add a `[NOTE FOR PM]` if override-versus-veto is still Tai's call.

## Substance over theater — strong

The Vision cannot be swapped into a generic orchestrator PRD. §1 binds the product to a hybrid pipeline, deterministic crop and resize on the Operator's machine, a retry limit the Operator sets, a human accept, a chosen folder, the World Bible, style taken from art and letters already in the game, local endpoints plus OpenRouter, and the rule that a failed call must not throw away steps that already succeeded. There is one user, Tai, and UJ-1's context (existing letters and art, one character, several emotions) drives FR-3 through FR-8. Jobs in §2.1 each show up as an FR or as FR-13. §8's quality bars are product-specific — checksum, sibling Nodes kept, Critic bound, deterministic geometry, local-versus-OpenRouter visibility, single user — rather than scalable/secure/reliable boilerplate. The Pack boundary is doing work for the hiring goal, and SM-C1 and SM-C3 exist so that goal cannot be met by shipping extra domains or a catalog of unused tools. The addendum holds the blueprint stack and marks it "proposal, not a requirement," so the PRD does not grow an innovation section to justify React, BullMQ, or Langfuse.

### Findings

None.

## Strategic coherence — strong

The thesis is consistent from §1 through §7: get one character's lore, dialogue, Corporate Letter, icon, and emotion portraits into Tai's game, and prove the Core can take another domain later by the boundary and the engineering record, not by building that domain. Feature order follows that arc (assemble, constrain to canon, generate, check and accept, export and audit, route models, register a Pack, write the record). MVP scope in §6 matches a problem-solving scope with a platform constraint, and addendum §8 records the blueprint's "core, then game, then finance, then mobile" phase order as "a build sketch, not the PRD's scope cut," with the cut being "game outputs first." SM-1 and SM-2 measure accepted, exported, style-matched files, which is the thesis, not activity. SM-4 and SM-5 have counter-metrics (SM-C2 hosted-call share on a local tier must stay at zero; SM-C3 unused technologies do not count).

SM-3 is the soft spot in an otherwise tight chain. It claims Tai "can specify a new domain as a Pack contract that registers," then says "The evidence is the written boundary plus the game Pack." FR-12 already forbids implementing that second Pack in v1. The metric can pass on prose.

### Findings

- **medium** SM-3 is satisfied by a written boundary (§7 SM-3, §4.7 FR-12) — SM-3 says the evidence that a new domain "registers through FR-12 without a change to scheduling, cache, or audit" is "the written boundary plus the game Pack," while FR-12 says "v1 does not implement a second Pack." A review can affirm the thesis without a registration ever running, and a later epic can also "prove" it by shipping the demo Pack that SM-C1 forbids. *Fix:* Make the evidence a stub Pack that registers in a test without edits to scheduling, cache keying, or the audit record, or score only the negative test already in FR-12 (Core behavior does not mention lore, dialogue, Corporate Letters, icons, portraits, or Style Exemplars).

## Done-ness clarity — thin

The shell FRs tell an engineer what done is. FR-1 lists statuses (idle, queued, running, validating, retrying, cached, waiting for approval, completed, failed) and refuses an edge when "the upstream output does not satisfy the downstream input contract." FR-2 requires a cache hit not to call a model, a failed Node to leave siblings completed, and a cache hit to record "zero hosted-model cost." FR-7 requires rejected Artifacts to stay in the record, export to copy only accepted ones, the decision to store Operator, time, Run, and checksum, no timeout accept, and native-size plus magnified image view. FR-8, FR-9, FR-11, FR-12, and FR-13 are similarly checkable, including FR-13's "A technology the running pipeline does not use is absent from the record."

The FRs the thesis depends on are not. FR-5's identity line is an adjective in a testable-consequence block. FR-6 specifies the bound state machine and then leaves the check itself as "can." Nothing states that a Graph survives a refresh, even though UJ-1's resolution and FR-2 assume a later Run of the same inputs, and FR-3 assumes a "World Bible version." FR-10 tells the Operator to set "each generative tier" and to show "the hosted cost" without defining either noun. Story creation will copy the precise bullets and invent the soft ones.

### Findings

- **high** "The same face and costume" is not a test (§4.3 FR-5) — The consequence says "The portraits of one character in one Run read as the same person: the same face and costume, with the named emotion as the change." No observable mechanism is named (shared character Artifact, seed, reference crop). FR-7 already assigns style match to "the Operator's judgment." Copied into acceptance criteria, the sentence becomes an automated test nobody can fail honestly, or a prompt wish. *Fix:* Recast identity as a Human Gate judgment alongside style, or name a checkable mechanism and the fixture that proves the face and costume held while the emotion changed.

- **high** The Critic's check has no oracle (§4.4, §11; addendum §5) — §4.4 says a Critic "judges an Artifact against checks the Operator can read, including the Style Exemplars when they are attached." FR-6 then says the reason "can name the exemplar the Artifact missed" and, for an image, "can name a composition problem." "Can" makes the only concrete checks optional. Text has no pass condition. The addendum records the hole the PRD omits: "The blueprint's critic is visual. A text check against the World Bible is a gap for the architecture pass." §11 does not list it. *Fix:* State who authors the check. Give one verifiable pass and fail for a text Artifact and for an image Artifact. If that rubric is still unknown, move it to §11 and stop describing it as a testable consequence.

- **medium** Persistence is assumed by consequences that never require it (§2.3 UJ-1, §4.1 FR-2, §4.2 FR-3, §4.5 FR-9) — UJ-1 enters with "The World Bible is already stored" and resolves with "A later Run with the same inputs returns completed Nodes from cache and does not call a model again for those Nodes." FR-3 requires the Run record to name "the World Bible version." FR-9 says the Operator can "open a Run." No consequence says a Graph is saved, listed, and reopened, that a World Bible version is pinned and selectable, or that prior Runs are listed. *Fix:* Add those three consequences under FR-1, FR-3, and FR-9, or state in §5 that the canvas is ephemeral and say how a later Run is still possible.

- **medium** "Tier" and "hosted cost" have no units (§3 Gateway, §4.6 FR-10, §11 question 3) — FR-10 says the Operator sets "per generative tier, either a local endpoint or OpenRouter" and that a hosted tier "shows the hosted cost." The Glossary defines Gateway and never defines tier. Open Question 3 correctly leaves weights and which tiers are local to implementation; it does not say whether a tier is a fixed enum or a slot the Operator names. The addendum's `fast` / `reasoning` / `vision` / `codegen` list is explicitly not a requirement. Two stories can invent both models. *Fix:* Glossary-define Tier as the routing bucket, state whether the Operator creates tiers or chooses from a v1 set, and state whether cost is currency, token counts, or both. Keep weights out of the PRD.

## Scope honesty — adequate

§5 and §6.2 do the job a Non-Goals section is for. FinOps, native mobile, a demo Pack, accounts, monetization, real email, a game-engine importer, an unbounded Critic, a second provider, draft and production modes, 3D, stats, biography, animation frames, batch folder runs, retention, encryption at rest, spend caps, and directory scanning are each explicit, and several say why. Assumptions are tagged and collected in §12. Open-item count is low for a chain-top build PRD: three questions, three assumptions, one PM note, each with an owner and a "revisit when." De-scoping is argued in the open (the hiring artifact is the record plus the boundary, not a toy domain).

The miss is presentation, not a hidden Pack. Undecided quality-loop behavior is written as settled consequences (see Decision-readiness and Done-ness) instead of as `[NOTE FOR PM]` or an Open Question. One conditional capability is also half in and half out.

### Findings

- **medium** Palette lock and atlas packing have no FR home (§4.3, §5, §6.2) — §4.3 says "Pixel-grid size, a fixed palette, and atlas packing apply only when the Operator sets them on that Node." §6.2 puts "Sprite sheets, fixed pixel grids, and palette locks" out of scope "except where the Operator sets them on a Node." FR-5's consequences stop at "remove a background, crop, resize, or center the figure." §5 does not list them. A story can treat palette lock and sheet packing as required, optional, or dropped. *Fix:* Add FR-5 consequences for the operator-set cases, or move pixel grid, palette lock, and atlas packing to §5 with no "except."

## Downstream usability — adequate

This PRD is chain-top: §0 says it is "the source for downstream UX, architecture, and epics." IDs are contiguous and unique (UJ-1, FR-1–FR-13, SM-1–SM-5, SM-C1–SM-C3). Cross-references among those IDs resolve. UJ-1 names Tai and carries context inline. Feature sections restate enough to be lifted: each FR has a behavior sentence plus consequences, and Glossary terms (Operator, Graph, Node, Pack, Core, World Bible, Style Exemplar, Artifact, Run, Critic, Human Gate, Gateway, Corporate Letter) are used in the same sense across FRs. SM rows point at the FRs they validate.

Two nouns the routing and audit stories will quote are unstable, and the operator-facing setup outside UJ-1 (assign tiers, clear the credential, move a worker to the VPS) has FRs and no journey. For a single Operator that second gap is tolerable; the noun fork is not.

### Findings

- **medium** Audit record and tier will fork across UX, architecture, and stories (§3, §4.5 FR-9, §4.6, §10) — The Core entry says "the audit log." FR-9 says "Run record." §10 says "The audit record stores actions, checksums, and call routing." The Glossary's Run entry only says "a record of model calls and Human Gate decisions." "Tier" is used in FR-10, SM-4, and §9 and is absent from the Glossary. Extracted sections will not match. *Fix:* Pick one Glossary term for the append-only record and one for Tier, then use those spellings in FR-9, FR-10, SM-4, §8, §9, and §10.

## Shape fit — strong

The product is a single-Operator visual tool that also has to feed UX, architecture, and epics, and to support a hiring conversation. The shape matches. One journey is enough for one surface, and §2.3 says so; the canvas, inspector, magnifier, and Human Gate still have a named protagonist, so the UX is not flattened into a pure capability list. FR-13 is one feature, kept in the product repository and out of the addendum, which matches "the hiring conversation is served by an engineering record" in §1 without turning the PRD into a résumé. The addendum quarantines blueprint mechanisms, deferred-pack rationale, and source contradictions, and states "Nothing here is a committed requirement unless `prd.md` already states the capability in product language." FR-13's "from an empty repo" frames a greenfield build informed by a blueprint, and the addendum keeps source node names out of the Glossary. The document is neither a consumer PRD missing journeys nor a personal script padded with persona sets.

### Findings

None.

## Mechanical notes

- Assumptions Index roundtrip is off by one section. Inline tags are FR-13 (`docs/engineering-record.md`), the combined §6.2 tag ("Artifacts remain until the Operator deletes them. The process is reachable only by Tai."), and §10 ("there is no retention period and no automatic deletion in v1."). §12 lists reachability under "§6.2 and §8," but §8 states "Whoever can reach the process is the Operator" with no `[ASSUMPTION]` tag and says Operator rather than Tai. The §6.2 tag bundles two assumptions. The addendum §7 repeats `[ASSUMPTION: docs/engineering-record.md.]` outside the index.
- Glossary capitalization: the entry is "Engineering record"; the body says "engineering record."
- "Corporate Letter" is stable. UJ-1 also says "in-world letter" for the same output.
- ID continuity is clean: no gaps or duplicates in FR-1–FR-13, UJ-1, SM-1–SM-5, or SM-C1–SM-C3. FR-1, FR-2, FR-9, and FR-11 have no Success Metric row. FR-9 is cited from §8 only. That is coverage, not a broken reference.
- UJ-1 names Tai in the protagonist line and again inside the path. No floating journey.
- Required sections for this chain-top, single-operator tool are present: Vision, user and non-users, one UJ, Glossary, FRs with consequences, Non-Goals, MVP in/out, Success Metrics with counter-metrics, cross-cutting quality, constraints, data handling, Open Questions, Assumptions Index. The addendum is present and labeled non-binding.
