---
title: 'Connect a ComfyUI model on the image tier'
type: 'feature'
created: '2026-12-10'
status: 'done'
route: 'dispatch'
review_loop_iteration: 1
baseline_commit: '1100228c1478b94e446821224cab7bbb518955d9'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A local image route always posts `{target}/chat/completions`. A ComfyUI server speaks `/prompt` and will not run a checkpoint from that call. The model field is only a string on an OpenAI body.

**Approach:** On the image row, while the mode is local, the endpoint control offers `chat` and `comfy`. `chat` keeps today's call. `comfy` queues a built-in checkpoint graph on the ComfyUI server at `target` and stores the one PNG it returns. The model field is the checkpoint filename. Text, vision, OpenRouter image, and a local image row whose stored endpoint is `images` or `chat` stay on their current calls.

## Boundaries & Constraints

**Always:** Tiers stay `text`, `image`, and `vision`. Mode stays `local` or `openrouter`. `comfy` is stored only on an image row whose mode is local. A local image row stored as `images` or `chat` still posts `{target}/chat/completions` and ignores the difference between those two words. The local control shows `chat` for either of those stored values. OpenRouter still offers only `images` and `chat`. Saving OpenRouter while the draft says `comfy` stores `images`. An empty model on a `comfy` row is refused. A `comfy` target is still an absolute `http` or `https` URL with a host and no userinfo; the call uses that URL as the server root, without appending `chat/completions`. The image cache binding includes `comfy`, so a flip between `chat` and `comfy` misses. Text and vision bindings stay tier, mode, and target. The run snapshot copies the stored endpoint. A snapshot with no endpoint stays `images`. The result must be one PNG under the existing PNG check. Hosted cost for the local call stays 0. Concurrency stays the integer on the local route.

**Decisions:** The model field is the `ckpt_name` of a `CheckpointLoaderSimple` graph. A Flux GGUF file is not loaded. Text parts are joined with a blank line into the positive prompt. The negative prompt is empty. With no PNG part, the latent is empty, 1024×1024. The first PNG part is uploaded and encoded as that latent at denoise 0.75. Later PNG parts are not uploaded. Steps are 20, cfg is 7, sampler is `euler`, scheduler is `normal`. The seed is a new integer on each call and is not part of the cache key. Size, steps, cfg, sampler, and denoise are not panel controls.

**Never:** Do not add a tier, a mode, or a second hosted provider. Do not put a workflow, a checkpoint name, or `comfy` on the graph document. Do not show the choice on the run-record line. Do not call ComfyUI from text or vision. Do not fall back from `/prompt` to `chat/completions` after an error. Do not fetch a checkpoint list into the panel. Sampler, size, and LoRA controls stay off the panel.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Local chat | Image local, endpoint `images` or `chat` | `{target}/chat/completions` with the current image body | Unchanged |
| Comfy text | Image local, endpoint `comfy`, model non-empty, no PNG part | `CheckpointLoaderSimple` with that checkpoint, empty 1024×1024 latent, 20 steps; one PNG stored | N/A |
| Comfy image | Same, with one or more PNG parts | The first PNG is the latent at denoise 0.75; later PNGs are omitted; one PNG stored | N/A |
| Empty model | Image local, endpoint `comfy`, model blank | No row stored | `invalid-route`, "That route cannot be stored." |
| OpenRouter | Image OpenRouter, draft or body says `comfy` | Control has no `comfy` option; a save stores `images` or `chat` only | A body that pairs `openrouter` with `comfy` is refused |
| Text or vision | Either mode, endpoint `comfy` | No control; stored endpoint stays null | The set is refused |
| Cache | Same image inputs, endpoint flipped to `comfy` | The image cache key changes | Text and vision keys do not gain the field |
| Bad Comfy result | `/prompt` fails, history has no image, or the bytes are not a PNG | No artifact | Existing `provider-rejected` for HTTP 400/401/403/404; otherwise `bad-result` |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` — `imageEndpointValues`, `tierRouteSetSchema`, `tierRouteSchema` (~238–263). Add `comfy`. Image rows stay non-null. Text and vision stay null.
- `apps/runner/src/tier-routes.ts` — `createTierRouteStore`. Column `imageEndpoint` already exists. No new column. Round-trip `comfy`. Do not let the OpenRouter `model = NULL` update clear it.
- `apps/runner/src/server.ts` — `storedRoute` (~998) refuses `comfy` unless tier is image and mode is local, and refuses a blank model in that case. `gatewayRoute` (~2728) attaches `imageEndpoint: 'comfy'` only on that local image route and passes the stored model through as the checkpoint. `cacheBinding` (~2744) copies `comfy` for image, and when the endpoint is `comfy` it also copies the stored model, so a different checkpoint misses. An `images` or `chat` binding does not gain a model field. A snapshot missing the endpoint stays `images`.
- `packages/core/src/gateway.ts` — `TextRoute` local arm (~28) gains an optional `comfy` endpoint. `createGateway` (~96) keeps `localChatUrl` unless that endpoint is set. The Comfy branch posts `{root}/prompt`, polls `{root}/history/{prompt_id}`, and downloads `{root}/view`. The first PNG is uploaded with `{root}/upload/image`. The posted `ckpt_name` is that route model.
- `packages/core/src/cache.ts` — `CacheBinding.imageEndpoint` (~4, ~75) accepts `comfy`. A `comfy` binding also carries the model string. Both are copied into the key when present. `images` and `chat` keys stay endpoint, tier, mode, and target.
- `apps/web/src/canvas.tsx` — `TierDraft` (~78). Image endpoint select is OpenRouter-only today (~3333). Show `chat` and `comfy` on local image, after the target. `aria-label` stays `image endpoint`. Local `chat` sends the stored `images` value so existing rows do not flip. OpenRouter save of a `comfy` draft sends `images`. Target placeholder for `comfy` is `http://127.0.0.1:8188`.
- `docs/engineering-record.md` — line 19 still says the local adapter wire format is not chosen. Add one entry for the `comfy` wire format after the open questions are decided. Do not restate the PRD.
- Tests — `packages/core/src/run.test.ts` local image case (~543, assertion ~568); `packages/core/src/cache.test.ts` image endpoint key (~91); `apps/runner/src/graphs.test.ts` route rows; `apps/web/src/canvas.test.ts` image endpoint select. Extend those. Do not add a live ComfyUI process.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- allow `comfy` on an image route.
- [x] `apps/runner/src/server.ts` and `apps/runner/src/tier-routes.ts` -- store it only for local image, refuse a blank model, and pass it into the gateway route and the image cache binding. The comfy cache binding includes the stored model.
- [x] `packages/core/src/gateway.ts` and `packages/core/src/cache.ts` -- post the checkpoint graph, upload the first PNG when present, and key a comfy image cache with `comfy` and the checkpoint model. `images` and `chat` keys do not gain a model field.
- [x] `apps/web/src/canvas.tsx` -- offer `chat` and `comfy` on the local image row, and keep OpenRouter on `images` and `chat`.
- [x] `docs/engineering-record.md` -- record the chosen wire format in one entry.
- [x] `packages/core/src/run.test.ts`, `packages/core/src/cache.test.ts`, `apps/runner/src/graphs.test.ts`, `apps/web/src/canvas.test.ts` -- cover the matrix, including an unchanged local `chat/completions` call. A runner test reads the `/prompt` body and asserts `ckpt_name` is the stored model. A second comfy run that changes only the model does not reuse the first PNG.

**Acceptance Criteria:**
- Given the tier panel is open and image mode is local, when the operator looks at the image row, then `image endpoint` offers `chat` and `comfy`, and the `comfy` target placeholder is `http://127.0.0.1:8188`.
- Given image mode is OpenRouter, when the operator looks at the image row, then `image endpoint` offers `images` and `chat` and does not offer `comfy`.
- Given a saved local image route whose endpoint is `images` or `chat`, when an image node runs, then the call remains `{target}/chat/completions`.
- Given a saved local image route whose endpoint is `comfy` and whose model is non-empty, when an image node runs, then the queued graph loads that checkpoint and the gateway stores one PNG. A first PNG part is the latent at denoise 0.75. No PNG part uses an empty 1024×1024 latent.
- Given a local `comfy` draft with a blank model, when the operator saves, then the row is refused with `invalid-route`.
- Given two local `comfy` runs that differ only by the saved model, when the second image node runs, then it does not reuse the first PNG, and the queued graph loads the second model.

## Implementation Notes

## Spec Change Log

- 2026-12-10 review loop 1. Trigger: a comfy image cache binding omitted the stored model, so a checkpoint change reused the previous PNG (`cacheBinding` in `apps/runner/src/server.ts`). Amended the code map, the cache and test tasks, the acceptance criteria, and the verification commands so a comfy key includes the checkpoint, a second model misses, and a runner test asserts the posted `ckpt_name`. Known-bad state avoided: two checkpoints on the same server root sharing one cached PNG, and a run whose queued graph is not checked against the saved model. KEEP: local `images` and `chat` still post `{target}/chat/completions` and their cache keys do not gain a model field; `comfy` stays local-image-only and refuses a blank model; OpenRouter, text, and vision refuse `comfy`; the graph stays `CheckpointLoaderSimple`, two `CLIPTextEncode` nodes, `EmptyLatentImage` 1024×1024 or the first PNG via `LoadImage` and `VAEEncode` at denoise 0.75, `KSampler` 20/7/euler/normal, one PNG, hosted amount 0; the seed stays out of the cache key; the panel offers `chat` and `comfy` locally and `images` and `chat` on OpenRouter; a `comfy` draft saved as OpenRouter stores `images`; choosing `chat` does not flip a stored `images` row; a snapshot copies the endpoint and a missing endpoint stays on chat completions; history is polled until outputs or an error; HTTP 400/401/403/404 stays `provider-rejected` and other failures stay `bad-result`.

## Review Triage Log

- Blind history poll (`comfyOutput`). Verdict `low`. The loop waits while history has no prompt id, so a job that never appears never returns. The design notes require that wait until outputs or an error. Rejected: everyday completion returns, and a deadline would be a new policy.
- Edge history poll (`gateway.ts` poll). Verdict `low`. Same wait. Rejected on the same evidence.
- Blind first PNG is the exemplar (`runImageGateway` pushes exemplars before inputs; `comfyParts` keeps the first PNG). Verdict `medium`. A PNG exemplar becomes the latent and a later input PNG is dropped. Rejected: the frozen decision says the first PNG part is the latent and later PNGs are not uploaded.
- Blind cache omits the checkpoint (`cacheBinding`). Verdict `high`. The image key is tier, mode, target, and endpoint. A second model on the same root cache-hits the first PNG and does not queue. Grouped with the two edge findings below. Routed `bad_spec`.
- Edge cache binding omits model (`server.ts` `cacheBinding`). Verdict `high`. Same missing field. Same group.
- Edge icon cache claim (`imageBinding` read before the gateway). Verdict `high`. `DAGRunner.read` returns the cached PNG before `execute`, so the new checkpoint is never posted. Same group.
- Blind upload name `upload.png`. Verdict `maybe-false` for two calls encoding one file: the client sends a fixed name and uses the returned name, and this repo does not show whether ComfyUI overwrites under concurrency. Leftover input files are real and `low`; rejected because deleting them adds a cleanup call. The race is not patched in this loop.
- Edge upload name race. Verdict `maybe-false`. Same unshown server race. Not patched in this loop.
- Blind VAE alignment. Verdict `false`. A non-aligned PNG fails in Comfy, history reports an error, and that becomes `bad-result`. The specified graph has no scale node.
- Blind model placeholder `Local model name`. Verdict `low`. The comfy model field still uses that placeholder (`canvas.tsx`). Users see it. Moot: this loop re-derives from the cache-key spec fix and does not add a placeholder the spec does not ask for.
- Blind filled target stays. Verdict `false`. The placeholder switches to `http://127.0.0.1:8188`. The stored target is the operator's URL and is not rewritten.
- Blind choosing `chat` after `comfy` stores `images`. Verdict `false`. `applyImageEndpoint` returns `images` unless the draft is already `chat`, which is the rule that keeps a stored `images` row from flipping. Both words still post `chat/completions`.
- Blind set schema allows a comfy body with no model. Verdict `false`. `storedRoute` returns null, the runner test writes nothing, and the response is `invalid-route`. The stored schema rejects a blank model.
- Verification gap: no runner test reads `ckpt_name`. Verdict `medium`. `gatewayRoute` could pass `model: 'local'` and the runner tests would still see `/prompt` and the saved row. Filed disposition was `patch`. Moot for this loop; the amended runner task now requires that assertion so the re-derived code has it.

- Loop 2. History poll with no delay (`comfyOutput`). Verdict `medium`. A pending `{}` started the next request immediately, so a generation hammered the server. Patched: wait 200ms between polls. A prompt that never appears still waits, which the design notes require. Carried from loop 1: do not add a deadline.
- Loop 2. Edge pending poll. Verdict `medium`. Same busy loop. Same patch.
- Loop 2. Other finding, no delay. Verdict `medium`. Same patch.
- Loop 2. Unrecognized non-empty history (`historyRecord`). Verdict `medium`. A JSON object that was not empty, had no prompt id, and was not a status or outputs record returned pending and polled forever. Patched: that body is `bad-result`.
- Loop 2. Upload name `upload.png`. Carried `maybe-false`. The client still sends that filename and uses the returned name. This repo still does not show whether ComfyUI overwrites it under concurrency. Not patched again.
- Loop 2. Edge upload race. Carried `maybe-false`. Same unshown server race. Not patched again.
- Loop 2. First PNG is the exemplar. Carried `medium`, rejected. `runImageGateway` still pushes exemplars before inputs, and the frozen decision still takes the first PNG.
- Loop 2. Set schema allows `comfy` without a model. Carried `false`. `storedRoute` still writes nothing and returns `invalid-route`. The stored schema still rejects a blank model.
- Loop 2. Engineering record still said the local wire format was not chosen, above the entry that chooses it. Verdict `low`. Patched: that sentence no longer lists the wire format.
- Loop 2. A stored `local` model can be sent as `ckpt_name`. Verdict `low`. The field shows that string, and a non-blank model is the checkpoint. Rejected: refusing the word `local` would be a new rule.
- Loop 2. Model placeholder stays `Local model name`. Carried `low`. The spec does not ask for a checkpoint placeholder. Not patched.
- Loop 2. A blank comfy model fails the whole tier save. Verdict `false`. The blank model is specified to refuse the row, and a multi-tier save already writes nothing when one tier is refused.
- Loop 2. CLIP keeps about 77 tokens. Verdict `false`. The joined text is the specified positive prompt. Token clipping inside ComfyUI is not a gateway failure.
- Loop 2. One failed history read ends the poll. Verdict `false`. A thrown fetch or a non-OK history response is an error, and the design notes stop on an error.
- Loop 2. An execution error drops `exception_message`. Verdict `low`. The node still fails with `bad-result` and stores nothing. Rejected: parsing Comfy's status text is more than the specified message.
- Loop 2. Test doubles collapse a non-chat endpoint to `images`. Verdict `false`. Those doubles are not the panel. The comfy panel test asserts the sent endpoint is `comfy`.
- Loop 2. Contracts tests have no `@types/node`. Verdict `low`. `node --test` runs them, and typecheck excludes test files. Rejected: adding a types package is not needed for the suite that runs.
- Loop 2. Verification gap: a history error that still has one image. Verdict `medium`. `comfyFailed` runs before the image is accepted, and no test sent `status_str: 'error'` with one image. Patched: that payload is `bad-result` and does not call `/view`.
- Loop 2. Verification gap: omitted comfy concurrency. Verdict `medium`. The branch stores 1 when concurrency is omitted and refuses `null` and `1.5`, and the success test only sent `2`. Patched: the storage test covers the omitted value and those two refusals.
- Loop 2. Verification gap: re-saving a stored `images` row. Verdict `medium`. The draft keeps `images` while the select shows `chat`, and no test listed that row and saved it. Patched: that save sends `images`.

## Design Notes

ComfyUI is reached with HTTP, not its websocket. The gateway posts `{root}/prompt`, reads `{root}/history/{prompt_id}` until that prompt has outputs or an error, then downloads the one image with `{root}/view`. Zero or several images is `bad-result`. Bytes still pass `isPng` in `gateway.ts`. The graph is `CheckpointLoaderSimple`, two `CLIPTextEncode` nodes, then either `EmptyLatentImage` or `LoadImage` plus `VAEEncode`, then `KSampler`, `VAEDecode`, and `SaveImage`. The upload response's `name` is the `LoadImage` input. The checkpoint string is sent unchanged, including a subfolder prefix ComfyUI already uses.

## Verification

**Commands:**
- `npm test --workspace @orchestrator/contracts` -- expected: `comfy` parses on an image route and fails on text, vision, and OpenRouter.
- `npm test --workspace @orchestrator/core` -- expected: a local `comfy` image call hits `/prompt` and returns one PNG; a local `images` or `chat` image call still hits `chat/completions`; the image cache key changes when the endpoint flips and when the comfy checkpoint changes. An `images` or `chat` key does not gain a model field.
- `npm test --workspace @orchestrator/runner` -- expected: a blank `comfy` model and an OpenRouter `comfy` body write nothing; a valid local `comfy` row round-trips; the posted `ckpt_name` is that stored model; a second checkpoint does not cache-hit the first PNG.
- `npm test --workspace @orchestrator/web` -- expected: the local image row offers `chat` and `comfy`, and the OpenRouter row does not offer `comfy`.
