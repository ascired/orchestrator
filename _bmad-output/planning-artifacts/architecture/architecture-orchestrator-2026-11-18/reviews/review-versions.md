# Version and fitness review

Date checked: 2026-11-18. Scope: the Stack table and the Deferred `node:sqlite` sentence in `ARCHITECTURE-SPINE.md`. The spine was not edited.

The stack is tagged assumption. The PRD does not require these pins. This review checks that each named release exists, that the pin is the current release, and that the set fits a one-operator local DAG runner (Node, HTTP, SSE, SQLite) plus a Python image worker.

Sources used: `https://nodejs.org/dist/index.json`, `https://nodejs.org/dist/v26.13.1/docs/api/sqlite.md`, `https://www.python.org/downloads/release/python-3152/`, `https://www.python.org/downloads/release/python-31410/`, `https://www.python.org/ftp/python/`, the npm registry (`npm view` and `https://registry.npmjs.org`), and PyPI JSON (`https://pypi.org/pypi/<name>/json`).

## Pin ledger

Every committed pin exists in its registry and is that registry's current latest. Nothing in the table is fictional or behind the latest release.

| Name | Pin | Latest on 2026-11-18 | Source |
| --- | --- | --- | --- |
| Node.js | 26.13.1 | 26.13.1 (LTS Lithium) | `nodejs.org/dist/index.json`: `version` `v26.13.1`, `date` `2026-11-10`, `lts` `Lithium`, `security` true, `modules` `147`. Newer index rows are `v27.0.0-alpha.*` only. |
| TypeScript | 7.0.2 | 7.0.2 | `registry.npmjs.org/typescript`, published `2026-07-08T15:55:18.431Z`. `engines.node` is `>=16.20.0`. |
| React | 19.3.1 | 19.3.1 | `registry.npmjs.org/react`, published `2026-10-14T16:47:15.290Z`. |
| React DOM | 19.3.1 | 19.3.1 | `registry.npmjs.org/react-dom`, published `2026-10-14T16:49:10.081Z`. `peerDependencies.react` is `^19.3.1`. |
| Vite | 8.3.8 | 8.3.8 | `registry.npmjs.org/vite`, published `2026-11-11T02:49:46.387Z`. `engines.node` is `^20.19.0 \|\| >=22.12.0`. |
| @xyflow/react | 13.0.2 | 13.0.2 | `registry.npmjs.org/@xyflow/react`, published `2026-11-17T15:51:48.074Z`. `engines.node` is `>=20`. Peers: `react` `>=18`, `react-dom` `>=18`. |
| Zod | 4.6.7 | 4.6.7 | `registry.npmjs.org/zod`, published `2026-10-12T16:29:37.778Z`. |
| Hono | 4.13.19 | 4.13.19 | `registry.npmjs.org/hono`, published `2026-11-16T12:57:55.953Z`. `engines.node` is `>=16.9.0`. |
| better-sqlite3 | 13.2.0 | 13.2.0 | `registry.npmjs.org/better-sqlite3`, published `2026-11-14T09:20:22.715Z`. `engines.node` is `>=22`. |
| Python | 3.15.2 | 3.15.2 | `python.org/downloads/release/python-3152/`: title `Python 3.15.2`, release date Oct. 25, 2026, "an expedited security release and the second maintenance release of 3.15". `python.org/downloads/release/python-3153/` returned 404. `python.org/ftp/python/` lists `3.15.2/` as the newest 3.15 directory. |
| FastAPI | 0.164.0 | 0.164.0 | `pypi.org/pypi/fastapi/json`, uploaded `2026-11-18T13:09:07`, `requires_python` `>=3.11`, one `py3-none` wheel. |
| Uvicorn | 0.54.0 | 0.54.0 | `pypi.org/pypi/uvicorn/json`, uploaded `2026-09-25T06:52:35`, `requires_python` `>=3.10`, one `py3-none` wheel. |
| Pydantic | 2.14.3 | 2.14.3 | `pypi.org/pypi/pydantic/json`, uploaded `2026-11-05T09:17:02`, `requires_python` `>=3.10`. Depends on `pydantic-core==2.50.4`. |
| Pillow | 13.0.0 | 13.0.0 | `pypi.org/pypi/pillow/json`, uploaded `2026-10-16T22:15:24`, `requires_python` `>=3.11`. Wheels include `cp315`. |
| opencv-python-headless | 5.1.0.95 | 5.1.0.95 | `pypi.org/pypi/opencv-python-headless/json`, uploaded `2026-11-17T17:40:36`, `requires_python` `>=3.6`. Wheels are `cp37-abi3`, including `opencv_python_headless-5.1.0.95-cp37-abi3-win_amd64.whl`. |
| rembg | 2.0.87 | 2.0.87 | `pypi.org/pypi/rembg/json`, uploaded `2026-11-06T01:19:57`, `requires_python` `>=3.11,<4.0`, one `py3-none` wheel. |
| onnxruntime | 1.32.0 | 1.32.0 | `pypi.org/pypi/onnxruntime/json`, uploaded `2026-11-13T11:05:56`, `requires_python` `>=3.11`. Wheels stop at `cp314`. |

## Deferred claim: `node:sqlite`

The spine says `node:sqlite` is still a release candidate on Node.js 26.13.1. That matches the docs shipped with that exact build.

`https://nodejs.org/dist/v26.13.1/docs/api/sqlite.md` (same text as `https://raw.githubusercontent.com/nodejs/node/v26.13.1/doc/api/sqlite.md`):

> Stability: 1.2 - Release candidate.

The change log in that file records the move to release candidate at v25.7.0 ("SQLite is now a release candidate.") and records no later promotion to Stable. Keeping `better-sqlite3` on the stack, and leaving `node:sqlite` in Deferred, matches that status.

## Fitness

### Hono on Node 26 for HTTP and SSE

Fits. Node.js 26.13.1 satisfies Hono 4.13.19's `engines.node` of `>=16.9.0`. `hono@4.13.19` exports `./streaming` to `dist/types/helper/streaming/index.d.ts`, which exports `streamSSE` (`https://unpkg.com/hono@4.13.19/dist/types/helper/streaming/index.d.ts`).

The Node listener is a second package. `npm view @hono/node-server` reports version `2.1.9`, `peerDependencies.hono` `^4 || ^5.0.0-0`, and `engines.node` `>=20`. Hono 4.13.19 and Node 26.13.1 both satisfy that. See finding L2.

### `better-sqlite3` while `node:sqlite` stays deferred

Fits this runner. `better-sqlite3@13.2.0` declares `engines.node` `>=22`. Its `binding.gyp` at tag `v13.2.0` sets `NAPI_VERSION=10` and skips the native rebuild when a host prebuild is present. The npm tarball `better-sqlite3-13.2.0.tgz` contains `package/prebuilds/win32-x64.node` (and the matching linux and darwin binaries). The tag's `.github/workflows/build.yml` tests `node: [22, 24, 25, 26]`. The README at that tag says it requires a currently supported Node.js version and that prebuilt binaries are available for major platforms. Node 26.13.1 is the current LTS line, so this is a supported host. A synchronous SQLite library with a shipped Windows prebuild is the right shape for one local runner process while `node:sqlite` remains stability 1.2.

### React 19, Vite 8, and `@xyflow/react` 13

Fits. Vite 8.3.8 accepts Node `>=22.12.0`, which includes 26.13.1. `react-dom@19.3.1` peers `react@^19.3.1`, the same pin. `@xyflow/react@13.0.2` peers `react` and `react-dom` at `>=18` and accepts Node `>=20`, so React 19.3.1 is inside its range.

### Python 3.15 with rembg, onnxruntime, Pillow, and OpenCV

Splits. The HTTP side of the worker fits on Python 3.15.2. The background-removal side does not install there.

Fits on 3.15.2:

- FastAPI 0.164.0 wants `pydantic>=2.9.0` and, in its standard extra, `uvicorn[standard]>=0.12.0`. Pydantic 2.14.3 and Uvicorn 0.54.0 are inside those ranges. FastAPI, Uvicorn, and Pydantic publish `py3-none` wheels and accept 3.15.
- `pydantic-core==2.50.4` publishes `pydantic_core-2.50.4-cp315-cp315-win_amd64.whl` (`pypi.org/pypi/pydantic-core/2.50.4/json`).
- Pillow 13.0.0 publishes `pillow-13.0.0-cp315-cp315-win_amd64.whl`. rembg 2.0.87 wants `pillow>=12.3.0,<14.0.0`, so Pillow 13.0.0 is inside rembg's range.
- `opencv-python-headless` 5.1.0.95 publishes an abi3 wheel, `opencv_python_headless-5.1.0.95-cp37-abi3-win_amd64.whl`, and wants `numpy>=2` on Python `>=3.9`. Current numpy 2.5.5 publishes `numpy-2.5.5-cp315-cp315-win_amd64.whl`.

Does not fit on 3.15.2 (finding H1):

- onnxruntime 1.32.0 is the current latest. Its 24 release files are wheels for `cp311`, `cp312`, `cp313`, and `cp314` only. The newest Windows wheel is `onnxruntime-1.32.0-cp314-cp314-win_amd64.whl`. There is no `cp315` wheel and no source distribution on that release.
- rembg 2.0.87's `cpu` extra wants `onnxruntime>=1.23.2,<2.0.0`, so 1.32.0 is inside the version range and still uninstallable on 3.15 because of the missing wheel.
- rembg 2.0.87 also hard-requires `scikit-image>=0.26.0,<0.27.0`. Current scikit-image 0.26.0 (`requires_python` `>=3.11`) publishes wheels through `cp314` only, including `scikit_image-0.26.0-cp314-cp314-win_amd64.whl`, and no `cp315` wheel. scipy 1.18.1 does publish `cp315`, so the scientific stack is blocked specifically at scikit-image and onnxruntime.

Python 3.14.10 is a real release (`python.org/downloads/release/python-31410/`, release date Oct. 25, 2026; `python.org/ftp/python/3.14.10/` is the newest 3.14 directory). onnxruntime 1.32.0 and scikit-image 0.26.0 both publish `cp314` `win_amd64` wheels. FastAPI, Uvicorn, Pydantic, Pillow, and opencv-python-headless all accept 3.14 under the `requires_python` values quoted above.

## Findings

### H1 — high. Python 3.15.2 cannot install the rembg plus onnxruntime worker

`rembg` 2.0.87 allows Python 3.15 (`requires_python` `>=3.11,<4`), and its version ranges accept onnxruntime 1.32.0 and Pillow 13.0.0. The install still fails on CPython 3.15: PyPI's onnxruntime 1.32.0 files stop at `onnxruntime-1.32.0-cp314-cp314-win_amd64.whl`, and rembg's hard dependency scikit-image 0.26.0 stops at `scikit_image-0.26.0-cp314-cp314-win_amd64.whl`. Pillow, pydantic-core, numpy, and scipy already ship `cp315` Windows wheels, so the pin is ahead of the two packages rembg needs for background removal.

Fix: change the Python pin from 3.15.2 to 3.14.10. Leave FastAPI, Uvicorn, Pydantic, Pillow, opencv-python-headless, rembg, and onnxruntime on the current pins; those pins are inside each other's ranges and have 3.14 wheels or pure-Python wheels. The other allowed fix is to move the `rembg` and `onnxruntime` rows to Deferred and keep Python 3.15.2 for a Pillow and OpenCV worker. There is no newer onnxruntime pin to switch to: 1.32.0 is the latest and it has no `cp315` wheel.

### L1 — low. The `rembg` cli extra rejects the pinned Uvicorn

rembg 2.0.87 declares `uvicorn>=0.40.0,<0.41.0` with `extra == "cli"`. The stack pins Uvicorn 0.54.0. Installing `rembg[cli]` in the worker environment conflicts with that pin. The library dependency and the `cpu` extra do not cap Uvicorn. The `cpu` extra's `onnxruntime>=1.23.2,<2.0.0` accepts onnxruntime 1.32.0.

Fix: keep both pins. Depend on `rembg` plus the pinned `onnxruntime` (the `cpu` extra is the matching extra). Leave `rembg[cli]` unused, because this worker already has its own FastAPI and Uvicorn.

### L2 — low. Node HTTP needs `@hono/node-server`, which is not pinned

Hono 4.13.19 exports `streamSSE` and declares Node `>=16.9.0`. It does not export a Node listener. `npm view @hono/node-server` reports 2.1.9, peer `hono@^4`, and Node `>=20`, which matches Hono 4.13.19 on Node 26.13.1.

Fix: add a stack row for `@hono/node-server` at 2.1.9. Leave the Hono pin at 4.13.19.

## Verdict

Verdict: GAPS — 0 critical, 1 high.
