---
title: 'Route each tier outside the graph'
type: 'feature'
created: '2026-11-21'
status: 'done'
baseline_commit: '595f30ac58a0d39142436260e69b1a683a7c6827'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Tai cannot point text, image, or vision at a local endpoint or at OpenRouter, or clear the OpenRouter credential. A move to the Ubuntu VPS would have to edit the graph, and a hosted call could leave without a key.

**Approach:** The runner stores each tier route and one credential in its database. The canvas panel reads and replaces those rows. The saved graph stays the document it already is. This story does not call a model.

## Boundaries & Constraints

**Always:** Tier names are `text`, `image`, and `vision`. A fourth name is refused. `mode` is `local` or `openrouter`. A local target is an absolute `http` or `https` URL with a host and no userinfo. An OpenRouter target is a non-empty model id. A local route stores an integer concurrency of 1 or more; an omitted limit is 1. An OpenRouter route stores no concurrency. Setting a tier replaces that tier. Nothing is seeded. The new tables are the tier-route table and one credential row. The secret is written or removed only in the runner database. A route read returns `credentialPresent` and not the secret. These commands do not put the secret in a response or on stdout. An empty secret writes nothing.

The panel opens from Tier routes on the canvas. The sheet is `#FFFFFF`, a 1px `#767C88` line, 16px padding, and 4px corners. Body text is IBM Plex Sans 14px weight 400. Tier names are 12px weight 600. After a successful read, all three tiers are listed. `local` is `#1E4D78` and `OpenRouter` is `#5C3D7A`, and those colors are not used on a node, an artifact, or a gate action. A missing row is `unset`. No budget control and no hosted-cost line. Focus starts on text. Tab reaches text, image, vision, Clear credential, and then the OpenRouter credential field. Enter on a tier sends that row. Enter on Clear credential clears the secret. The credential field is empty whenever the panel is shown. Enter in that field stores the secret, and the stored secret is not filled back in. Esc closes and returns focus to Tier routes.

Until the read finishes, tiers are not shown as unset and the missing-credential sentence is not shown. A failed read says "Couldn't read the list." When the credential is absent, the panel says "OpenRouter credential is missing. Local Tiers are still running." in an assertive live region, without moving focus. When it is present, that sentence is hidden. Clear leaves the routes. Save still writes only `schemaVersion`, `id`, `name`, `nodes`, and `edges`. The routes stay in `runner.sqlite`.

**Never:** A route, model id, or credential on the graph. A seeded route. A second hosted provider. A socket, a gateway, a run, or a budget stop. Tailwind, a UI kit, or a route into `docs/engineering-record.md`. Pack code reading the credential. Tier tables inside `createGraphStore`. CORS methods other than GET and POST.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Set local | `text`, `local`, absolute http(s) URL, concurrency omitted or 2 | One row; omitted limit stored as 1; previous row replaced | N/A |
| Set OpenRouter | `vision`, `openrouter`, model id, concurrency present or absent | One row, no concurrency stored | N/A |
| Bad route | Fourth tier, relative URL, userinfo, empty model id, or concurrency below 1 | No new row | `invalid-route`, "That route cannot be stored." |
| Secret | Non-empty secret, then a route read, then clear | `credentialPresent` flips true then false. The secret is never in the body or the field. Routes remain | Empty secret: `invalid-credential`, "That credential cannot be stored." |
| Panel | Read finished; credential absent, then present | Three tiers. The missing-credential sentence, then not | Unread is not `unset`. Failed read: "Couldn't read the list." |
| Save / no call | Routes and a secret stored | Saved document has none of them. `fetch` is not called | N/A |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` — add four commands to `graphCommands`. Leave `graphSaveSchema` and `errorBody`. Add `invalid-route` and `invalid-credential` to `errorCodes`. Do not add `credential-missing`.
- `packages/contracts/src/index.ts` — export the new symbols. Web imports this package only.
- `apps/runner/src/graphs.ts` — `createGraphStore` stays the `graphs` table. No tier tables here.
- `apps/runner/src/tier-routes.ts` — new `createTierRouteStore`: `tier_routes(tier, mode, target, concurrency)` and `openrouter_credential(id, secret)` with the single id `1`.
- `apps/runner/src/server.ts` — `createApp` takes the store and registers the commands with `app.on`. `start` constructs it beside `createBlobStore`. CORS stays GET and POST.
- `apps/runner/src/graphs.test.ts` — extend here. Keep the `createGraphStore`-only asserts that the only table is `graphs`. A fresh `start` still lists only `runner.sqlite` until a blob write.
- `packages/pack-game/src/index.ts` — `register` only.
- `apps/web/src/api.ts` — extend `GraphClient` and `createRunnerClient`. Reuse `GraphRequestError`.
- `apps/web/src/canvas.tsx` — add Tier routes after Graphs. Copy the Graphs open, focus, and Esc pattern (`listOpen`, `panelRef`, `closeList`). The credential field follows Clear credential and is never filled from a read. `saveBody` stays the graph.
- `apps/web/src/canvas.test.ts` — tab order through the credential field, the sentence, colors, save body, Esc focus, and a secret that is not refilled.
- `apps/web/src/styles.css` — add `--local` and `--hosted`. The sheet is raised, 16px, 4px. Tier names use the `.field-label` treatment. Do not restyle `.graphs-panel`.
- `apps/web/src/canvas-model.test.ts` — the token test lists hex colors. Add the two route colors and assert they are not on a node rule.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- add the four commands and their strict schemas
- [x] `apps/runner/src/tier-routes.ts` -- both tables, replace-on-set, and the one credential row
- [x] `apps/runner/src/server.ts` -- register the routes; refuse before any write
- [x] `apps/runner/src/graphs.test.ts` -- bad route, omitted limit, no OpenRouter concurrency, secret absent, clear leaves routes, save omits them, `fetch` unused
- [x] `apps/web/src/api.ts` -- call the commands through `graphCommands`
- [x] `apps/web/src/canvas.tsx` -- panel, three tiers, Clear credential, the empty credential field, focus, and Esc
- [x] `apps/web/src/styles.css` -- sheet, label, and the two route words
- [x] `apps/web/src/canvas.test.ts` -- tab order, unset, the sentence, colors off the node, save body, secret not refilled
- [x] `apps/web/src/canvas-model.test.ts` -- both hex values exist and are not a node background

**Acceptance Criteria:**
- Given a fresh data directory, when a local route and a secret are stored, then `runner.sqlite` holds them, the secret is not in a route read, and the saved graph has no endpoint, model id, credential, or tier.
- Given the panel is open and the credential is missing, when the read has finished, then the three tiers are listed and the panel says "OpenRouter credential is missing. Local Tiers are still running."

## Implementation Notes

## Spec Change Log

## Review Triage Log

- Blind: mode and concurrency are outside the tab order. Verdict: low. The frozen tab order is text, image, vision, Clear credential, then the credential field, and the select stays pointer-operable. Rejected: putting those controls in the tab order would edit that sentence.
- Blind: Enter on an open mode select saves the previous mode. Verdict: medium. `onRoutesKeyDown` calls `preventDefault` and `sendTier` for every Enter inside a tier row, so the select never applies the highlighted option. The unset choice and an unsaved draft are not defects: `mode` is only `local` or `openrouter`, and the sheet shows what was typed. Route: patch.
- Blind: a non-numeric local limit is stored as 1. Verdict: medium. `Number("2abc")` and `Infinity` become `null` in JSON, and `storedRoute` treats `null` like an omitted limit. No upper bound is specified, so a huge integer is not a defect. Route: patch.
- Blind: OpenRouter with concurrency below 1 still writes. Verdict: false. The OpenRouter matrix row stores one row and no concurrency whether the field is present or absent, and the integer rule is stated for a local route.
- Blind: a late read or save overwrites newer input. Verdict: low. The handlers apply whichever response returns, including after another open. Rejected: on loopback this is unlikely in everyday use, and a generation guard adds branches. The graph list this story copies has the same shape.
- Blind: a missing tier store is reported as a bad route, and clear pretends the key is gone. Verdict: false. `start` always builds the store. The optional argument exists so `createGraphStore` tests still see only the `graphs` table, and those tests never call these routes.
- Blind: route failures reuse the graph notice, a storage throw is worded as a validation error, and the failed read has no live region. Verdict: low. A down runner shows "The graph could not be saved.", and a SQLite throw on clear says the credential cannot be stored. The failed-read sentence is the one the spec requires; only the missing-credential sentence is specified as a live region. Rejected: everyday use does not hit those throws, and a separate message adds a branch.
- Blind: the tables do not enforce the route rules, and one bad row hides the list. Verdict: false. `storedRoute` refuses before `set`. These commands do not write a bad row, and the secret is specified as a database value.
- Blind: a foreign origin can change a route or the credential. Verdict: high. A browser sends a body-less POST, and `text/plain` JSON, without a preflight, and the handlers still run. Deferred: this is the runner's existing origin policy. The origin test only checks that a foreign origin does not receive `Access-Control-Allow-Origin`, and graph save parses JSON the same way. This story was required to keep CORS to GET and POST. Closing it needs a runner-wide gate and a status the spec does not name.
- Blind: a local URL with surrounding spaces is refused while the model id is trimmed. Verdict: false. The design note says not to rewrite a valid URL. A padded string is not an absolute URL, so the refusal is the bad-route rule.
- Edge: local concurrency text that parses as NaN or Infinity is stored as 1. Verdict: medium. Same defect as the non-numeric limit above.
- Edge: Enter on an open mode select drops the highlighted option. Verdict: medium. Same defect as Enter on the mode select above.
- Edge: an older tier-route read finishes after a newer one. Verdict: low. Same race as the late read above. Rejected for the same reason.
- Edge: a tier field changes while its save is in flight. Verdict: low. The response writes the saved target back over a newer keystroke. Rejected: unlikely on loopback, and a save token adds a branch.
- Edge: credential text changes while store or clear is in flight. Verdict: low. A late success clears the field or sets presence from the older call. Rejected: unlikely on loopback, and the field is specified to clear after a successful store.
- Verification: an https local target is never stored in a test. Verdict: medium. `localTarget` allows `https`, and every local-route assertion uses `http`, so an http-only check would still pass. Route: patch.
- Verification: replacing a local tier with OpenRouter is not asserted to clear concurrency. Verdict: medium. The upsert assigns `excluded.concurrency`, but no test sets the same tier to local and then OpenRouter. A `COALESCE` update would keep the old limit and the current tests would pass. Route: patch.
- Verification: the web client is not shown forwarding a concurrency number. Verdict: medium. `setTierRoute` copies `concurrency` only when it is present, and the API test posts a body without it. Deleting that copy would leave the panel's limit at 1 while the suites pass. Route: patch.
- Verification: a blank local limit and the saved draft are not asserted on the panel. Verdict: medium. An empty box omits `concurrency`, and a success writes the saved target back, but the Enter test types `2` and never reads the inputs after the response. Route: patch.
- Verification: a secret typed and not stored is not asserted empty on the next open. Verdict: medium. `openRoutes` clears the draft, and the Enter test only reopens after a successful store. Removing those clears would leave the secret in the field and the current tests would pass. Route: patch.
- Verification: a refused route or credential write is not asserted on the notice. Verdict: medium. The catch calls `setNotice`, and the new canvas tests only resolve the mocks. Emptying the catch would leave a refusal with no notice and the tests would pass. Route: patch.
- Verification other: `2abc` is stored as 1. Verdict: medium. Same defect as the non-numeric limit above. The bad-route test only posts numeric `0` and `1.5`.

## Design Notes

`POST /tier-routes` takes `{ tier, mode, target, concurrency? }`. `GET /tier-routes` returns `{ routes, credentialPresent }` for stored rows only; the canvas supplies `unset`. `concurrency` is a number on a local row and null on OpenRouter. `POST /openrouter-credential` takes `{ secret }`. `POST /openrouter-credential/clear` deletes that row and succeeds when it is already gone. A refusal is HTTP 400. Trim the model id and the secret. Do not rewrite a valid URL. The credential input is `type="password"`, labeled "OpenRouter credential", and cleared after a successful store.

## Verification

**Commands:**
- `npm test` -- expected: a bad route writes nothing, an omitted local limit is 1, an OpenRouter row has no concurrency, a route read has no secret, and save omits the route
- `npm run typecheck` -- expected: web, runner, contracts, core, and pack-game typecheck
