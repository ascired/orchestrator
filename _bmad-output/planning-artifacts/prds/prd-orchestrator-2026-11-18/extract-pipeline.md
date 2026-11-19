# Extract: Universal AI DAG Orchestrator

Source: `ai_orchestrator_pipeline.md` (title: «Архитектурный блюпринт: Universal AI DAG Orchestrator (GameDev, FinOps & Native Mobile Edition)»).
This file extracts only what that document states. It is not a PRD and does not add product decisions.

Section map: §1 overview and problems; §2 architecture sketch; §3 stack table; §4 five patterns across domains; §5 node catalog; §6 data contracts and plugin registry; §7 claimed advantages; §8 roadmap (four phases).

---

## 1. Product purpose and problems

**Purpose (§1).** A distributed, domain-independent visual orchestration environment («Domain-Agnostic DAG Engine») with a plugin node architecture. It lets someone assemble, on one reactive canvas, hybrid pipelines of «LLM/Vision + детерминированный код + компиляторы + ручная приемка» for three business domains:

- **Pack 1 — GameDev & Media:** pipeline generation, validation, and post-processing of game assets (2D sprites, UI icons, character emotion sheets, 3D textures) and narrative content «в строгом соответствии с каноном игры (World Bible)».
- **Pack 2 — FinOps, Procurement & Accounting:** parse primary documents (invoices, УПД, statements), mathematically reconcile discrepancies, control purchase prices, generate regulated reports (Excel summaries, XML/PDF tax declarations).
- **Pack 3 — Native Mobile (iOS SwiftUI and Android Jetpack Compose):** synchronous codegen of native screens and features from one specification, compiler checks (`swiftc` / `kotlinc`), headless snapshot render, and visual identity check of UI between iOS and Android.

**Problems the core claims to solve (§1), four items:**

1. **Inconsistent generation and platform drift.** Ordinary LLMs «выдают плавающий результат от запроса к запросу». Fix claimed: centralized injection of domain rules (World Bible / accounting policy and tax code / design tokens and MVI) plus strict schema validation (`Zod`).
2. **Hallucinations are unacceptable on exact tasks** («Neuro-Symbolic Architecture»). Neural nets are used strictly for semantics, creative work, codegen, and OCR. Pixel geometry, financial arithmetic, packaging of native resources (`Assets.xcassets` / `res/drawable`), and type checks are done by isolated deterministic workers and compilers.
3. **Self-correction and dual quality control** («Dual Self-Healing Loops»). Critic nodes (`VisionCritic` / `MathReconciler` / `Compiler + Cross-Platform Vision Parity Critic`) check results against checklists, formulas, and compiler stack traces and automatically send rejects back for rework.
4. **Fragile long chains** («Durable Execution»). Heavy pipelines do not fail entirely when one API has a network failure — each graph node is cached by input hash and restarted in isolation.

§7 restates these as advantages (plugin extension without changing the scheduler, two-loop native verification, headless render cost, content-addressable cache, immutable audit). Those are claims about the design, not separate product purposes.

---

## 2. Users / operators

**No user, buyer, persona, or role is named as such.** The document never says who installs the system, who draws the graph, who pays, or who is allowed to approve.

The only human roles are labels on one shared gate node (§4 pattern 5, §5 implied, §8 phase 2–3 widgets):

| View name | What that view shows |
| :--- | :--- |
| `HumanGateNode` (Art Director View) | Compare sprites at 1× / 4× zoom and export into the engine. |
| `HumanGateNode` (Accountant View) | Reconciliation table with discrepancies highlighted and an `Approve` button. |
| `HumanGateNode` (Mobile Lead View) | Side-by-side SwiftUI vs Compose screenshots plus a code diff before a Git PR. |

Implied but unnamed: a person who assembles the graph on the canvas, and (phase 2) someone who exports assets «напрямую в папку игры». No distinction between pipeline author and approver.

---

## 3. Form factor and primary surfaces

**Form (§1–2, §8 phase 1).** One reactive visual graph canvas («универсальный холст графа») plus inspectors rendered dynamically from plugins. Live stream of statuses, tokens, and artifact links over WebSocket / SSE. State lives in a client store fed by that stream.

**Primary surfaces the doc names:**

- Universal graph canvas with universal core nodes `Core.Input`, `Core.BatchIterator`, `Core.HumanGate` (§8 phase 1).
- Per-node inspector from plugin config (§2 `RegistryUI`, §6 `configSchema` — «Настройки внутри инспектора ноды»).
- GameDev preview widget: pixel zoom, frame-by-frame animation, export straight into the game folder (§8 phase 2).
- FinOps table inspector for manual approval of discrepancies (§8 phase 3); Accountant view as above.
- Mobile Lead side-by-side screenshot inspector and code diff before Git PR (§4).
- Canvas node statuses (§6): `IDLE`, `CACHED`, `QUEUED`, `RUNNING`, `COMPILING`, `VALIDATING`, `RETRYING`, `WAITING_APPROVAL`, `COMPLETED`, `FAILED`.

The doc does not describe navigation, accounts, a run history screen, settings, or a marketplace. Those surfaces are absent.

---

## 4. Capabilities, grouped

Failure/retry is stated only where noted. The doc does not state max attempts, backoff, or what the operator sees when retries are exhausted beyond the `FAILED` status and an `attempt` counter on the execution context (§6).

### 4.1 Assemble and run a graph (core)

- **Do:** Place nodes, connect edges, run the DAG. The core «ничего не знает о предметной области и оперирует только графами, очередями и ссылками на артефакты» (§2).
- **Inputs:** Plugin definitions registered in `NodeRegistry`; graph edges validated by each node’s `inputSchema` (§6). Duplicate `type` throws `Duplicate node type registered`; unknown type throws `Unknown node plugin`.
- **Outputs:** Node outputs validated by `outputSchema` before they pass on. Heavy files move as `ArtifactRef` (id, mime, storage URI, SHA-256, optional meta), not raw bytes in the graph payload (§6–7).
- **Run behavior:** Topological runner; each node cached by SHA-256 of inputs when `cacheable` (§6, §8). Unchanged inputs replay from cache «за миллисекунды» at «$0.00» (§7). A network failure of one API does not drop the whole pipeline; that node restarts in isolation (§1.4). Status `RETRYING` exists; no retry policy is specified.
- **Live feedback:** Statuses, tokens, and artifact links streamed to the canvas (§2 diagram).

### 4.2 Route models and record cost (core)

- **Do:** Call models through one AI gateway with tiers `fast | reasoning | vision | codegen`, structured output against a schema, optional file attachments (§6 `generateStructured`).
- **Outputs:** Typed structured result; cost tracing of each run (§3 «Трейсинг стоимости каждого запуска», §7).
- **Failure:** Not specified for the router itself (timeouts, fallback models, spend caps — absent).

### 4.3 Store artifacts and audit (core)

- **Do:** Save and read artifact bytes by reference; log a decision (`action` + details) tied to `runId` (§6).
- **Stated rule (§7):** Every data transformation and every human action in `HumanGateNode` is written to an immutable audit log bound to `runId` and the source artifact’s `checksumSha256`.
- **Storage split (§3):** Binaries (PNG, PDF, XLSX, screen snapshots) on local disk or S3; only `ArtifactRef` passes between nodes. Database holds state, cache, and the audit log.
- **Failure:** Not specified (disk full, hash mismatch, audit write failure — absent).

### 4.4 Pause for a person (core pattern, three views)

- **Do:** Stop the node at `WAITING_APPROVAL` until a person acts (§6 status list). Same node type, different view per pack (§4).
- **Inputs / outputs:** Not schema’d beyond the view descriptions in §4. Approve is named only for the accountant view. Art director exports to the engine. Mobile lead reviews diff before a Git PR.
- **Failure:** What happens on reject, edit, or timeout is not stated. Only approve-and-continue is implied.

### 4.5 Batch (core, named only)

- **Do:** `Core.BatchIterator` is listed as a universal node to build in phase 1 (§8). No inputs, outputs, or failure behavior.

### 4.6 Inject domain rules (pattern 1 — pack-specific content, core pattern)

| Pack | Node | What it supplies |
| :--- | :--- | :--- |
| GameDev | `LoreInjectorNode` | Canon, LUT palette, dialogue tone (§4). §5.1: style constants, era, palette, references. |
| FinOps | `TaxAndPolicyInjectorNode` | Tax rates, budget limits, tax-code rules (§4). Not repeated in the §5.2 catalog. |
| Mobile | `DesignSystemAndArchNode` | One JSON of design tokens (Dark/Light colors, type, radii, 4/8 pt spacing grid) and an architecture standard, «например, строгий MVI или KMP» for sharing business logic (§4, §5.3). |

Inputs, outputs, and failure are not specified beyond “issues constants / stores JSON”.

### 4.7 Turn a human source into a strict spec (pattern 2)

| Pack | Node | Input (as stated) | Output (as stated) |
| :--- | :--- | :--- | :--- |
| GameDev | `PromptCompilerNode` | «идею» | `GameData JSON` (biography, stats, lines) plus a technical `VisualPrompt` (§4, §5.1). |
| FinOps | `DocumentVisionExtractorNode` | Scans and PDF | Strict JSON `InvoiceSchema` via a vision model (§4, §5.2). |
| FinOps | `SourceIngestNode` | Folder or mail: PDF invoices, act scans, 1C/CSV statements | Registered as `ArtifactRef` (§5.2). Not in the §4 pattern table. |
| Mobile | `ScreenSpecPlannerNode` | PRD or a screen sketch (§4); user story or sketch (§5.3) | Platform-independent screen contract: `ScreenState` / `UiState`, `Action` / `UiEvent`, navigation, `OpenAPI` / network contracts, and the list of icons/illustrations needed. |

Failure: FinOps extractor is tied to a strict schema; behavior when the scan does not match is not stated. No retry text for this group except the general critic loop downstream.

### 4.8 Generate or transform (pack-specific)

**GameDev**

- `ImageGeneratorNode` — abstraction over image APIs with modes `Draft` and `Production` (§5.1). Modes are not defined. Failure not stated.
- `PixelProcessorNode` — deterministic: chroma key / background removal, lock to a fixed palette, centering, sprite-sheet packing (§4, §5.1). Phase 2 adds cutting sheets at 32×32 and 64×64. Failure not stated.

**FinOps**

- `MathAndAnomalyReconcilerNode` — deterministic check that line `Кол-во * Цена == Сумма`, VAT, and match to the payment order «до копейки»; a separate analytic pass looks for price inflation against purchase history (§4, §5.2). Phase 3: line arithmetic and VAT plus anomaly detection. What the node returns on mismatch (block vs flag) is not stated.
- `TaxAndReportBuilderNode` (§5.2) / `ReportAndTaxBuilderNode` (§4) — purchase summary `.xlsx` with formulas, and an XML/PDF tax-declaration template filled in. Naming differs between §4 and §5.2. Failure not stated.

**Mobile — “two-headed” pipeline (§5.3):** one spec and one asset pass, then two parallel codegen/compile branches.

- `NativeAssetPackagerNode` — takes icons/illustrations already generated in the graph and builds both bundles: iOS `Assets.xcassets` with `@1x/@2x/@3x`, valid `Contents.json`, `.colorset`; Android `drawable-mdpi` … `xxxhdpi` or VectorDrawable XML, plus `Color.kt` / `Theme.kt` for Material 3.
- `SwiftUICodegenNode` — Swift / SwiftUI, `#Preview`, Dynamic Type / SafeArea.
- `ComposeCodegenNode` — Kotlin / Jetpack Compose, `@Preview`, Material 3 modifiers.
- `NativeGitExporterNode` — when parity `Passed == true`, opens a PR in the iOS repo and the Android repo (§5.3 diagram). Auth, target repos, and PR contents are not stated.

### 4.9 Check and send back (pattern 3 — self-heal)

**GameDev `VisionCriticNode`.** Checks a sprite against a checklist (32×32 or 64×64 grid, cropping, background). Returns `passed: boolean`, a defect list, and `suggestedPromptFix` for automatic restart (§5.1). Phase 2: automatic return loop on composition rejects.

**FinOps `MathAndAnomalyReconcilerNode`.** The doc calls this the critic (§1, §4) but does not say it loops back to an extractor. No `suggestedFix` or automatic restart is stated for finance. Human approve is the stated control (§4, §8).

**Mobile, two loops (§5.3 diagram, §7.2):**

1. `CompilerAndSnapshotNode` (diagram splits `SwiftCompilerAndSnapshotNode` and `KotlinCompilerAndPaparazziNode`). Runs `kotlinc` / `swiftc`. On a type error, missing import, or Swift concurrency (`Sendable`) violation, captures compiler `stderr` and returns it to the codegen node «без участия человека». On success, renders a PNG in headless mode. Android: Paparazzi / Roborazzi on the JVM, «за 2–3 секунды», no Android emulator, ordinary Linux container. iOS: local or cloud macOS worker (`swift-snapshot-testing`). Device profiles named in the contract: `compact | regular | tablet` (§6).
2. `CrossPlatformVisionCriticNode`. Inputs: `ios_screen.png`, `android_screen.png` (diagram: `ios_preview.png` / `android_preview.png` — names differ), plus the screen spec. Checks clipped text, overlapping elements, lost SafeArea insets, unreadable contrast, and visual consistency across platforms. If one platform’s layout slips, returns a targeted fix prompt only to the lagging branch (`iOS` or `Android`). `Passed == true` continues to Git export.

No cap on how many times either loop may fire.

### 4.10 Call deterministic workers (core facility, pack endpoints)

Execution context exposes `pythonWorker.invoke(endpoint, payload)` and `nativeBuildRunner.compileAndSnapshot(...)` returning `success`, `compilerDiagnostics`, optional `snapshotImage` (§6). Phase 2 mounts `/media/*`. Phase 3 mounts `/finops/*`. Failure of the worker process is not specified.

---

## 5. Domain packs vs core

**Core (domain-agnostic), as stated:** graphs, queues, artifact references, plugin registry, DAG compile, hash cache, topological run, status stream, AI gateway, audit log, human-gate pause. Phase 1 nodes: `Core.Input`, `Core.BatchIterator`, `Core.HumanGate`. Plugin field `domainPack: 'core' | 'gamedev' | 'finops' | 'mobile'` (§6). Adding a vertical needs «0 изменений» in the queue planner, WebSockets, or caching — only `NodeRegistry.registerPack` (§7.1).

**Five patterns are core shapes; only the filling changes per domain (§4):** (1) rule injector, (2) multimodal input and synthesis, (3) critic / self-healing, (4) deterministic processor, (5) human gate.

**Pack-specific (not core):**

| Pack | Package id | Behaviors that exist only in that pack |
| :--- | :--- | :--- |
| GameDev & Media | `packages/nodes-gamedev` | Lore/canon, image generation with Draft/Production, sprite critic checklist, pixel processing (background removal, palette, atlas), art-director zoom and engine-folder export. |
| FinOps, Procurement & Tax | `packages/nodes-finops` | Ingest from folder or mail, invoice OCR to `InvoiceSchema`, kopeck-level arithmetic and VAT reconcile, price-anomaly vs purchase history, XLSX with formulas, XML/PDF tax declaration, accountant approve table. |
| Native Mobile | `packages/nodes-mobile` | Single spec to dual SwiftUI and Compose branches, design tokens and MVI/KMP standard, native asset catalogs and density slicing, compiler gate, headless snapshots, cross-platform vision parity, Git PR to both repos, mobile-lead diff view. |

**Catalog mismatches (stated differently in two sections — unresolved in the source, not interpreted here):**

- FinOps builder is `ReportAndTaxBuilderNode` in §4 and `TaxAndReportBuilderNode` in §5.2.
- `TaxAndPolicyInjectorNode` is in §4 only; `SourceIngestNode` is in §5.2 only.
- Mobile compiler is one `CompilerAndSnapshotNode` in the prose and two nodes in the diagram.
- Critic image names differ between prose (`ios_screen.png`) and diagram (`ios_preview.png`).
- §1 says `MathReconciler`; §4–5 say `MathAndAnomalyReconcilerNode`.

Roadmap order (§8): phase 1 core + basic UI; phase 2 GameDev (weekend 2–3); phase 3 FinOps (weekend 4); phase 4 Mobile (weekend 5–6). The doc does not say a later phase is out of the product, only that it is built later.

---

## 6. Explicit non-goals or boundaries

**No non-goals, out-of-scope list, or “will not” section exists.**

Boundaries that the doc does state as design rules (these are constraints, not a non-goal list):

- The core does not contain domain knowledge (§2, §6 intro, §7.1).
- Neural nets are not the component that does pixel geometry, financial arithmetic, native resource packaging, or type checking (§1.2).
- Raw megabyte payloads are not what moves between nodes or through the queue; `ArtifactRef` is (§6 comment, §7.4).
- Android snapshot render is specified as headless JVM, not an emulator; iOS snapshot is a macOS worker, and §7.3 says this avoids «тяжелых эмуляторов Android и симуляторов iOS».
- Self-heal on compiler errors does not involve a person (§5.3). The finance critic is not given that same automatic loop.

Anything else (multiplayer, hosting model, languages beyond the three packs, editing canon in a separate product) is silence, not a stated non-goal.

---

## 7. Quality bars the doc asserts

| Bar | Where | What it asserts |
| :--- | :--- | :--- |
| Consistency across runs | §1.1 | Central domain rules plus schema validation stop “floating” LLM output. |
| No hallucinations on exact tasks | §1.2, §7.2 | Split: models for semantics/creative/codegen/OCR; workers and compilers for pixels, money, packaging, types. Mobile is “protected twice” (compiler, then vision). |
| Schema contracts | §3 | Zod gives «100% соблюдение контрактов» at plugin boundaries. |
| Self-heal | §1.3, §5 | Critics return defects / stack traces / targeted prompts and the graph retries the bad branch. |
| Durability | §1.4 | One API failure does not fail the whole pipeline; node-level cache and isolated restart. |
| Cache cost | §7.4 | Unchanged inputs: milliseconds and $0.00. |
| Money exactness | §5.2 | Line totals match the document and the payment order to the kopeck. |
| Audit | §3, §7.5 | Immutable trail of every transformation and every human gate action, keyed by `runId` and SHA-256. File immutability via `checksumSha256`. |
| Speed of UI check | §5.3, §7.3 | Android headless render in 2–3 seconds in a Linux container; screen-size checks «за секунды» on a light Linux VPS. |
| Cross-platform sameness | §1 pack 3, §5.3 | Visual consistency between iOS and Android, plus HIG/Material QA in the diagram label. |
| Cost visibility | §3 | Tracing the cost of each run. No budget limit is stated. |

The doc does not define how any of these bars would be measured or what failure rate is acceptable.

---

## 8. Success criteria or metrics

**Absent.** There is no success metric, KPI, acceptance test, or “done when” for the product.

The only quantities in the doc are design claims, not success criteria: cache in milliseconds at $0.00 (§7.4); Android snapshot in 2–3 seconds (§5.3); layout checks in seconds on a Linux VPS (§7.3); arithmetic to the kopeck (§5.2); Zod “100%” contract compliance (§3). The roadmap is a sequence of implementation checkboxes over six weekends (§8), not a definition of product success.

---

## 9. Open product decisions the doc leaves unresolved

These change what the product is. Implementation trivia (folder names, class layout) is omitted.

1. **Which packs ship as the product.** §8 sequences core, then GameDev, then FinOps, then Mobile. It never says whether the product is the core plus one pack, all three, or a platform others extend.
2. **Who the operator is and who may approve.** Three view labels only. No permissions.
3. **`Draft` vs `Production` image modes.** Named (§5.1), not defined (quality, cost, or whether a human must promote a draft).
4. **Finance reject path.** Arithmetic can fail to the kopeck, but the doc does not say whether the run stops, flags a row, or loops. Only the accountant `Approve` button is specified.
5. **How many self-heal retries before a person is required.** Loops are automatic for sprites, compilers, and parity. No stop condition.
6. **Tax and document jurisdiction.** Examples are Russian (УПД, НК, 1С, копейка) but the doc never says the pack is Russia-only or which declaration forms.
7. **Where it runs for a customer.** Local disk or S3, SQLite or Postgres, iOS worker local or cloud macOS, and a “light Linux VPS” are all mentioned as mechanisms. No product choice of local-only vs hosted, single-user vs shared.
8. **Git export scope.** PR into “iOS and Android repositories” when parity passes (§5.3). Which repos, whether a human must still approve (the Mobile Lead view says “before creating a Git PR”), and whether export can be declined are not reconciled.
9. **Image and model vendors.** Providers are categories (text/code LLM, vision LLM, image APIs) and tiers. No vendor is chosen. Routing policy and spend caps are absent.
10. **What `Core.BatchIterator` and `Core.Input` do** beyond being phase-1 nodes.
11. **Architecture standard for mobile.** “For example strict MVI or KMP” (§5.3) — the product does not pick one.
12. **Vector vs raster Android assets.** “or convert to VectorDrawable XML” (§5.3) — not chosen.
13. **Mail ingest.** `SourceIngestNode` “takes files from a folder or from mail” with no account, format, or polling rule.

---

## 10. TECH — belongs in addendum, not PRD

The source presents these as the chosen stack (§2–3, §6–8). They are implementation choices, not product requirements.

| Layer | Stated choice |
| :--- | :--- |
| Client | React, TypeScript, `@xyflow/react` (React Flow), Zustand, TailwindCSS; SSE/WS live stream |
| Orchestration BFF | Node.js, TypeScript, Fastify or Hono, BullMQ, Redis, Zod, Vercel AI SDK |
| Media / finance worker | Python 3.12, FastAPI, Pillow, OpenCV, Rembg, Pandas, Polars, OpenPyXL, ReportLab |
| Native worker | Kotlin `kotlinc`, Gradle, CashApp Paparazzi or Roborazzi; Swift `swiftc` / `xcodebuild`, `swift-snapshot-testing`; headless JVM on Linux; local agent or macOS CI runner for iOS |
| Data | PostgreSQL with pgvector, or SQLite with sqlite-vec; local filesystem or S3 (MinIO); `ArtifactRef` between nodes |
| Observability | Langfuse plus an internal immutable audit trail |
| Repo layout | Monorepo: `packages/core-types`, `packages/nodes-gamedev`, `packages/nodes-finops`, `packages/nodes-mobile`, `apps/web`, `apps/bff`, `apps/python-worker` |
| Contracts | TypeScript interfaces `ArtifactRef`, `ExecutionContext`, `NodePluginDefinition`, `NodeRegistry`; mime types listed in §6 (png, webp, pdf, csv, xlsx, xml, json, swift, kotlin, zip) |
| Model interface | Tiers only: `fast`, `reasoning`, `vision`, `codegen`. No vendor names. |

Stated reasons (still technical, §3 and §7): React Flow canvas virtualization; non-blocking I/O for many API waits; one Python service for image matrix ops, density slicing, and exact money math; Paparazzi so Android snapshots do not need an emulator; artifact refs so Redis is not sent megabyte files.

---

## Product gaps that would change a PRD if someone had to guess

The source is silent on each of these. A PRD author who filled them in would be inventing scope.

1. **v1 versus the three packs.** The roadmap builds all three after the core and never marks a cut line. A PRD must say whether v1 is core + GameDev only, or all packs.
2. **Who the user is.** Art director, accountant, and mobile lead are view titles. No primary user, no buyer, no separation between the person who builds the graph and the person who approves it.
3. **What done looks like.** No success metric. Weekend checklists are build tasks. A PRD cannot say the product succeeded from this document.
4. **Monetization.** No price, license, pack packaging, or usage billing. Cost telemetry is internal tracing, not a business model.
5. **Deployment.** Local disk and SQLite sit next to S3, Postgres, and a Linux VPS. The doc does not say local-only, self-hosted, or vendor-hosted.
6. **Data sensitivity.** Invoices, tax filings, game canon, and proprietary source code all flow through external vision/codegen models and an audit log. No retention, residency, tenancy, access control, or “do not send this document to a model” rule.
7. **Human authority when automation stops.** Self-heal loops have no retry ceiling. Finance mismatch has no stated automatic loop. Reject, edit-in-place, and escalate are unspecified, so the approval product is incomplete.
8. **Regulatory scope of the tax pack.** Russian document types appear as examples. Supported countries, declaration forms, and whether the tool files taxes or only drafts files are unstated.
