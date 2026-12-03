# Export lineage

A lineage starts at one accepted execution and follows every data-edge successor, of any node type. `game.pixel` is one such successor. The rules below are the contract for which file export copies.

## What counts as a follower

A follower is any execution reachable by data edges from the accepted execution. The node type does not matter. A chain of followers is one lineage. The copied file is the terminal node's output. An intermediate output is not a separate export file.

A critic execution is not a follower and is not a copied file. Critics are not data-edge successors.

## When a lineage resolves

The lineage resolves when every follower on it has finished and each recorded input checksum is the accepted checksum or the output checksum of the previous follower in that lineage.

A follower that returns its input bytes unchanged still resolves. The copied checksum equals the accepted checksum.

The match is read from the stored run. Export does not depend on a scheduler that is still in memory.

A follower with no critic of its own may already have finished while the upstream critic is waiting for approval. That output is the deliverable when its recorded inputs match the checksum the operator accepts.

A follower that has its own critic does not resolve until the operator accepts the checksum that critic passed. While that critic is judging, waiting for approval, or in needs decision, and while that checksum is rejected, the lineage through that node contributes no file. The upstream judged file is not copied in its place. Other resolved lineages in the same export still copy. This wait is eligibility: export does not hold the request open. A later export copies the lineage once that accept exists and the rest of the lineage resolves.

## Branches and joins

Two followers fed by the same accepted execution are two branches. Each branch exports its own terminal output.

A follower with several inputs exports only when every input traces to an accepted checksum through the rules above. One rejected, missing, or undecided input leaves that join out of the export. The accepted input's judged file is not copied in its place. Other resolved lineages in the same export still copy. An ineligible join is not an unresolved lineage.

Portrait children stay separate. The follower fed by an accepted child is that child's lineage. A sibling emotion is not an input to that lineage unless the graph joins them.

## Unresolved

The lineage is unresolved when a follower on it is queued, running, failed, or finished from a different input checksum. Export then copies nothing. The target directory is unchanged, including files for other accepted artifacts in the same export. The operator is told nothing was copied.

A follower waiting on its own critic is not this unresolved state. That lineage contributes no file. Other resolved lineages still copy.

Reject does not delete follower blobs. A rejected checksum's follower output stays stored and stays ineligible, because its input is not an accepted checksum.

## After the judged node runs again

Rerunning the judged node requeues every follower downstream of that execution, including a join that takes the new artifact as one of its inputs. The previous follower output is not the copied file for the new accept. The next export copies the downstream output computed from the new accepted checksum.
