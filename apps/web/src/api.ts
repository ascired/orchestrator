import {
  bibleVersionListSchema,
  bibleVersionSchema,
  blobPath,
  credentialPresenceSchema,
  errorBodySchema,
  exemplarListSchema,
  exemplarRefSchema,
  graphCommands,
  graphDocumentSchema,
  graphListSchema,
  nodeTypeListSchema,
  openGraphPath,
  tierRouteListSchema,
  tierRouteSchema,
  type BibleVersion,
  type CredentialPresence,
  type ExemplarRef,
  type GraphDocument,
  type GraphSave,
  type GraphSummary,
  type NodeTypeEntry,
  type TierRoute,
  type TierRouteList,
} from '@orchestrator/contracts'

export const runnerBaseUrl = 'http://127.0.0.1:8787'

export class GraphRequestError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'GraphRequestError'
    this.code = code
  }
}

export type GraphClient = {
  save(body: GraphSave): Promise<GraphDocument>
  list(): Promise<GraphSummary[]>
  nodeTypes(): Promise<NodeTypeEntry[]>
  open(id: string): Promise<GraphDocument>
  listBibleVersions(): Promise<BibleVersion[]>
  storeBibleVersion(input: { label: string; text: string }): Promise<BibleVersion>
  listExemplars(): Promise<ExemplarRef[]>
  storeExemplar(bytes: Uint8Array): Promise<ExemplarRef>
  readBlob(sha256: string): Promise<Uint8Array>
  listTierRoutes(): Promise<TierRouteList>
  setTierRoute(input: { tier: string; mode: string; target: string; concurrency?: number }): Promise<TierRoute>
  setOpenRouterCredential(secret: string): Promise<CredentialPresence>
  clearOpenRouterCredential(): Promise<CredentialPresence>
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
    async readBlob(sha256) {
      const response = await fetchImpl(`${baseUrl}${blobPath(sha256)}`, {
        method: graphCommands.readBlob.method,
      })
      if (!response.ok) throw errorFrom(await readJson(response))
      return new Uint8Array(await response.arrayBuffer())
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
      const payload: { tier: string; mode: string; target: string; concurrency?: number } = {
        tier: input.tier,
        mode: input.mode,
        target: input.target,
      }
      if (input.concurrency !== undefined) payload.concurrency = input.concurrency
      const response = await fetchImpl(`${baseUrl}${graphCommands.setTierRoute.path}`, {
        method: graphCommands.setTierRoute.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await readJson(response)
      if (!response.ok) throw errorFrom(body)
      const parsed = tierRouteSchema.safeParse(body)
      if (!parsed.success) throw new GraphRequestError('invalid-route', 'That route cannot be stored.')
      return parsed.data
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

function errorFrom(body: unknown): GraphRequestError {
  const parsed = errorBodySchema.safeParse(body)
  if (!parsed.success) {
    return new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
  }
  return new GraphRequestError(parsed.data.error.code, parsed.data.error.message)
}

export const runnerClient = createRunnerClient()
