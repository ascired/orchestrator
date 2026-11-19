import { z } from 'zod'

const lowercaseUuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)

export const untitledGraphName = 'Untitled'

export const errorCodes = {
  invalidGraph: 'invalid-graph',
  notFound: 'not-found',
  listFailed: 'list-failed',
  typeUnregistered: 'type-unregistered',
} as const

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
      })
      .strict(),
  })
  .strict()

export const graphCommands = {
  saveGraph: { method: 'POST', path: '/graphs' },
  listGraphs: { method: 'GET', path: '/graphs' },
  openGraph: { method: 'GET', path: '/graphs/:id' },
  listNodeTypes: { method: 'GET', path: '/node-types' },
} as const

export function openGraphPath(id: string): string {
  return graphCommands.openGraph.path.replace(':id', encodeURIComponent(id))
}

export function errorBody(code: string, message: string): ErrorBody {
  return errorBodySchema.parse({ error: { code, message } })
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
