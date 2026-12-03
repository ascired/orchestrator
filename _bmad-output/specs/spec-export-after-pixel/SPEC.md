---
id: SPEC-export-after-pixel
companions:
  - export-lineage.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Export the downstream output after Accept

## Why

This is a pain. The operator accepts the artifact the critic passed, then exports. The folder receives that judged checksum. Any node downstream of that accepted execution can process it further, and the game file is still the pre-downstream bytes. `game.pixel` is the case that exposed this. The downstream output is the file that belongs in the game. The accept decision stays the artifact the operator judged.

## Capabilities

- **CAP-1**
  - **intent:** Export of an accepted artifact copies the terminal downstream output of its lineage when that lineage resolves.
  - **success:** The copied file's checksum is the last downstream node's output, and every downstream input on that lineage matches the accepted checksum or the previous downstream output.
- **CAP-2**
  - **intent:** The accept record keeps the judged checksum, and the export record distinguishes it from the copied file when they differ.
  - **success:** The run's accept still names the judged checksum. A reader of the export can name both checksums, and the written file hashes to the copied one.
- **CAP-3**
  - **intent:** Each downstream branch from one accepted artifact exports its own terminal output.
  - **success:** Two downstream nodes fed by one accepted artifact produce two files, each the terminal output of its own branch.
- **CAP-4**
  - **intent:** A downstream node that joins several inputs exports only when every input traces to an accepted checksum.
  - **success:** A join with one accepted input and one rejected or undecided input contributes no file. A join whose every input traces to an accepted checksum contributes its terminal output.
- **CAP-5**
  - **intent:** An unresolved lineage copies nothing, and the rest of that export is not written either.
  - **success:** The target directory is unchanged and the operator is told nothing was copied.
- **CAP-6**
  - **intent:** Rerunning the judged node requeues the nodes downstream of it so the next accept is processed from the new artifact.
  - **success:** After the new artifact is accepted, export copies the downstream output computed from that artifact. A downstream output computed from the previous artifact is not the copied file.
- **CAP-7**
  - **intent:** An accepted artifact with no downstream node exports its own bytes, including a downstream node that returns the input bytes unchanged.
  - **success:** The copied checksum equals the accepted checksum for an accept with no downstream node, and for a downstream node whose output bytes are the input bytes.
- **CAP-8**
  - **intent:** A downstream node that has its own critic resolves only after the operator accepts the checksum that critic passed.
  - **success:** While that critic is judging, waiting for approval, or in needs decision, and while that checksum is rejected, the lineage through that node contributes no file and the upstream judged file is not copied in its place. After that accept, the lineage resolves through that node. Other resolved lineages in the same export still copy.

## Constraints

- Rejected checksums and artifacts still in needs decision stay ineligible for export.
- A follower is any data-edge successor of the accepted execution, of any node type. A critic execution is not a follower and is not a copied file.
- An accepted portrait child resolves only the downstream execution fed by that child. A sibling emotion is a different lineage.
- Only the terminal output of a lineage is copied. An intermediate downstream node is not an extra file.
- A lineage is unresolved when a downstream node on it is not finished, has failed, or its recorded input checksum is not the accepted checksum or the prior downstream output in that lineage.
- Whether a downstream output matches the accepted checksum must be decidable from the stored run after the scheduler has finished.
- Stored originals remain in the blob store. Export does not delete them.
- Reject does not delete downstream blobs.
- Waiting for a downstream critic is eligibility, not a held export request. That lineage contributes no file until its accept. A later export copies it once the lineage resolves.

## Non-goals

- This spec does not add a human gate to a downstream node. The critic of the accepted node does not move onto the follower, and it does not judge a follower's output.
- The judged artifact is not copied as a second file when a downstream output is the deliverable.
- Game folder layout is out of scope.

## Success signal

Accept an artifact that a critic passed, with at least one downstream node whose output bytes differ from that artifact. Export writes the terminal downstream file, the accept record still names the judged checksum, and the export record names both. The same holds when that downstream node is `game.pixel` and when it is any other node type. A downstream node with its own critic contributes no file until that node's checksum is accepted. Reject the upstream checksum, or leave a follower unfinished, and the target directory is unchanged.

## Assumptions

- Downstream means data-edge successors of the execution the critic accepted. The critic itself has no data output, so it is not a follower.
- A downstream node with no critic of its own may finish before Accept, once its input artifact exists. Export uses that output when the recorded inputs match the accepted checksum.
- An unresolved lineage fails the whole export with the existing operator message "Nothing was copied." A downstream critic that has not accepted yet is CAP-8, not this failure. It withholds that lineage only.
