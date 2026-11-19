# Reconciliation: `ai_orchestrator_pipeline.md`

Source: `ai_orchestrator_pipeline.md` (blueprint). Compared with `prd.md` and `addendum.md`. Neither of those files was edited. This report is the gap list only.

The blueprint's finance pack, mobile pack, named stack, weekend plan, and hiring-advantage list were checked only where a decision or the addendum's retelling is involved. They are not open scope.

## Closed by decision

These conflict with the blueprint and are not gaps.

- v1 outputs are lore, dialogue, in-world corporate letters, icons, and character portraits with emotions. FinOps and native mobile stay deferred in the addendum.
- One operator, Tai, on a browser canvas. Tai authors the graph and accepts the outputs.
- Style of existing art and letters is kept by exemplars Tai attaches. The product does not scan the game folder.
- The critic retry bound is an integer Tai sets. A critic with no bound does not start.
- Some generative tiers run on local models during implementation; the others use OpenRouter. Runtime and weights stay out of the PRD.
- Export copies accepted files into a folder Tai chooses. The game-folder layout is deferred.
- The hiring artifact is the engineering record at the assumed path `docs/engineering-record.md`. There is no second demo pack.
- The blueprint stack is addendum material, not a PRD requirement.
- Also already recorded in the PRD, so not reopened here: draft versus production image modes are out of v1; a general batch iterator is out; pixel grid, palette lock, and sprite-sheet packing apply only when set on a node; one portrait artifact per named emotion.

## Already parked in the addendum

Not repeated below as new gaps.

- A text check against the World Bible. The blueprint's critic is visual. Addendum §5 already names this for the architecture pass.
- The critic's `passed` flag, defect list, and suggested prompt fix, then another generation. Addendum §4.
- Biography, stats, spoken lines, and a technical visual prompt as what `PromptCompilerNode` emits. Addendum §5. See the unrecorded-cut note at the end: the confirmed output list does not include stats or a biography artifact.

## Gaps

### 1. Portraits of one character are not required to be the same person

The blueprint's game pack generates a character emotion sheet (`листы эмоций персонажей`): one character, many emotions, one set. The PRD requires one portrait artifact per named emotion, tied to that character, and judged against the existing art (FR-5, UJ-1, SM-2).

Nothing in the PRD or the addendum says the set has to read as one person. Same face, costume, and palette, with the emotion as the thing that changes, is unstated. Metadata that points at the character does not carry that.

### 2. Dialogue tone and the game's era never become a quality bar

The blueprint's lore injector supplies the era, the palette, and references (§5.1), and the pattern table names dialogue tone beside canon and the LUT palette (§4).

The PRD tests voice and format for corporate letters, beside letter exemplars (FR-4). Dialogue is stored as spoken lines. UJ-1 says the character needs "a voice," and no functional requirement checks the lines against that voice or against a dialogue tone. Era appears in neither document. The addendum's injector sentence includes the word "tone" and does not say Tai can judge dialogue the way Tai judges a letter.

### 3. Composition, and how Tai looks at the pixels

Phase 2 of the blueprint sends a result back when the composition is bad (`при браке композиции`). The art-director gate compares sprites at 1× and 4× (§4). The game preview widget is pixel zoom, frame-by-frame playback, and export into the game folder (§8). Export layout is a closed decision. The inspection is not.

The PRD has Tai read each artifact and see new icons and portraits beside the exemplars (FR-4, FR-5, FR-7). The addendum keeps the word "zoom" in the art-director view (§5) and stops there. Neither document states:

- composition (how the figure sits in the frame) as a reason to retry
- integer magnification at 1× and 4×, which is how pixel art is actually judged
- stepping through frames when a node emits more than one frame

The canvas in the blueprint also renders each node's inspector from the plugin (§2, §6 `configSchema`). That is the surface for the preview, the emotion list, and the retry bound. Neither document requires an inspector. The FRs say Tai can configure those things and do not say where the configuration and the picture live.

### 4. Cache hits and critic time are invisible on the canvas

The blueprint's node statuses include `CACHED` and `VALIDATING` (§6). `COMPILING` is the mobile pack and stays deferred.

FR-1 shows idle, queued, running, retrying, waiting for approval, completed, and failed. A cache hit is described as "not executed again" (FR-2), and a critic is described as writing a reason (FR-6). The canvas never shows that a node was served from cache, or that it is being judged rather than generated. The addendum describes the cache and the critic loop as mechanisms and does not restore those two states.

### 5. Addendum misstatement: the finance critic and automatic rework

Addendum §6 says the source does not say the finance critic loops automatically, and that human approval is the stated control. §8 does not list this among the source tensions.

Blueprint §1.3 names `MathReconciler` with the other critics and says they automatically send rejects back for rework. The later catalog (§4, §5.2) never draws that return edge and never gives finance a suggested fix. Human approval of the discrepancy table is also stated. The accurate record is the contradiction. The flat denial is not.

The same paragraph narrows ingest to "PDFs and scans." The blueprint's `SourceIngestNode` takes files from a folder or from mail, including act scans and 1C/CSV statements (§5.2).

No mobile misstatement. Addendum §6 is fair that the diagram opens a Git PR when parity passes, while the mobile-lead view reviews a code diff before the PR. The other deferred-pack abbreviations were left as depth, per the reconciliation brief.

## Unrecorded cuts on the game pack

These sit outside the confirmed v1 outputs, or were dropped from the pixel step, without a non-goal. They are notes, not a request to widen v1.

- **3D textures.** The blueprint lists them with 2D sprites, UI icons, and emotion sheets (§1). The confirmed outputs do not include them. The PRD non-goals and the addendum game table never say they were deferred.
- **Character stats and biography as their own artifacts.** Confirmed outputs do not include them. Addendum §5 still assigns biography and stats to the v1 prompt compiler. The PRD neither requires them nor defers them. The cut should be recorded so architecture does not treat the addendum row as scope. The visual prompt can stay an internal step.
- **Centering.** `PixelProcessorNode` centers the sprite (§5.1). FR-5 and addendum §5 name background removal, crop, resize, and optional palette lock and sheet packing. Centering is in neither list.
- **RAG label.** The injector pattern is titled RAG / context node (§4). The addendum stack lists `pgvector` / `sqlite-vec` and never says the World Bible is retrieved. The PRD's rule is that generative nodes receive the bible (FR-3), which full attachment satisfies. The vector store has no job written down.
