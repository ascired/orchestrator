---
title: 'Produce one icon from an instruction'
type: 'feature'
created: '2026-11-25'
status: 'done'
route: 'dispatch'
baseline_commit: 'fe713b0e51b93c959e548f423473660a998398b1'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The graph canvas and runner only execute `game.text` nodes, stubbing image-output nodes with a 1×1 test PNG and lacking `game.icon`, `image`-tier gateway routing, and an image compare view in the inspector.

**Approach:** Register `game.icon` in `packages/pack-game`, extend `packages/contracts`, `packages/core/src/gateway.ts`, and `apps/runner` to route, cache, and concurrency-limit `image` tier calls, and add a media-type-keyed `image` compare with image style exemplars in `apps/web`.

## Boundaries & Constraints

**Always:**
- `game.icon` has `targetMediaType: null`, no `split`, optional `image` in port, required `image` out port, and JSON Schema draft 2020-12 with `instruction` (string) only.
- Gateway `parts` entries have strictly one key (`text` or `sha256`); `game.icon` passes `{ text: instruction }`, pinned bible `{ sha256 }` (if present), `image/png` exemplars `{ sha256 }` in start order, and connected input `{ sha256 }` (if present).
- Runner sets `meta.canonChecked` to `'yes'` when bible is pinned or `'no'` when null; pack sets no other `meta` keys and stores no identity score.
- `image` compare in `apps/web` is keyed by media type `image`, shows native size (IBM Plex Mono 13px weight 400) and magnified view beside `style exemplar` images, uses `surface-raised`, 1px `line`, 4px corners, no drop shadow, ≥24×24 CSS px controls, reduced-motion compliance, and keeps resting inspector at 360px.

**Never:**
- Never register `game.portrait` or `game.pixel`, add SQLite tables, change the scheduler, or implement `apps/worker` ops.
- Never import `@orchestrator/core` in `packages/pack-game` or `@orchestrator/pack-game` in `apps/web`.
- Never report geometry ops (`crop`, `resize`, `center`, `palette`, `pixel-grid`, `atlas`, `remove-background`), `"Same person is your call."`, or an identity score.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Happy path (`game.icon`) | Valid `instruction`, optional `image` input, optional bible, `image/png` exemplars | Calls `callGateway` on tier `image`; publishes 1 `image/png` ref with `meta.canonChecked` | N/A |
| Bad gateway count | Gateway returns 0 or >1 refs / non-image payload | Execution fails; no output ref published | `GatewayError('bad-result', ...)` -> `failed` |
| Local `image` route | Snapshotted `image` route is `local` | Calls `route.baseUrl`, skips OpenRouter, cost `'0'`, currency `null`, uses `image` concurrency limit | Network/bad JSON -> `failed` |
| OpenRouter missing key | `image` route is `openrouter`, credential null/empty | Fails before opening any socket | `GatewayError('credential-missing', ...)` |
| OpenRouter with key | `image` route is `openrouter`, credential set | Stores tier `image`, `openrouter`, decimal cost string, currency or null, integer/null tokens | HTTP error -> `failed` |
| Unset `image` route | `image` route is `null` | Fails without guessing host or opening socket | `GatewayError('route-unset', ...)` -> `failed` |
| Cache hit | Same `typeId`, `config`, inputs, bible version, image exemplars, `image` route binding | Copies stored ref, cost `'0'`, status `cached`, pack not called | Corrupt/missing cached blob -> recompute |
| Blob checksum / unpinned | Missing/corrupt PNG bytes or `canonChecked === 'no'` | Displays `"Checksum did not match."` (not image) or `"Not canon-checked."` | Refused blob never rendered |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` -- Extend `gatewayRequestSchema` (`tier: z.enum(['text', 'vision', 'image'])`), `GatewaySuccess` / `ExecutionContext.callGateway` return type for optional `text` or image bytes/ref, and `pngArtifactRefSchema` / `artifactMetaSchema` compatibility.
- `packages/core/src/gateway.ts` -- Extend `createGateway` (`imageRoute`, `pngExemplarSha256s`) to support `tier === 'image'` (POST to local `baseUrl` or OpenRouter, decode base64 PNG / image URL, write via `writeBlob`, return `sha256`, `byteLength`, cost/tokens).
- `packages/pack-game/src/index.ts` -- Register `game.icon` alongside `game.text`; implement `runGameIcon` using `context.callGateway({ tier: 'image', ... })`. Reuse `schemaDialect`; do not import `@orchestrator/core`.
- `apps/runner/src/server.ts` -- Replace `testPng` stub in `launchTextRun` (L1265–1277) with `imageRoute` snapshot, `image` concurrency permit, `game.icon` cache key/lookup, `runGameIcon` execution, and `meta.canonChecked` stamping.
- `apps/runner/src/blobs.ts` -- Ensure `blobs.read(sha256)` detects `pngMediaType` via `pngSignature` for generated PNGs (not only exemplars).
- `apps/web/src/canvas.tsx`, `apps/web/src/styles.css` -- Load `image/png` exemplar data URLs for `game.icon`, render `"style exemplar"` previews (omitting text exemplars), decode `image/png` artifacts in `openArtifact` with SHA-256 verification, and add media-type-keyed `image` compare (native size + magnified, reduced-motion, 24×24 controls).

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- Allow `'image'` in `gatewayRequestSchema` and update `ExecutionContext.callGateway` return contract -- Enables type-safe `image` tier gateway calls across core, pack, and runner.
- [x] `packages/core/src/gateway.ts` -- Add `tier === 'image'` support in `createGateway` with `imageRoute` validation, `pngExemplarSha256s` matching, PNG blob writing, and unit tests in `packages/core/src/run.test.ts` -- Satisfies local/OpenRouter/unset/credential-missing routing rules.
- [x] `packages/pack-game/src/index.ts` -- Register `game.icon` and implement `runGameIcon` plus unit tests in `packages/pack-game/src/index.test.ts` -- Produces one `image/png` ref per instruction without `split` or geometry ops.
- [x] `apps/runner/src/blobs.ts` & `apps/runner/src/server.ts` -- Sniff PNG mediaType on `blobs.read`, wire `imageRoute` + `image` concurrency permit + `game.icon` caching + `meta.canonChecked` in `launchTextRun`, and add integration tests in `apps/runner/src/graphs.test.ts` -- Replaces `testPng` stub with real `game.icon` execution.
- [x] `apps/web/src/canvas.tsx` & `apps/web/src/styles.css` -- Render `image/png` style exemplars on `game.icon`, verify/display PNG artifacts, implement media-type-keyed `image` compare (native + magnified), and add tests in `apps/web/src/canvas.test.ts` -- Delivers inspector UX for icon comparison.

**Acceptance Criteria:**
- Given `game.icon` is placed and saved, when reopened, then `instruction` and `position` match, text edges are refused with `"That output does not match the next input."`, and `core.critic-vision` can target it.
- Given `game.icon` is focused, when Enter is pressed, then the inspector opens (360px wide); when Esc is pressed, focus returns to the node.

## Implementation Notes

## Spec Change Log

## Review Triage Log

| Layer | Location | Verdict | Evidence |
|-------|----------|---------|----------|
| edge-case-hunter | `packages/core/src/gateway.ts:255-261` | `medium` | `response.arrayBuffer()` is outside `try/catch`, so a stream abort throws a raw error instead of `GatewayError('bad-result', ...)`. |
| edge-case-hunter / blind-hunter | `packages/core/src/gateway.ts:193-199` | `medium` | `isPng` only checks the 8-byte signature, whereas `canvas.tsx` requires `IHDR` and non-zero dimensions (`>= 24` bytes), allowing truncated PNGs to pass gateway validation. |
| blind-hunter | `packages/core/src/gateway.ts:92` | `false` | `GatewayError.code` is `'route-unset'`, which callers inspect; error text is internal. |
| blind-hunter | `packages/core/src/gateway.ts:248-264` | `low` | Parameterized data URLs and SSRF/size limits on operator-configured routes are non-trivial guards for an unlikely everyday case. |
| blind-hunter | `apps/runner/src/blobs.ts:116-120` | `false` | Blob store only admits text or PNG blobs (`storeExemplar` and `createGateway`), so non-PNG blobs are UTF-8 text. |
| blind-hunter | `apps/runner/src/server.ts:1118,2134` | `false` | `localLimit` is intentionally per-run (matching `text` tier), and `tier-routes.ts` validates `concurrency` as a positive integer. |
| blind-hunter | `apps/runner/src/server.ts:1292,1316` | `false` | Matches `game.text` pattern (`launchTextRun` catches thrown errors as node failure, `misses.delete` runs before execution, `runGameIcon` calls `callGateway` once). |
| blind-hunter | `apps/runner/src/server.ts:1270-1365` | `false` | `fixture.image` intentionally stays on `testPng` for Epic 1 tests, and `game.icon` cache keys include `typeId: 'game.icon'`. |
| blind-hunter | `apps/web/src/canvas.tsx:702-714` | `false` | Spec and AC explicitly require `"Checksum did not match."` when bytes are corrupt or invalid. |
| blind-hunter | `apps/web/src/canvas.tsx:2610-2720` | `low` | Cosmetic JSX duplication and `imageZoom` persistence across nodes do not cause user or developer harm. |
| blind-hunter | `packages/core/src/gateway.ts:298`, `apps/web/src/canvas.tsx:3140` | `low` | Byte-by-byte base64 encoding for small icons has negligible everyday impact. |
| blind-hunter | `packages/pack-game/src/index.ts:107-130` | `false` | Matches `runGameText`; schema validates `instruction` as string and port rules enforce `image` mediaType. |
| verification-gap | `packages/core/src/run.test.ts:504-562` | `medium` | Outgoing `tier: 'image'` `init.body` (`modalities`, `imageContent`) and `Authorization` header are not asserted. |
| verification-gap | `packages/core/src/run.test.ts:504-614` | `medium` | `resolveImageBytes` HTTP/HTTPS fetch and `choices[0].message.content` image extraction have no test coverage. |
| verification-gap | `apps/web/src/canvas.test.ts:4728-4861` | `medium` | `.image-zoom-button` (`2x`/`8x`) clicks, `aria-pressed`, and magnified `width`/`height` are never exercised. |
| verification-gap | `apps/runner/src/graphs.test.ts:6427-6534` | `medium` | `game.icon` retry path (`shouldSkipLookup` and `misses` forwarding with `core.critic-vision`) is unverified. |
| verification-gap (other) | `apps/runner/src/server.ts:2019-2047` | `medium` | `recoveredOutput` rejects `pngMediaType` and requires `isTextKind(execution.config.kind)`, returning `null` for completed/cached `game.icon` nodes on resume/retry. |

## Verification

**Commands:**
- `npm run typecheck` -- expected: all workspace typechecks exit 0.
- `npm test` -- expected: all workspace test suites pass with 0 failures.
