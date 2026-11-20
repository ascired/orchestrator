---
title: 'Pin a World Bible and attach exemplars'
type: 'feature'
created: '2026-11-20'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '2c8defa572785358eca8d5d995fe15c118913211'
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Tai cannot store a World Bible version or the letters and images he will use as style exemplars, so a later run has nothing to pin and nothing to match.

**Approach:** The runner stores those bytes once, beside its database, and returns a version id or an artifact ref. The canvas holds the chosen version and the exemplar order until the next start. Save does not.

## Boundaries & Constraints

**Always:** One file per lowercase hex SHA-256 under `blobs/`, beside `runner.sqlite`. The runner hashes the bytes and ignores a hash from the canvas. The same bytes are one file. Pack code does not write `blobs/`. The graph stays `schemaVersion`, `id`, `name`, `nodes`, and `edges`. No directory scan, no run, and no model call.

Store bible version takes UTF-8 text and a label that is non-empty after trim. It returns a new lowercase UUID. The ref is `text/plain; charset=utf-8`. The same text and a new label return a new id and no second file. A non-text body or an empty label writes nothing, leaves `blobs/` unchanged, and returns `invalid-blob` with "That cannot be stored." The bible table is version id, label, and sha256. The version list is newest first.

The World Bible control is one canvas control: surface `#FFFFFF`, 1px `#767C88`, 8px padding, 4px corners. The label is IBM Plex Sans 12px weight 600. The version name is IBM Plex Sans 14px weight 400 in `#1B1E23`. It is the first tab stop, before Save. While versions are still being read, they are not shown as absent. None is the first choice, then the versions newest first. Tai chooses one version or none. Storing a version does not change that choice. The choice stays on the canvas until the next start and is absent from the saved graph.

Store exemplar accepts UTF-8 text or a PNG and returns `{ sha256, mediaType, byteLength }`. Text is `text/plain; charset=utf-8`. A PNG is `image/png`. Any other payload is refused with `invalid-blob` and "That cannot be stored." and is not listed. List exemplars returns each sha256 once, first-stored order, hashes unsorted. The exemplar table is sha256, media type, and byte length. No other blob is a bible version or an exemplar.

The exemplar list is on the canvas, after the bible control and before Save. It shows every stored exemplar in first-stored order, each row the media type and byte length. A file upload sends those bytes. Choosing a row appends its sha256. Choosing it again does not add a second entry. Remove drops that sha256. That ordered list is for the next start and is not a graph field. The `game.text` inspector shows the selected text exemplars and not the selected PNGs. Each text exemplar's accessible name is "style exemplar". A read with missing bytes or a bad hash says "Checksum did not match." and is not shown as the stored file.

**Never:** A pin or exemplar list on the graph. Start, Export, a scan, a run, or a model call. Tailwind, a UI kit, or a route into `docs/engineering-record.md`. Pack code writing blobs. Sorted exemplar hashes. A PNG exemplar inside the `game.text` inspector.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Store bible | UTF-8 text, non-empty label | New lowercase id, one file, one row | N/A |
| Same text, new label | Same text, other label | New id, same file, two rows | N/A |
| Bad bible | Non-text, or label empty after trim | No new file. `blobs/` unchanged. The pin stays | `invalid-blob`, "That cannot be stored." |
| Store exemplar | UTF-8 text or a PNG | One ref, listed once, first-stored order | N/A |
| Same exemplar | Those bytes again | Same ref, no second file or row | N/A |
| Other bytes | Not text and not a PNG | Not stored, not listed | `invalid-blob`, "That cannot be stored." |
| Choose exemplar | A row, then the same row, then Remove | The sha256 is appended once, then dropped | N/A |
| Bad read | Missing file or hash mismatch | Bytes are not shown | "Checksum did not match." |
| Save | A pin and a selected exemplar | Document has neither | N/A |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/graph.ts` — add the routes to `graphCommands`. Do not extend `graphSaveSchema`. `errorBody` stays `{ error: { code, message } }`.
- `packages/contracts/src/index.ts` — export the new symbols. Web imports this package only.
- `apps/runner/src/graphs.ts` — `createGraphStore` stays `graphs`. `randomUUID()` mints ids.
- `apps/runner/src/server.ts` — data dir is `ORCHESTRATOR_DATA` or `./data`, file `runner.sqlite`. `createApp` gains the blob store. Keep save, list, open, and node types. CORS already allows GET and POST.
- `apps/runner/src/graphs.test.ts` — `setup()` plus the two asserts that the only table is `graphs`. A fresh `start` lists only `runner.sqlite` until a write.
- `packages/pack-game/src/index.ts` — `register` only. No filesystem.
- `apps/web/src/api.ts` — extend `GraphClient`. Reuse `GraphRequestError`.
- `apps/web/src/canvas.tsx` — Save is first in `.toolbar`. `saveBody` is the graph only. Pin and sha256 list are canvas state. `listMessage` is null while loading.
- `apps/web/src/canvas.test.ts` — grow the `GraphClient` mock. Assert tab order, save body, text exemplars, and no PNG.
- `apps/web/src/styles.css` — label type is already 12px/600. Leave the 360px inspector and the toolbar buttons.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/graph.ts` -- add the five commands and their schemas
- [x] `apps/runner/src/server.ts` -- blobs, both tables, and the routes; refuse before creating `blobs/`
- [x] `apps/runner/src/graphs.test.ts` -- second label, bad bible, exemplar order, checksum, save without a pin
- [x] `apps/web/src/api.ts` -- call the commands through `graphCommands`
- [x] `apps/web/src/canvas.tsx` -- bible control, exemplar list before Save, pin unchanged by store, `game.text` text preview
- [x] `apps/web/src/styles.css` -- the bible control's box and type
- [x] `apps/web/src/canvas.test.ts` -- first tab stop, pin omitted from save, append once, text shown, PNG hidden, checksum sentence

**Acceptance Criteria:**
- Given a fresh data directory, when a bible and an exemplar are stored, then `blobs/` has one file per distinct byte string and the saved graph has no pin.
- Given the version list is still loading, when the control is shown, then versions are not shown as absent, and a bad exemplar read says "Checksum did not match."

## Implementation Notes

## Spec Change Log

## Review Triage Log

- `low` — rejected. `writeOnce` keeps an existing `blobs/<sha256>` file, and a stored exemplar row returns before the disk is checked. A torn or deleted file then stays unreadable. That takes a crash or a deleted file, and repairing it adds a hash compare the same-bytes rule does not ask for.
- `low` — rejected. After a successful store, a failed list reload leaves the new version or exemplar out of the open canvas, and two overlapping stores can apply an older list last. Both need the follow-up read to fail or to return out of order on this local runner, and closing that adds an in-flight lock.
- `low` — rejected. `noticeFrom` says "The graph could not be saved." for a non-`GraphRequestError`, and a successful store clears the current notice. A dropped connection is not the everyday path, and a separate sentence would be a new branch. Clearing the notice after success matches save.
- `low` — rejected. A non-`BlobStoreError` on store or read becomes HTTP 400, and the file write is not in the same transaction as the insert. Disk failure is not the invalid-body case, and a transaction is more than the refusal the spec names.
- `false` — Every preview `readBlob` failure is shown as "Checksum did not match." The frozen row and the design notes require that sentence and no bytes.
- `medium` — A style exemplar is a paragraph with no `white-space` rule, so a letter's line breaks collapse and a long line can leave the 360px inspector. Patch.
- `false` — Choice order, equal-length rows, duplicate labels, and a Remove name of "Remove" match the spec: the list is first-stored media type and byte length, the version name is the label, and Remove drops that sha256.
- `low` — rejected. The toolbar stays one row, and Store, the file input, and the choose button do not reuse the 24px secondary rule. The frozen box is the bible control, Remove already uses that treatment, and the row fit on the live canvas. Wrapping it is new layout.
- `low` — rejected. The version select is omitted while the list is unread, so the file input can be first until that list returns. The spec forbids showing versions as absent during that read. A failed list has no retry control; the design notes require only "Couldn't read the list."
- `false` — A PNG is the eight-byte signature `89504e470d0a1a0a`. That is the design note, and the tests build bodies that way.
- `low` — rejected. Bible text and exemplar bytes have no size cap. The story stores a letter or a PNG on this machine, and a cap would be a new limit.
- `false` — Sprint status stays `in-progress` while the spec is `in-review`. This step sets the spec status and does not sync the sprint file. The code map's "Save is first" and "only table is graphs" lines are the prior asserts this story keeps; `start()` still lists only `runner.sqlite` until a write.
- `low` — rejected. Same torn-file claim as the first row, for a hash that does not match the bytes on disk.
- `low` — rejected. Same missing-file claim: an exemplar row whose file is gone returns the old ref.
- `low` — rejected. Same list-reload claim for a bible store.
- `low` — rejected. Same list-reload claim for an exemplar upload.
- `low` — Removing a chosen text exemplar leaves its preview on screen until the remaining reads finish, because the effect does not drop that sha256 before `await`. Patch.
- `low` — rejected. A preview read that never settles blocks later exemplars. A hung local read is not the everyday path, and a timeout is a new guard.
- `low` — rejected. Same unbounded bible body as the size-cap row.
- `low` — rejected. Same unbounded exemplar body as the size-cap row.
- `patch` — A failed exemplar list is unverified. `loadExemplars` sets `failed` and the control hides `.exemplar-list` and `.exemplar-file`, but no canvas test rejects `listExemplars`. The filed check is the missing assertion. Patch.
- `patch` — `listBibleVersions` and `listExemplars` throw on a failed or unparsed list, and the only client test calls them on HTTP 200. Returning `[]` on a 500 would still pass. Patch.
- `patch` — `uploadExemplar` keeps the current rows and sets the notice when `storeExemplar` throws, and no canvas test rejects that call. Clearing the list in the catch would still pass. Patch.

## Design Notes

Commands: `POST /bible-versions` JSON `{ label, text }`, `GET /bible-versions` as `{ versions: [{ id, label, sha256 }] }` newest first, `POST /exemplars` raw bytes, `GET /exemplars` as `{ exemplars: [{ sha256, mediaType, byteLength }] }` first stored, `GET /blobs/:sha256`. Tables: `bible_versions(id, label, sha256)`, `exemplars(sha256, media_type, byte_length)`. `blobs/` is created on the first successful write. A refusal is HTTP 400.

The bible hash is the UTF-8 of string `text`. Empty text is allowed. A PNG is the eight-byte signature `89504e470d0a1a0a`; any other fatal-UTF-8 body is text. The client does not send a media type. A bad read returns the checksum sentence and no bytes. The pin and the sha256 list survive open and save. A failed list says "Couldn't read the list." A ready empty bible list shows none and no names. Remove uses the same secondary treatment as Save.

## Verification

**Commands:**
- `npm test` -- expected: a second label adds no second file, a refusal leaves `blobs/` unchanged, exemplar order is insertion order, and save omits the pin
- `npm run typecheck` -- expected: web, runner, contracts, core, and pack-game typecheck
