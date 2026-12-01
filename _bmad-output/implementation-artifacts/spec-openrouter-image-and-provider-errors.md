---
title: 'OpenRouter image generation and provider errors'
type: 'bugfix'
created: '2026-12-01'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** OpenRouter image-only models fail immediately. The image tier posts every hosted call to chat completions with `modalities: ['image', 'text']`, and the failed node shows only `failed`, so the provider status and body never reach the operator. A 4xx then burns the critic bound.

**Approach:** Send OpenRouter image calls to the Images API, keep the provider status and body on the failed execution, show that text in the inspector and briefly on the card, and finish 400/401/403/404 without critic retries.

</frozen-after-approval>

## Implementation Notes

- OpenRouter's current Images contract is `POST https://openrouter.ai/api/v1/images`. `/api/v1/images/generations` is not the documented route, so hosted image calls use `/api/v1/images`.
- The body is `{ model, prompt, response_format: 'b64_json', output_format: 'png' }`, plus `input_references` when a part is a PNG. `output_format: 'png'` is required because artifact image ports accept only `image/png`, and FLUX.2 Klein's default is JPEG.
- Local image calls stay on chat completions with `modalities: ['image', 'text']`.
- HTTP 400, 401, 403, and 404 throw `GatewayError` code `provider-rejected` and finish the execution once. Other HTTP failures stay `bad-result`, become `CountedFailure`, and still use the critic bound.
- The stored text is `` `${status}: ${body}` ``, clipped to 300 characters. It is `errorMessage` on `node-finished` and the failed status event's `delta`. The card shows that delta, clamped to three lines. The inspector shows the full stored text on the failed row.
- A failed call does not append `model-call`. Existing tests require a failed attempt to have no model-call row. The `node-finished` error is the call-error log.
- Reopening a run applies `errorMessage` from the latest `node-finished` only. A later finish without that field clears the card text.

## Review Triage Log

- Critic 4xx leaves the target in `holding` and downstream queued. false. That is the existing hard critic failure: `an unset vision route fails the critic and leaves downstream queued` in `apps/runner/src/graphs.test.ts`. A client 4xx now takes that path instead of the counted bound.
- A later successful `node-finished` still showed an older `errorMessage` on reopen. medium. Patched: hydration keeps only the latest finish, and a canvas test covers a failed finish followed by a successful one.
- Bound exhaustion puts the provider text on the critic and drops it on reopen when the target already has an image. medium. Deferred. The live critic event still carries the text. Persisting it would append a `node-finished` the current path skips once `latestRef` is set.
- HTTP 402 still spends the critic bound and drops `error.metadata`. false. The request names 400, 401, 403, and 404. 402 stays a counted failure.
- A 200 that is not one PNG stays `The model call failed.` and is not shown. medium. Deferred. `output_format: 'png'` is requested; a provider that ignores it still hits the existing PNG check, which is not an HTTP error.
- Hosted image calls always send `output_format` and every PNG part as `input_references`, with no cap of 16. false for `output_format` (image ports accept only `image/png`). low for the cap, rejected: dropping references silently is worse, and a rejecting model now fails once with the provider text.
- New tests skip critic 4xx, 402, and non-PNG 200. low. Rejected as coverage of the deferred and false cases. The reopen path that the review found is tested.
