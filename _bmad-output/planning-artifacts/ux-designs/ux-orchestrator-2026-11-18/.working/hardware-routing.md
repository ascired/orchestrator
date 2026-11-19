# Hardware routing note — Tai, 2026-11-18

Captured from Tai's message. This is the intended machine layout for the open PRD question about which Tiers run locally. It is hardware context for the engineering record. It is not a product screen and not a visual-design decision.

Machine: RTX 4060, 8 GB VRAM. Constraint is memory, not architecture. Do not put every model on the GPU. Text and the vision critic go to OpenRouter. The GPU is reserved for image generation and image post-process.

## Default Tier routes

- Text nodes (lore, prompt compile): OpenRouter. Tai named Claude Sonnet and Gemini Flash as the kind of hosted model. Parallel, no GPU use.
- Vision critic: OpenRouter by default. Same parallel hosted path.
- Image generation: local, on the GPU, one at a time (`concurrency: 1`). Further image nodes stay queued.
- Image post-process: local. Palette quantization is CPU (Pillow, NumPy, scikit-learn K-Means) and does not use the GPU. Background removal may use a small model or the CPU. Post-process runs as each image is ready and does not take the GPU queue.

## Optional local models, only while the GPU is not generating images

- Text: `qwen2.5:7b-instruct-q5_K_M` or `gemma2:9b-instruct-q4_K_M` via Ollama.
- Vision critic: `qwen2.5vl:7b` via Ollama.
- Running those beside image generation will stall the 8 GB card. They are not the default for a Run that also generates images.

## Local image recipe Tai named (weights, not a UX control)

- Portraits, complex props, isometry: Flux.1 Dev GGUF Q4 (`flux1-dev-Q4_K_S.gguf`), T5 encoder `t5xxl_fp8_e4m3fn.safetensors` loaded only for prompt encode, plus `clip_l.safetensors` and `ae.safetensors`. ComfyUI. Optional 1–2 pixel-art LoRAs.
- Batch UI icons and sprite sheets: SDXL checkpoint (Juggernaut XL or a pixel-art checkpoint) plus ControlNet Canny or Depth, with DMD2 or LCM LoRA for short step counts.
- ComfyUI memory flags Tai named: `--lowvram` or `--novram`.
- Background removal Tai named: `rembg` with `birefnet-general-lite` or `isnet-general-use`.

## What the UX spines keep from this note

The Operator can still set each Tier to a local endpoint or OpenRouter. The intended default on this machine is text OpenRouter, vision OpenRouter, image local. The Run shows the route and hosted cost. Image generation is visibly one-at-a-time. Post-process does not wait on that queue. Model file names, quantizations, and launch flags stay out of the spines.
