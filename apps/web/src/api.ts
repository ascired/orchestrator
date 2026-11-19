import {
  errorBodySchema,
  graphCommands,
  graphDocumentSchema,
  graphListSchema,
  nodeTypeListSchema,
  openGraphPath,
  type GraphDocument,
  type GraphSave,
  type GraphSummary,
  type NodeTypeEntry,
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

function errorFrom(body: unknown): GraphRequestError {
  const parsed = errorBodySchema.safeParse(body)
  if (!parsed.success) {
    return new GraphRequestError('invalid-graph', 'The runner returned an unreadable response.')
  }
  return new GraphRequestError(parsed.data.error.code, parsed.data.error.message)
}

export const runnerClient = createRunnerClient()
