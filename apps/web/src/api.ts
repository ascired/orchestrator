import {
  bibleVersionListSchema,
  bibleVersionPath,
  bibleVersionSchema,
  blobPath,
  credentialPresenceSchema,
  decideResultSchema,
  decideRunPath,
  deleteArtifactResultSchema,
  deleteGraphPath,
  deleteRunPath,
  exportResultSchema,
  exportRunPath,
  editAndRerunPath,
  editAndRerunResultSchema,
  errorBodySchema,
  exemplarListSchema,
  exemplarPath,
  exemplarRefSchema,
  graphCommands,
  graphDocumentSchema,
  graphListSchema,
  listRunsPath,
  nodeTypeListSchema,
  openGraphPath,
  openRunPath,
  openRunResultSchema,
  raiseTheBoundPath,
  raiseTheBoundResultSchema,
  retryExecutionResultSchema,
  retryRunPath,
  runEventsPath,
  runListSchema,
  startRunResultSchema,
  statusEventSchema,
  tierRouteListSchema,
  tierRouteSchema,
  type BibleVersion,
  type ChecklistItem,
  type CredentialPresence,
  type ExemplarRef,
  type GraphDocument,
  type GraphSave,
  type GraphSummary,
  type NodeTypeEntry,
  type OpenRunResult,
  type RunSummary,
  type StartRunBody,
  type StatusEvent,
  type TierRoute,
  type TierRouteList,
} from '@orchestrator/contracts'

export const runnerBaseUrl = 'http://127.0.0.1:8787'

export class GraphRequestError extends Error {
  readonly code: string
  readonly nodeId?: string

  constructor(code: string, message: string, nodeId?: string) {
    super(message)
    this.name = 'GraphRequestError'
    this.code = code
    if (nodeId !== undefined) this.nodeId = nodeId
  }
}

type TierRouteWrite = {
  tier: string
  mode: string
  target: string
  concurrency?: number
  model?: string
  imageEndpoint?: 'images' | 'chat' | 'comfy' | null
}

function tierRoutePayload(input: TierRouteWrite): TierRouteWrite {
  const payload: TierRouteWrite = {
    tier: input.tier,
    mode: input.mode,
    target: input.target,
  }
  if (input.concurrency !== undefined) payload.concurrency = input.concurrency
  if (input.model !== undefined) payload.model = input.model
  if (input.imageEndpoint !== undefined) payload.imageEndpoint = input.imageEndpoint
  return payload
}

export type GraphClient = {
  save(body: GraphSave): Promise<GraphDocument>
  list(): Promise<GraphSummary[]>
  nodeTypes(): Promise<NodeTypeEntry[]>
  open(id: string): Promise<GraphDocument>
  deleteGraph(id: string): Promise<void>
  listBibleVersions(): Promise<BibleVersion[]>
  storeBibleVersion(input: { label: string; text: string }): Promise<BibleVersion>
  deleteBibleVersion(id: string): Promise<void>
  listExemplars(): Promise<ExemplarRef[]>
  storeExemplar(bytes: Uint8Array): Promise<ExemplarRef>
  storeImage(bytes: Uint8Array): Promise<ExemplarRef>
  readBlob(sha256: string): Promise<Uint8Array>
  listRuns(graphId: string): Promise<RunSummary[]>
  deleteRun(runId: string): Promise<void>
  deleteArtifact(sha256: string): Promise<void>
  deleteExemplar(sha256: string): Promise<void>
  listTierRoutes(): Promise<TierRouteList>
  setTierRoute(input: TierRouteWrite): Promise<TierRoute>
  setTierRoutes(inputs: readonly TierRouteWrite[]): Promise<TierRoute[]>
  setOpenRouterCredential(secret: string): Promise<CredentialPresence>
  clearOpenRouterCredential(): Promise<CredentialPresence>
  startRun(input: StartRunBody): Promise<{ runId: string }>
  retryExecution(runId: string, executionId: string): Promise<{ runId: string; executionId: string }>
  decide(
    runId: string,
    input: { executionId: string; sha256: string; action: 'reject' | 'accept' },
  ): Promise<{ runId: string; executionId: string }>
  exportRun(runId: string, input: { runId: string; directory: string }): Promise<{ runId: string }>
  editAndRerun(
    runId: string,
    input: { executionId: string; config: Record<string, unknown>; checklist?: ChecklistItem[] },
  ): Promise<{ runId: string; executionId: string }>
  raiseTheBound(
    runId: string,
    input: { executionId: string; bound: number },
  ): Promise<{ runId: string; executionId: string }>
  openRun(runId: string): Promise<OpenRunResult>
  subscribeRun(runId: string, onStatus: (event: StatusEvent) => void): () => void
}

export function createRunnerClient(fetchImpl: typeof fetch = fetch, baseUrl = runnerBaseUrl): GraphClient {
  return {
    async save(body) {
      const response = await fetchImpl(`${baseUrl}${graphCommands.saveGraph.path}`, {
        method: graphCommands.saveGraph.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      return readDocument(response)
    },
    async list() {
      const response = await fetchImpl(`${baseUrl}${graphCommands.listGraphs.path}`, {
        method: graphCommands.listGraphs.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = graphListSchema.safeParse(body)
      if (!parsed.success) {
        throw new GraphRequestError('list-failed', "Couldn't read the list.")
      }
      return parsed.data.graphs
    },
    async nodeTypes() {
      const response = await fetchImpl(`${baseUrl}${graphCommands.listNodeTypes.path}`, {
        method: graphCommands.listNodeTypes.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = nodeTypeListSchema.safeParse(body)
      if (!parsed.success) {
        throw new GraphRequestError('list-failed', "Couldn't read the list.")
      }
      return parsed.data.nodeTypes
    },
    async open(id) {
      const response = await fetchImpl(`${baseUrl}${openGraphPath(id)}`, {
        method: graphCommands.openGraph.method,
      })
      return readDocument(response)
    },
    async deleteGraph(id) {
      const response = await fetchImpl(`${baseUrl}${deleteGraphPath(id)}`, {
        method: graphCommands.deleteGraph.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = deleteArtifactResultSchema.safeParse(body)
      if (!parsed.success) {
        throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      }
    },
    async listBibleVersions() {
      const response = await fetchImpl(`${baseUrl}${graphCommands.listBibleVersions.path}`, {
        method: graphCommands.listBibleVersions.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = bibleVersionListSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('list-failed', "Couldn't read the list.")
      return parsed.data.versions
    },
    async storeBibleVersion(input) {
      const response = await fetchImpl(`${baseUrl}${graphCommands.storeBibleVersion.path}`, {
        method: graphCommands.storeBibleVersion.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: input.label, text: input.text }),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = bibleVersionSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-blob', 'That cannot be stored.')
      return parsed.data
    },
    async deleteBibleVersion(id) {
      const response = await fetchImpl(`${baseUrl}${bibleVersionPath(id)}`, {
        method: graphCommands.deleteBibleVersion.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = deleteArtifactResultSchema.safeParse(body)
      if (!parsed.success) {
        throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      }
    },
    async listExemplars() {
      const response = await fetchImpl(`${baseUrl}${graphCommands.listExemplars.path}`, {
        method: graphCommands.listExemplars.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = exemplarListSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('list-failed', "Couldn't read the list.")
      return parsed.data.exemplars
    },
    async storeExemplar(bytes) {
      const response = await fetchImpl(`${baseUrl}${graphCommands.storeExemplar.path}`, {
        method: graphCommands.storeExemplar.method,
        body: bytesBody(bytes),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = exemplarRefSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-blob', 'That cannot be stored.')
      return parsed.data
    },
    async storeImage(bytes) {
      const response = await fetchImpl(`${baseUrl}${graphCommands.storeImage.path}`, {
        method: graphCommands.storeImage.method,
        body: bytesBody(bytes),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = exemplarRefSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-blob', 'That cannot be stored.')
      return parsed.data
    },
    async readBlob(sha256) {
      const response = await fetchImpl(`${baseUrl}${blobPath(sha256)}`, {
        method: graphCommands.readBlob.method,
      })
      if (!response.ok) throw errorFrom(await readJson(response))
      return new Uint8Array(await response.arrayBuffer())
    },
    async listRuns(graphId) {
      const response = await fetchImpl(`${baseUrl}${listRunsPath(graphId)}`, {
        method: graphCommands.listRuns.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = runListSchema.safeParse(body)
      if (!parsed.success) {
        throw new GraphRequestError('list-failed', "Couldn't read the list.")
      }
      return parsed.data.runs
    },
    async deleteRun(runId) {
      const response = await fetchImpl(`${baseUrl}${deleteRunPath(runId)}`, {
        method: graphCommands.deleteRun.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = deleteArtifactResultSchema.safeParse(body)
      if (!parsed.success) {
        throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      }
    },
    async deleteArtifact(sha256) {
      const response = await fetchImpl(`${baseUrl}${blobPath(sha256)}`, {
        method: graphCommands.deleteArtifact.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = deleteArtifactResultSchema.safeParse(body)
      if (!parsed.success) {
        throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      }
    },
    async deleteExemplar(sha256) {
      const response = await fetchImpl(`${baseUrl}${exemplarPath(sha256)}`, {
        method: graphCommands.deleteExemplar.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = deleteArtifactResultSchema.safeParse(body)
      if (!parsed.success) {
        throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      }
    },
    async listTierRoutes() {
      const response = await fetchImpl(`${baseUrl}${graphCommands.listTierRoutes.path}`, {
        method: graphCommands.listTierRoutes.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = tierRouteListSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('list-failed', "Couldn't read the list.")
      return parsed.data
    },
    async setTierRoute(input) {
      const response = await fetchImpl(`${baseUrl}${graphCommands.setTierRoute.path}`, {
        method: graphCommands.setTierRoute.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tierRoutePayload(input)),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = tierRouteSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-route', 'That route cannot be stored.')
      return parsed.data
    },
    async setTierRoutes(inputs) {
      const response = await fetchImpl(`${baseUrl}${graphCommands.setTierRoute.path}`, {
        method: graphCommands.setTierRoute.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          inputs.map((input) => tierRoutePayload(input)),
        ),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      if (!Array.isArray(body)) throw new GraphRequestError('invalid-route', 'That route cannot be stored.')
      const routes: TierRoute[] = []
      for (const item of body) {
        const parsed = tierRouteSchema.safeParse(item)
        if (!parsed.success) throw new GraphRequestError('invalid-route', 'That route cannot be stored.')
        routes.push(parsed.data)
      }
      return routes
    },
    async setOpenRouterCredential(secret) {
      const response = await fetchImpl(`${baseUrl}${graphCommands.setOpenRouterCredential.path}`, {
        method: graphCommands.setOpenRouterCredential.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret }),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = credentialPresenceSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-credential', 'That credential cannot be stored.')
      return parsed.data
    },
    async clearOpenRouterCredential() {
      const response = await fetchImpl(`${baseUrl}${graphCommands.clearOpenRouterCredential.path}`, {
        method: graphCommands.clearOpenRouterCredential.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = credentialPresenceSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-credential', 'That credential cannot be stored.')
      return parsed.data
    },
    async startRun(input) {
      const request: StartRunBody = {
        graphId: input.graphId,
        bibleVersionId: input.bibleVersionId,
        exemplarSha256s: input.exemplarSha256s,
      }
      if (input.bypassCache !== undefined) request.bypassCache = input.bypassCache
      if (input.bypassNodeIds !== undefined) request.bypassNodeIds = input.bypassNodeIds
      const response = await fetchImpl(`${baseUrl}${graphCommands.startRun.path}`, {
        method: graphCommands.startRun.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = startRunResultSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      return parsed.data
    },
    async retryExecution(runId, executionId) {
      const response = await fetchImpl(`${baseUrl}${retryRunPath(runId)}`, {
        method: graphCommands.retryExecution.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ executionId }),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = retryExecutionResultSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      return parsed.data
    },
    async decide(runId, input) {
      const response = await fetchImpl(`${baseUrl}${decideRunPath(runId)}`, {
        method: graphCommands.decide.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          executionId: input.executionId,
          sha256: input.sha256,
          action: input.action,
        }),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = decideResultSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      return parsed.data
    },
    async exportRun(runId, input) {
      const response = await fetchImpl(`${baseUrl}${exportRunPath(runId)}`, {
        method: graphCommands.export.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: input.runId, directory: input.directory }),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = exportResultSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      return parsed.data
    },
    async editAndRerun(runId, input) {
      const payload: { executionId: string; config: Record<string, unknown>; checklist?: ChecklistItem[] } = {
        executionId: input.executionId,
        config: input.config,
      }
      if (input.checklist !== undefined) payload.checklist = input.checklist
      const response = await fetchImpl(`${baseUrl}${editAndRerunPath(runId)}`, {
        method: graphCommands.editAndRerun.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = editAndRerunResultSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      return parsed.data
    },
    async raiseTheBound(runId, input) {
      const response = await fetchImpl(`${baseUrl}${raiseTheBoundPath(runId)}`, {
        method: graphCommands.raiseTheBound.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ executionId: input.executionId, bound: input.bound }),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = raiseTheBoundResultSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      return parsed.data
    },
    async openRun(runId) {
      const response = await fetchImpl(`${baseUrl}${openRunPath(runId)}`, {
        method: graphCommands.openRun.method,
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = openRunResultSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
      return parsed.data
    },
    subscribeRun(runId, onStatus) {
      const controller = new AbortController()
      void readStatus(fetchImpl, `${baseUrl}${runEventsPath(runId)}`, controller.signal, onStatus)
      return () => {
        controller.abort()
      }
    },
  }
}

async function readDocument(response: Response): Promise<GraphDocument> {
  const body = await readJson(response)
  if (!response.ok) throw errorFrom(body)
  const parsed = graphDocumentSchema.safeParse(body)
  if (!parsed.success) {
    throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
  }
  return parsed.data
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (text === '') return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
  }
}

function bytesBody(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return copy
}

async function readStatus(
  fetchImpl: typeof fetch,
  url: string,
  signal: AbortSignal,
  onStatus: (event: StatusEvent) => void,
): Promise<void> {
  let response: Response
  try {
    response = await fetchImpl(url, { method: graphCommands.subscribeRun.method, signal })
  } catch {
    return
  }
  if (!response.ok || !response.body) return
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      buffer += decoder.decode(chunk.value, { stream: true }).replaceAll('\r\n', '\n')
      const parts = buffer.split('\n\n')
      buffer = parts.pop() ?? ''
      for (const part of parts) {
        const event = statusFrom(part)
        if (event) onStatus(event)
      }
    }
  } catch {
    return
  }
}

function statusFrom(part: string): StatusEvent | null {
  let name = ''
  const data: string[] = []
  for (const line of part.split('\n')) {
    if (line.startsWith('event:')) name = line.slice(6).trim()
    if (line.startsWith('data:')) data.push(line.slice(5).trim())
  }
  if (name !== 'status' || data.length === 0) return null
  try {
    const parsed = statusEventSchema.safeParse(JSON.parse(data.join('\n')))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function errorFrom(body: unknown): GraphRequestError {
  const parsed = errorBodySchema.safeParse(body)
  if (!parsed.success) {
    return new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
  }
  return new GraphRequestError(parsed.data.error.code, parsed.data.error.message, parsed.data.error.nodeId)
}

export const runnerClient = createRunnerClient()
