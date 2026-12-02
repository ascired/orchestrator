const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'

export class DuplicateTypeIdError extends Error {
  readonly typeId: string

  constructor(typeId: string) {
    super(`Duplicate type id: ${typeId}`)
    this.name = 'DuplicateTypeIdError'
    this.typeId = typeId
  }
}

export class ReservedPackIdError extends Error {
  readonly typeId: string

  constructor(typeId: string) {
    super(`Pack id core is reserved: ${typeId}`)
    this.name = 'ReservedPackIdError'
    this.typeId = typeId
  }
}

export class InvalidNodeTypeError extends Error {
  readonly typeId: string

  constructor(typeId: string) {
    super(`Invalid node type: ${typeId}`)
    this.name = 'InvalidNodeTypeError'
    this.typeId = typeId
  }
}

export type NodePort = {
  id: string
  direction: 'in' | 'out'
  mediaType: 'text' | 'image'
  required: boolean
}

export type SplitResult = {
  config: Record<string, unknown>
  meta: Record<string, string>
}

export type NodeTypeDefinition = {
  typeId: string
  configSchema: Record<string, unknown>
  ports: NodePort[]
  targetMediaType: 'text' | 'image' | null
  split?: (config: Record<string, unknown>) => SplitResult[]
  join?: (config: Record<string, unknown>) => boolean
}

export type Registry = {
  register(definition: NodeTypeDefinition): void
  has(typeId: string): boolean
  list(): NodeTypeDefinition[]
}

const kernelAdmit = new WeakMap<Registry, (definition: NodeTypeDefinition) => void>()

export function createRegistry(): Registry {
  const types = new Map<string, NodeTypeDefinition>()
  const registry: Registry = {
    register(definition: NodeTypeDefinition) {
      admit(types, definition, false)
    },
    has(typeId: string) {
      return types.has(typeId)
    },
    list() {
      return [...types.values()]
    },
  }
  kernelAdmit.set(registry, (definition) => admit(types, definition, true))
  return registry
}

export function registerKernel(registry: Registry): void {
  const admitKernel = kernelAdmit.get(registry)
  if (!admitKernel) return
  admitKernel(critic('core.critic-text', 'text'))
  admitKernel(critic('core.critic-vision', 'image'))
}

function critic(typeId: string, targetMediaType: 'text' | 'image'): NodeTypeDefinition {
  return {
    typeId,
    configSchema: criticSchema(),
    ports: [],
    targetMediaType,
  }
}

function criticSchema(): Record<string, unknown> {
  return {
    $schema: schemaDialect,
    type: 'object',
    additionalProperties: false,
    required: ['checklist', 'targetNodeId'],
    properties: {
      checklist: {
        type: 'array',
        title: 'Checklist',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['itemId', 'text'],
          properties: {
            itemId: { type: 'string' },
            text: { type: 'string' },
          },
        },
      },
      bound: {
        type: 'integer',
        minimum: 0,
        title: 'Bound',
      },
      targetNodeId: {
        type: 'string',
        title: 'targetNodeId',
      },
    },
  }
}

function admit(types: Map<string, NodeTypeDefinition>, definition: NodeTypeDefinition, kernel: boolean) {
  const typeId = readTypeId(definition)
  if (typeId.length === 0) throw new InvalidNodeTypeError(typeId)
  if (!kernel && packId(typeId) === 'core') throw new ReservedPackIdError(typeId)
  if (types.has(typeId)) throw new DuplicateTypeIdError(typeId)
  if (!isDefinition(definition)) throw new InvalidNodeTypeError(typeId)
  types.set(typeId, {
    typeId,
    configSchema: definition.configSchema,
    ports: definition.ports.map((port) => ({
      id: port.id,
      direction: port.direction,
      mediaType: port.mediaType,
      required: port.required,
    })),
    targetMediaType: definition.targetMediaType,
    ...(definition.split === undefined ? {} : { split: definition.split }),
    ...(definition.join === undefined ? {} : { join: definition.join }),
  })
}

function readTypeId(definition: NodeTypeDefinition): string {
  if (definition === null || typeof definition !== 'object') return ''
  return typeof definition.typeId === 'string' ? definition.typeId : ''
}

function packId(typeId: string): string {
  const dot = typeId.indexOf('.')
  return dot === -1 ? typeId : typeId.slice(0, dot)
}

function isDefinition(definition: NodeTypeDefinition): boolean {
  return (
    isConfigSchema(definition.configSchema) &&
    isPorts(definition.ports) &&
    isTarget(definition.targetMediaType) &&
    (definition.split === undefined || typeof definition.split === 'function') &&
    (definition.join === undefined || typeof definition.join === 'function')
  )
}

function isConfigSchema(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  return (value as { $schema?: unknown }).$schema === schemaDialect
}

function isPorts(value: unknown): value is NodePort[] {
  return Array.isArray(value) && value.every(isPort)
}

function isPort(value: unknown): value is NodePort {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const port = value as Record<string, unknown>
  const keys = Object.keys(port)
  if (keys.length !== 4) return false
  return (
    typeof port.id === 'string' &&
    port.id.length > 0 &&
    (port.direction === 'in' || port.direction === 'out') &&
    (port.mediaType === 'text' || port.mediaType === 'image') &&
    typeof port.required === 'boolean'
  )
}

function isTarget(value: unknown): value is NodeTypeDefinition['targetMediaType'] {
  return value === 'text' || value === 'image' || value === null
}
