---
title: 'OpenRouter image endpoint toggle'
type: 'feature'
created: '2026-12-04'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '7cba15f14580957b4e530492fb7fbd3a3810c69a'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Every OpenRouter image call goes to `POST /api/v1/images`. Models that only return an image from chat completions fail that route.

**Approach:** On the image row, when the mode is OpenRouter, a control beside the target field chooses `images` or `chat`. `images` keeps the Images API. `chat` sends the same chat-completions body the local image route already sends. Existing image routes stay on `images`.

## Boundaries & Constraints

**Always:** The control is only on the image row, and only while that row's mode is OpenRouter. Its options are the words `images` and `chat`. A missing or older stored value for the image tier is `images`. Text and vision store no endpoint. Local image calls stay on `{base}/chat/completions` and ignore the stored choice. The last choice remains stored when the image row is switched to local and back. An OpenRouter `chat` call uses `modalities: ['image', 'text']` and the existing image message parts. An OpenRouter `images` call stays `POST https://openrouter.ai/api/v1/images` with the current Images body. PNG checks, hosted cost, and HTTP 400/401/403/404 handling stay as they are. The run snapshot copies the choice. A snapshot that has no choice behaves as `images`. The image cache binding includes the choice. Text and vision cache bindings stay tier, mode, and target only.

**Never:** Do not guess the endpoint from the model id. Do not fall back from one URL to the other after an error. Do not show the choice on the run-record line. Do not add the choice to the graph document. Do not change text or vision payloads.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Existing image route | Stored image row has no endpoint column | List and later calls use `images` | N/A |
| Images API | Image mode OpenRouter, choice `images` | `POST /api/v1/images` with the current Images body | Same 4xx and 5xx rules as today |
| Chat endpoint | Image mode OpenRouter, choice `chat` | `POST /api/v1/chat/completions` with `modalities: ['image', 'text']` and the image message parts | Same 4xx and 5xx rules as today |
| Local image | Image mode local, stored choice `chat` | `{base}/chat/completions`; the control is hidden; the stored choice stays `chat` | Invalid local concurrency still refuses the save |
| Text or vision | Either mode | No control and a null stored endpoint | A set that sends an endpoint for text or vision is refused |
| Cache | Same image inputs, choice flipped | The cache key changes | Text and vision keys do not gain the field |
| Old run | Snapshot route has no endpoint | The call uses `images` | N/A |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` — `tierRouteSetSchema`, `tierRouteSchema`. Nullable `imageEndpoint`. Set may omit it. Stored image is `images` or `chat`. Text and vision are null.
- `apps/runner/src/tier-routes.ts` — `createTierRouteStore`. Add column `imageEndpoint` as `model` was added. Backfill image rows to `images`. Include it in insert, select, and set-many undo. The OpenRouter `model = NULL` update must not clear it.
- `apps/runner/src/server.ts` — `storedRoute` (~980) defaults omitted image to `images` and other tiers to null. `gatewayRoute` (~2665) attaches the choice only for OpenRouter image. `cacheBinding` (~2672) adds it only for image. A snapshot missing the field is `images`.
- `packages/core/src/gateway.ts` — `hostedImage` (~96) uses the Images URL unless the choice is `chat`. `chat` reuses the local image payload and `openRouterChatUrl`. `extractImageRef` already reads both shapes.
- `packages/core/src/cache.ts` — `CacheBinding.imageEndpoint` is copied into the key only when present.
- `apps/web/src/canvas.tsx` — `TierDraft` (~78), `tierInput` (~1341), `rememberTier` (~1360), image row (~3231). Select immediately after the image target when mode is OpenRouter. `aria-label` is `image endpoint`.
- Tests — `graphs.test.ts` `routeRows` and the model-column backfill test; `run.test.ts` hosted image cases (~587, ~727); `canvas.test.ts` `tierMode`. Extend those. Add one `chat` gateway case and one cache-key case.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- add `imageEndpoint` to both route schemas.
- [x] `apps/runner/src/tier-routes.ts` -- add, backfill, and round-trip the column.
- [x] `apps/runner/src/server.ts` -- default, gateway route, and image-only cache binding.
- [x] `packages/core/src/gateway.ts` and `packages/core/src/cache.ts` -- branch the OpenRouter image call and the image cache key.
- [x] `apps/web/src/canvas.tsx` -- show the select after the image target and send the choice.
- [x] `packages/core/src/run.test.ts`, `packages/core/src/cache.test.ts`, `apps/runner/src/graphs.test.ts`, `apps/web/src/canvas.test.ts` -- cover the matrix.

**Acceptance Criteria:**
- Given the tier panel is open and image mode is OpenRouter, when the operator looks at the image row, then a control labeled `image endpoint` sits after the target field and offers `images` and `chat`.
- Given image mode is local, unset, or the row is text or vision, when the panel renders, then that control is absent.
- Given a saved OpenRouter image route whose choice is `chat`, when an image node runs, then the call is `POST https://openrouter.ai/api/v1/chat/completions` with `modalities: ['image', 'text']`.
- Given a saved OpenRouter image route whose choice is `images` or was stored before this column existed, when an image node runs, then the call remains `POST https://openrouter.ai/api/v1/images`.

## Implementation Notes

- Stored routes always include `imageEndpoint`. Image rows are `images` or `chat`; text and vision are `null`. A set that omits the field stores `images` on image and `null` on the other tiers. A set that sends `images` or `chat` for text or vision is refused.
- The tier panel keeps the image choice in the draft while the control is hidden, and sends it on every image save, including local. An API client that saves an image route without the field stores `images`.
- OpenRouter image `chat` posts the local image body to `/api/v1/chat/completions`. Any other OpenRouter image choice, including a snapshot with no field, stays on `/api/v1/images`. There is no fallback between the two URLs.
- Image cache keys include the choice. Text and vision keys stay tier, mode, and target. Existing image cache entries will miss after this change.
- The run snapshot copies the stored choice. The run-record line and the graph document do not.

## Spec Change Log

## Review Triage Log

- The image endpoint select is outside the panel Tab cycle. medium. `onRoutesKeyDown` moves Tab only among `.tier-stop`. The target has that class and the new select does not, so Tab from the image target never focuses it.
- Enter on the select does not store the row. false. Enter returns for every `HTMLSelectElement`, including the mode select. Changing the option writes the draft, and Save and close call `persistSetTiers`.
- `tierRouteSetSchema` allows `imageEndpoint` on any tier, and image `null` becomes `images`. false. `storedRoute` refuses `images` or `chat` on text and vision, and the image default is the specified omitted value. The runner test covers the refusal.
- `TierRouteStore.set` does not parse. false. The single-route handler only calls `set` with the object `storedRoute` already built, which satisfies the stored schema.
- A non-enum `imageEndpoint` cell is not repaired and `list()` rejects it. low. The HTTP write path cannot store that string. Rejected: everyday use does not meet it, and a repair branch is extra logic.
- Local image calls ignore the choice while the image cache key includes it. false. The spec requires both: local calls stay on chat completions, and every image cache binding includes the choice.
- `bindingSnapshot` copies `imageEndpoint` for any tier when the property is present. low. Run bindings come from `cacheBinding`, which adds the field only for image. Rejected: no current caller hits it, and a new guard is extra logic.
- Text and vision drafts hold `imageEndpoint: 'images'`, so a save is refused. false. `tierInput` adds the field only when `tier === 'image'`.
- `extractImageRef` ignores `message.content` when `message.images` is present and not length 1. maybe-false. That function was not changed. Whether a chat model sends an empty `images` array plus a content image is not shown in this diff.
- The select has no visible caption, options are duplicated, and tests miss the wire body and a reopened `chat` value. false for the caption and the duplicated words: the spec asks for `aria-label="image endpoint"` and the words `images` and `chat`. The missing tests are the verification rows below.
- `tierRoutePayload` can drop `imageEndpoint` without a failing client test. medium. `api.test.ts` never sends the field, and the canvas test records the method argument before `JSON.stringify`.
- Reopening the panel does not assert a stored `chat` choice. medium. `draftsFromRoutes` is the only reader, and no test lists an OpenRouter image route with `imageEndpoint: 'chat'`.
- A run does not show that `cacheBinding` puts the choice on the image key. medium. `cache.test.ts` builds the binding itself. Dropping the field in `cacheBinding` would leave the icon cache test green.

## Verification

**Commands:**
- `npm test --workspace @orchestrator/core` -- expected: gateway and cache tests pass, including the new `chat` call and an unchanged text cache key.
- `npm test --workspace @orchestrator/runner` -- expected: tier-route backfill and route storage pass.
- `npm test --workspace @orchestrator/web` -- expected: the image endpoint select is covered and existing tier-panel tests pass.
