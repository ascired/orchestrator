import { z } from 'zod'

const lowercaseUuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)

export const untitledGraphName = 'Untitled'

export const errorCodes = {
  invalidGraph: 'invalid-graph',
  notFound: 'not-found',
  listFailed: 'list-failed',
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
export type ErrorBody = z.infer<typeof errorBodySchema>
