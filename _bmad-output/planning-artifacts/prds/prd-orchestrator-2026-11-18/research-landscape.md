# Research landscape: visual DAG orchestrators

Visual AI workflow canvases are crowded and already split by job. ComfyUI is the open-source image and video graph: one JSON file across desktop, cloud, API, and MCP, with local weights and hosted partner models (comfy.org). n8n is automation that added AI (connectors, retries, Ollama). Langflow and Flowise are LangChain canvases for RAG and agents. Dify is an LLM-app platform with workflows, knowledge, and code nodes (Wireflow 2026; RockB 2026; Dify docs; docs.ollama.com). LangGraph mixes deterministic and model steps in code with checkpoints; LangSmith Studio debugs a local server rather than drawing the graph (LangChain docs).

Game tools are a separate market. Scenario Workflows expose image, video, 3D, audio, and LLM models as nodes; a 6 May 2026 Node Agent builds the graph from text. Consistency means style references and trained models, not story canon (help.scenario.com; scenario.com/blog). Ludo.ai generates engine-ready assets without a user-built graph (ludo.ai FAQ). FableDraft is a wiki plus JSON canon; Urdr is checkable bible data (fabledraft.com; urdr.io). No public product here is both an asset DAG and a world bible.

## Comparables

- **ComfyUI** — Sampler-level media graph; praised for control, noted for GPU setup (comfy.org; Wireflow).
- **Scenario Workflows** — Hosted asset DAG; an agent can author the graph since May 2026; not a lore store (Scenario help; Node Agent post).
- **n8n** — Automation where AI is one node, including local Ollama; users say AI feels added on; no native media graph (r/langflow; ZenML; Wireflow).
- **Langflow / Flowise** — Fast LLM demos; complaints are breakage, thin debugging, and large graphs (r/langflow 2025; r/AiBuilders).
- **LangGraph + Studio** — Code graphs with checkpoints; Studio inspects runs; `langgraph dev` is in-memory, not production (LangChain docs).
- **FableDraft / Ludo.ai** — JSON canon, and hosted game-asset generation. Neither is a user-built hybrid DAG (fabledraft.com; ludo.ai).

## Shifts with sources

Local endpoints already sit inside existing tools: Ollama’s n8n docs, AMD’s 6 Oct 2025 Dify-on-device article, and a Nov 2025 LangGraph plus Ollama Studio tutorial. Durable runtimes are separate from canvases: LangGraph checkpoints; Inngest says write a loop with no graph to declare; ZenML contrasts n8n’s stored runs with Temporal replay. Scenario’s May 2026 agent writes the canvas; LangSmith Studio only visualizes code.

## Implications

1. General visual AI builders are crowded and segmented. RockB (mid-2026) cites combined GitHub stars in the hundreds of thousands.
2. Assets plus a world bible on one canvas looks sparse beside that. Style lock and structured canon are sold as different products.
3. Local/hybrid orchestration in 2026 sits next to stacks that already separate local models, checkpoints, and graph UX, including durable agents that do not use a graph (Inngest).
