import { z } from 'zod'

const lowercaseUuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)

export const untitledGraphName = 'Untitled'

export const errorCodes = {
  invalidGraph: 'invalid-graph',
  notFound: 'not-found',
  listFailed: 'list-failed',
  typeUnregistered: 'type-unregistered',
  edgeRefused: 'edge-refused',
  invalidBlob: 'invalid-blob',
  checksumMismatch: 'checksum-mismatch',
  invalidRoute: 'invalid-route',
  invalidCredential: 'invalid-credential',
  checklistMissing: 'checklist-missing',
  boundMissing: 'bound-missing',
  credentialMissing: 'credential-missing',
  invalidState: 'invalid-state',
  exportFailed: 'export-failed',
  originRefused: 'origin-refused',
} as const

export const textMediaType = 'text/plain; charset=utf-8'
export const pngMediaType = 'image/png'

export const graphNodeSchema = z
  .object({
    id: lowercaseUuid,
    typeId: z.string().min(1),
    position: z
      .object({
        x: z.number(),
        y: z.number(),
      })
      .strict(),
    config: z.record(z.string(), z.unknown()),
  })
  .strict()

export const graphEdgeSchema = z
  .object({
    id: lowercaseUuid,
    source: lowercaseUuid,
    sourcePort: z.string().min(1),
    target: lowercaseUuid,
    targetPort: z.string().min(1),
  })
  .strict()

export const graphSaveSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: lowercaseUuid.optional(),
    name: z.string().optional(),
    nodes: z.array(graphNodeSchema),
    edges: z.array(graphEdgeSchema),
  })
  .strict()

export const graphDocumentSchema = graphSaveSchema
  .extend({
    id: lowercaseUuid,
    name: z.string().min(1),
  })
  .strict()

export const graphSummarySchema = z
  .object({
    id: lowercaseUuid,
    name: z.string().min(1),
  })
  .strict()

export const graphListSchema = z
  .object({
    graphs: z.array(graphSummarySchema),
  })
  .strict()

const jsonSchemaDialect = 'https://json-schema.org/draft/2020-12/schema'

const integerSchema = { type: 'integer' } as const

export const geometrySettingsSchema = {
  $schema: jsonSchemaDialect,
  type: 'object',
  additionalProperties: false,
  properties: {
    'remove-background': { type: 'boolean' },
    crop: {
      type: 'object',
      additionalProperties: false,
      required: ['x', 'y', 'width', 'height'],
      properties: {
        x: integerSchema,
        y: integerSchema,
        width: integerSchema,
        height: integerSchema,
      },
    },
    center: {
      type: 'object',
      additionalProperties: false,
      required: ['width', 'height'],
      properties: {
        width: integerSchema,
        height: integerSchema,
      },
    },
    resize: {
      type: 'object',
      additionalProperties: false,
      required: ['width', 'height'],
      properties: {
        width: integerSchema,
        height: integerSchema,
      },
    },
    'pixel-fit': {
      type: 'object',
      additionalProperties: false,
      required: ['logicalSize', 'finalSize'],
      properties: {
        logicalSize: integerSchema,
        finalSize: integerSchema,
      },
    },
    palette: {
      type: 'array',
      maxItems: 12,
      items: {
        type: 'string',
        pattern: '^#[0-9a-fA-F]{6}$',
      },
    },
    'pixel-grid': {
      type: 'object',
      additionalProperties: false,
      required: ['cellSize'],
      properties: {
        cellSize: integerSchema,
      },
    },
    atlas: {
      type: 'object',
      additionalProperties: false,
      required: ['columns', 'cellWidth', 'cellHeight'],
      properties: {
        columns: integerSchema,
        cellWidth: integerSchema,
        cellHeight: integerSchema,
      },
    },
  },
} as const

export const nodeTypePortSchema = z
  .object({
    id: z.string().min(1),
    direction: z.enum(['in', 'out']),
    mediaType: z.enum(['text', 'image']),
    required: z.boolean(),
  })
  .strict()

export const nodeTypeEntrySchema = z
  .object({
    typeId: z.string().min(1),
    configSchema: z.looseObject({
      $schema: z.literal(jsonSchemaDialect),
    }),
    ports: z.array(nodeTypePortSchema),
    targetMediaType: z.enum(['text', 'image']).nullable(),
  })
  .strict()

export const nodeTypeListSchema = z
  .object({
    nodeTypes: z.array(nodeTypeEntrySchema),
  })
  .strict()

export const errorBodySchema = z
  .object({
    error: z
      .object({
        code: z.string().min(1),
        message: z.string().min(1),
        nodeId: lowercaseUuid.optional(),
      })
      .strict(),
  })
  .strict()

const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/)

export const bibleVersionStoreSchema = z
  .object({
    label: z.string(),
    text: z.string(),
    sha256: z.string().optional(),
    hash: z.string().optional(),
  })
  .strict()

export const bibleVersionSchema = z
  .object({
    id: lowercaseUuid,
    label: z.string().min(1),
    sha256: sha256Hex,
  })
  .strict()

export const bibleVersionListSchema = z
  .object({
    versions: z.array(bibleVersionSchema),
  })
  .strict()

export const exemplarRefSchema = z
  .object({
    sha256: sha256Hex,
    mediaType: z.enum([textMediaType, pngMediaType]),
    byteLength: z.number().int().nonnegative(),
  })
  .strict()

export const exemplarListSchema = z
  .object({
    exemplars: z.array(exemplarRefSchema),
  })
  .strict()

export const tierNames = ['text', 'image', 'vision'] as const

export const imageEndpointValues = ['images', 'chat', 'comfy'] as const

export const tierRouteSetSchema = z
  .object({
    tier: z.enum(tierNames),
    mode: z.enum(['local', 'openrouter']),
    target: z.string(),
    concurrency: z.number().nullable().optional(),
    model: z.string().optional(),
    imageEndpoint: z.enum(imageEndpointValues).nullable().optional(),
  })
  .strict()

export const tierRouteSchema = z
  .object({
    tier: z.enum(tierNames),
    mode: z.enum(['local', 'openrouter']),
    target: z.string().min(1),
    concurrency: z.number().int().min(1).nullable(),
    model: z.string().nullable(),
    imageEndpoint: z.enum(imageEndpointValues).nullable(),
  })
  .strict()
  .refine((route) => (route.tier === 'image' ? route.imageEndpoint !== null : route.imageEndpoint === null), {
    path: ['imageEndpoint'],
  })
  .refine(
    (route) =>
      route.imageEndpoint !== 'comfy' ||
      (route.mode === 'local' && typeof route.model === 'string' && route.model.trim() !== ''),
    { path: ['model'] },
  )

export const tierRouteListSchema = z
  .object({
    routes: z.array(tierRouteSchema),
    credentialPresent: z.boolean(),
  })
  .strict()

export const openRouterCredentialSchema = z
  .object({
    secret: z.string(),
  })
  .strict()

export const credentialPresenceSchema = z
  .object({
    credentialPresent: z.boolean(),
  })
  .strict()

export const executionStatuses = [
  'idle',
  'queued',
  'running',
  'validating',
  'retrying',
  'cached',
  'waiting for approval',
  'needs decision',
  'completed',
  'failed',
] as const

export const executionStatusSchema = z.enum(executionStatuses)

export const executionIdSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:0|[1-9]\d*)$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)

const statusPrecedence: readonly ExecutionStatus[] = [
  'failed',
  'needs decision',
  'waiting for approval',
  'retrying',
  'validating',
  'running',
  'queued',
  'cached',
  'completed',
  'idle',
]

export function aggregateExecutionStatus(statuses: readonly ExecutionStatus[]): ExecutionStatus {
  const present = new Set(statuses)
  return statusPrecedence.find((status) => present.has(status)) ?? 'idle'
}

export const textKinds = ['lore', 'dialogue', 'corporate-letter'] as const

export const artifactMetaSchema = z
  .object({
    kind: z.enum(textKinds),
    canonChecked: z.enum(['yes', 'no']),
  })
  .catchall(z.string())

export const textArtifactRefSchema = z
  .object({
    sha256: sha256Hex,
    mediaType: z.literal(textMediaType),
    byteLength: z.number().int().nonnegative(),
    meta: artifactMetaSchema,
  })
  .strict()

export const pngArtifactRefSchema = z
  .object({
    sha256: sha256Hex,
    mediaType: z.literal(pngMediaType),
    byteLength: z.number().int().nonnegative(),
    meta: z.record(z.string(), z.string()),
  })
  .strict()

export const artifactRefSchema = z.union([textArtifactRefSchema, pngArtifactRefSchema])

export const gatewayPartSchema = z.union([
  z.object({ text: z.string() }).strict(),
  z.object({ sha256: sha256Hex }).strict(),
])

export const gatewayRequestSchema = z
  .object({
    tier: z.enum(['text', 'vision', 'image']),
    bibleSha256: sha256Hex.nullable(),
    exemplarSha256s: z.array(sha256Hex),
    parts: z.array(gatewayPartSchema),
  })
  .strict()

export const checklistRowSchema = z.union([
  z
    .object({
      itemId: z.string().min(1),
      result: z.literal('met'),
      reason: z.null(),
    })
    .strict(),
  z
    .object({
      itemId: z.string().min(1),
      result: z.literal('missed'),
      reason: z.string().min(1),
    })
    .strict(),
])

export const startRunBodySchema = z
  .object({
    graphId: lowercaseUuid,
    bibleVersionId: lowercaseUuid.nullable(),
    exemplarSha256s: z.array(sha256Hex),
    bypassCache: z.boolean().optional(),
    bypassNodeIds: z.array(z.string().min(1)).optional(),
  })
  .strict()

export const startRunResultSchema = z
  .object({
    runId: lowercaseUuid,
  })
  .strict()

export const retryExecutionBodySchema = z
  .object({
    executionId: executionIdSchema,
  })
  .strict()

export const retryExecutionResultSchema = z
  .object({
    runId: lowercaseUuid,
    executionId: executionIdSchema,
  })
  .strict()

export const decideBodySchema = z
  .object({
    executionId: executionIdSchema,
    sha256: sha256Hex,
    action: z.enum(['reject', 'accept']),
  })
  .strict()

export const decideResultSchema = z
  .object({
    runId: lowercaseUuid,
    executionId: executionIdSchema,
  })
  .strict()

export const exportBodySchema = z
  .object({
    runId: lowercaseUuid,
    directory: z.string().min(1),
  })
  .strict()

export const exportResultSchema = z
  .object({
    runId: lowercaseUuid,
  })
  .strict()

export const checklistItemSchema = z
  .object({
    itemId: z.string().min(1),
    text: z.string(),
  })
  .strict()

export const editAndRerunBodySchema = z
  .object({
    executionId: executionIdSchema,
    config: z.record(z.string(), z.unknown()),
    checklist: z.array(checklistItemSchema).optional(),
  })
  .strict()

export const editAndRerunResultSchema = z
  .object({
    runId: lowercaseUuid,
    executionId: executionIdSchema,
  })
  .strict()

export const raiseTheBoundBodySchema = z
  .object({
    executionId: executionIdSchema,
    bound: z.number().int().nonnegative(),
  })
  .strict()

export const raiseTheBoundResultSchema = z
  .object({
    runId: lowercaseUuid,
    executionId: executionIdSchema,
  })
  .strict()

export const statusEventSchema = z
  .object({
    runId: lowercaseUuid,
    executionId: executionIdSchema,
    graphNodeId: lowercaseUuid,
    status: executionStatusSchema,
    delta: z.string().min(1).nullable(),
    artifacts: z.array(artifactRefSchema),
    tokenIn: z.number().int().nullable(),
    tokenOut: z.number().int().nullable(),
  })
  .strict()

export const openRunExecutionSchema = z
  .object({
    id: executionIdSchema,
    graphNodeId: lowercaseUuid,
    status: executionStatusSchema,
  })
  .strict()

export const criticMissSchema = z
  .object({
    itemId: z.string().min(1),
    reason: z.string(),
  })
  .strict()

export const openRunRecordSchema = z
  .object({
    seq: z.number().int().positive(),
    kind: z.enum([
      'pin',
      'node-started',
      'node-finished',
      'model-call',
      'cache-hit',
      'checklist-result',
      'gate-decision',
    ]),
    at: z.string(),
    executionId: executionIdSchema.nullable(),
    sha256s: z.array(sha256Hex),
    inputSha256s: z.array(sha256Hex).optional(),
    rows: z.array(checklistRowSchema).optional(),
    misses: z.array(criticMissSchema).optional(),
    action: z.enum(['reject', 'accept']).optional(),
    bibleVersionId: lowercaseUuid.nullable().optional(),
    exemplarSha256s: z.array(sha256Hex).optional(),
    tier: z.string().optional(),
    mode: z.string().optional(),
    amount: z.string().optional(),
    currency: z.string().nullable().optional(),
    tokenIn: z.number().int().nullable().optional(),
    tokenOut: z.number().int().nullable().optional(),
    errorMessage: z.string().min(1).max(300).optional(),
    cacheBypassed: z.boolean().optional(),
    bypassedNodeIds: z.array(z.string().min(1)).optional(),
  })
  .strict()

export const openRunResultSchema = z
  .object({
    snapshot: z.unknown(),
    graphNodeStatuses: z.record(lowercaseUuid, executionStatusSchema),
    executions: z.array(openRunExecutionSchema),
    records: z.array(openRunRecordSchema),
  })
  .strict()

export const runSummarySchema = z
  .object({
    id: lowercaseUuid,
    at: z.string(),
    routes: z.string(),
    hostedCost: z.string(),
    cacheBypassed: z.boolean().optional(),
    bypassedNodeIds: z.array(z.string().min(1)).optional(),
  })
  .strict()

export const runListSchema = z
  .object({
    runs: z.array(runSummarySchema),
  })
  .strict()

export const deleteArtifactResultSchema = z
  .object({
    ok: z.literal(true),
  })
  .strict()

export const graphCommands = {
  saveGraph: { method: 'POST', path: '/graphs' },
  listGraphs: { method: 'GET', path: '/graphs' },
  openGraph: { method: 'GET', path: '/graphs/:id' },
  deleteGraph: { method: 'DELETE', path: '/graphs/:id' },
  listRuns: { method: 'GET', path: '/graphs/:graphId/runs' },
  deleteRun: { method: 'DELETE', path: '/runs/:runId' },
  listNodeTypes: { method: 'GET', path: '/node-types' },
  storeBibleVersion: { method: 'POST', path: '/bible-versions' },
  listBibleVersions: { method: 'GET', path: '/bible-versions' },
  deleteBibleVersion: { method: 'DELETE', path: '/bible-versions/:id' },
  storeExemplar: { method: 'POST', path: '/exemplars' },
  storeImage: { method: 'POST', path: '/images' },
  listExemplars: { method: 'GET', path: '/exemplars' },
  deleteExemplar: { method: 'DELETE', path: '/exemplars/:sha256' },
  readBlob: { method: 'GET', path: '/blobs/:sha256' },
  deleteArtifact: { method: 'DELETE', path: '/blobs/:sha256' },
  setTierRoute: { method: 'POST', path: '/tier-routes' },
  listTierRoutes: { method: 'GET', path: '/tier-routes' },
  setOpenRouterCredential: { method: 'POST', path: '/openrouter-credential' },
  clearOpenRouterCredential: { method: 'POST', path: '/openrouter-credential/clear' },
  startRun: { method: 'POST', path: '/runs' },
  retryExecution: { method: 'POST', path: '/runs/:runId/retry' },
  decide: { method: 'POST', path: '/runs/:runId/decide' },
  export: { method: 'POST', path: '/runs/:runId/export' },
  editAndRerun: { method: 'POST', path: '/runs/:runId/edit-and-rerun' },
  raiseTheBound: { method: 'POST', path: '/runs/:runId/raise-the-bound' },
  openRun: { method: 'GET', path: '/runs/:runId' },
  subscribeRun: { method: 'GET', path: '/runs/:runId/events' },
} as const

export function openGraphPath(id: string): string {
  return graphCommands.openGraph.path.replace(':id', encodeURIComponent(id))
}

export function deleteGraphPath(id: string): string {
  return graphCommands.deleteGraph.path.replace(':id', encodeURIComponent(id))
}

export function deleteRunPath(runId: string): string {
  return graphCommands.deleteRun.path.replace(':runId', encodeURIComponent(runId))
}

export function bibleVersionPath(id: string): string {
  return graphCommands.deleteBibleVersion.path.replace(':id', encodeURIComponent(id))
}

export function exemplarPath(sha256: string): string {
  return graphCommands.deleteExemplar.path.replace(':sha256', encodeURIComponent(sha256))
}

export function listRunsPath(graphId: string): string {
  return graphCommands.listRuns.path.replace(':graphId', encodeURIComponent(graphId))
}

export function openRunPath(runId: string): string {
  return graphCommands.openRun.path.replace(':runId', encodeURIComponent(runId))
}

export function retryRunPath(runId: string): string {
  return graphCommands.retryExecution.path.replace(':runId', encodeURIComponent(runId))
}

export function decideRunPath(runId: string): string {
  return graphCommands.decide.path.replace(':runId', encodeURIComponent(runId))
}

export function exportRunPath(runId: string): string {
  return graphCommands.export.path.replace(':runId', encodeURIComponent(runId))
}

export function editAndRerunPath(runId: string): string {
  return graphCommands.editAndRerun.path.replace(':runId', encodeURIComponent(runId))
}

export function raiseTheBoundPath(runId: string): string {
  return graphCommands.raiseTheBound.path.replace(':runId', encodeURIComponent(runId))
}

export function runEventsPath(runId: string): string {
  return graphCommands.subscribeRun.path.replace(':runId', encodeURIComponent(runId))
}

export function blobPath(sha256: string): string {
  return graphCommands.readBlob.path.replace(':sha256', encodeURIComponent(sha256))
}

export function errorBody(code: string, message: string, nodeId?: string): ErrorBody {
  const error = nodeId === undefined ? { code, message } : { code, message, nodeId }
  return errorBodySchema.parse({ error })
}

export type GraphNode = z.infer<typeof graphNodeSchema>
export type GraphEdge = z.infer<typeof graphEdgeSchema>
export type GraphSave = z.infer<typeof graphSaveSchema>
export type GraphDocument = z.infer<typeof graphDocumentSchema>
export type GraphSummary = z.infer<typeof graphSummarySchema>
export type GraphList = z.infer<typeof graphListSchema>
export type NodeTypeEntry = z.infer<typeof nodeTypeEntrySchema>
export type NodeTypeList = z.infer<typeof nodeTypeListSchema>
export type ErrorBody = z.infer<typeof errorBodySchema>
export type BibleVersionStore = z.infer<typeof bibleVersionStoreSchema>
export type BibleVersion = z.infer<typeof bibleVersionSchema>
export type BibleVersionList = z.infer<typeof bibleVersionListSchema>
export type ExemplarRef = z.infer<typeof exemplarRefSchema>
export type ExemplarList = z.infer<typeof exemplarListSchema>
export type TierName = (typeof tierNames)[number]
export type TierRouteSet = z.infer<typeof tierRouteSetSchema>
export type TierRoute = z.infer<typeof tierRouteSchema>
export type TierRouteList = z.infer<typeof tierRouteListSchema>
export type OpenRouterCredential = z.infer<typeof openRouterCredentialSchema>
export type CredentialPresence = z.infer<typeof credentialPresenceSchema>
export type ExecutionStatus = z.infer<typeof executionStatusSchema>
export type OpenRunExecution = z.infer<typeof openRunExecutionSchema>
export type OpenRunRecord = z.infer<typeof openRunRecordSchema>
export type OpenRunResult = z.infer<typeof openRunResultSchema>
export type RunSummary = z.infer<typeof runSummarySchema>
export type RunList = z.infer<typeof runListSchema>
export type DeleteArtifactResult = z.infer<typeof deleteArtifactResultSchema>
export type ArtifactRef = z.infer<typeof artifactRefSchema>
export type ChecklistRow = z.infer<typeof checklistRowSchema>
export type GatewayPart = z.infer<typeof gatewayPartSchema>
export type GatewayRequest = z.infer<typeof gatewayRequestSchema>
export type StartRunBody = z.infer<typeof startRunBodySchema>
export type StartRunResult = z.infer<typeof startRunResultSchema>
export type RetryExecutionBody = z.infer<typeof retryExecutionBodySchema>
export type RetryExecutionResult = z.infer<typeof retryExecutionResultSchema>
export type DecideBody = z.infer<typeof decideBodySchema>
export type DecideResult = z.infer<typeof decideResultSchema>
export type ExportBody = z.infer<typeof exportBodySchema>
export type ExportResult = z.infer<typeof exportResultSchema>
export type ChecklistItem = z.infer<typeof checklistItemSchema>
export type EditAndRerunBody = z.infer<typeof editAndRerunBodySchema>
export type EditAndRerunResult = z.infer<typeof editAndRerunResultSchema>
export type RaiseTheBoundBody = z.infer<typeof raiseTheBoundBodySchema>
export type RaiseTheBoundResult = z.infer<typeof raiseTheBoundResultSchema>
export type StatusEvent = z.infer<typeof statusEventSchema>

export type GatewayText = {
  text?: string | null
  sha256: string
  byteLength: number
}

export type ExecutionContext = {
  config: Record<string, unknown>
  inputs: ArtifactRef[]
  bible: { sha256: string } | null
  exemplars: { sha256: string }[]
  misses: readonly { itemId: string; reason: string }[]
  readBlob: (sha256: string) => Uint8Array | Promise<Uint8Array>
  callGateway: (request: GatewayRequest) => Promise<GatewayText>
}

const dataEdgeMessage = 'That output does not match the next input.'
const criticTargetMessage = 'That critic cannot target that node.'

type EdgeNode = Pick<GraphNode, 'id' | 'typeId'>
type EdgeLink = Pick<GraphEdge, 'source' | 'sourcePort' | 'target' | 'targetPort'>
type EdgeType = Pick<NodeTypeEntry, 'typeId' | 'ports' | 'targetMediaType'>

export function refusedDataEdge(
  nodes: readonly EdgeNode[],
  edges: readonly EdgeLink[],
  nodeTypes: readonly EdgeType[],
): string | null {
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const typeById = new Map(nodeTypes.map((entry) => [entry.typeId, entry]))
  const taken = new Set<string>()
  const outgoing = new Map<string, string[]>()
  for (const edge of edges) {
    const sourceType = typeById.get(nodeById.get(edge.source)?.typeId ?? '')
    const targetType = typeById.get(nodeById.get(edge.target)?.typeId ?? '')
    const sourcePort = sourceType?.ports.find((port) => port.id === edge.sourcePort && port.direction === 'out')
    const targetPort = targetType?.ports.find((port) => port.id === edge.targetPort && port.direction === 'in')
    const slot = `${edge.target}\0${edge.targetPort}`
    if (!sourcePort || !targetPort || sourcePort.mediaType !== targetPort.mediaType || taken.has(slot)) {
      return dataEdgeMessage
    }
    if (edge.source === edge.target || reaches(edge.target, edge.source, outgoing)) return dataEdgeMessage
    taken.add(slot)
    const next = outgoing.get(edge.source)
    if (next) next.push(edge.target)
    else outgoing.set(edge.source, [edge.target])
  }
  return null
}

export function refusedCriticTarget(
  nodes: readonly Pick<GraphNode, 'id' | 'typeId' | 'config'>[],
  nodeTypes: readonly EdgeType[],
): string | null {
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const typeById = new Map(nodeTypes.map((entry) => [entry.typeId, entry]))
  const claimed = new Set<string>()
  for (const node of nodes) {
    const type = typeById.get(node.typeId)
    if (!type || type.targetMediaType === null) continue
    if (!Object.hasOwn(node.config, 'targetNodeId')) continue
    const targetId = node.config.targetNodeId
    if (typeof targetId !== 'string') return criticTargetMessage
    if (targetId === '') continue
    const target = nodeById.get(targetId)
    const targetType = target ? typeById.get(target.typeId) : undefined
    const matchingOut = targetType?.ports.some(
      (port) => port.direction === 'out' && port.mediaType === type.targetMediaType,
    )
    if (!target || !targetType || targetType.targetMediaType !== null || claimed.has(targetId) || !matchingOut) {
      return criticTargetMessage
    }
    claimed.add(targetId)
  }
  return null
}

function reaches(from: string, to: string, outgoing: Map<string, string[]>): boolean {
  const seen = new Set<string>()
  const pending = [from]
  while (pending.length > 0) {
    const current = pending.pop()
    if (current === undefined || seen.has(current)) continue
    if (current === to) return true
    seen.add(current)
    const next = outgoing.get(current)
    if (next) {
      for (const item of next) pending.push(item)
    }
  }
  return false
}
