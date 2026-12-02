import { Ajv2020 } from 'ajv/dist/2020.js'
import type { GraphDocument, GraphNode } from '@orchestrator/contracts'
import type { NodeTypeDefinition, SplitResult } from './registry.ts'

export type PlanExecution = {
  id: string
  graphNodeId: string
  typeId: string
  config: Record<string, unknown>
  meta: Record<string, string>
  criticClone: boolean
}

export type PlanEdge = {
  source: string
  sourcePort: string
  target: string
  targetPort: string
}

export type ExecutionPlan = {
  executions: PlanExecution[]
  edges: PlanEdge[]
}

export class InvalidExecutionPlanError extends Error {
  constructor() {
    super('The graph document is invalid.')
    this.name = 'InvalidExecutionPlanError'
  }
}

export function createExecutionPlan(input: {
  document: GraphDocument
  types: readonly NodeTypeDefinition[]
  createId: () => string
}): ExecutionPlan {
  const types = new Map(input.types.map((definition) => [definition.typeId, definition]))
  const splits = new Map<string, SplitResult[]>()

  for (const node of input.document.nodes) {
    const definition = types.get(node.typeId)
    if (!definition?.split) continue
    let results: unknown
    try {
      results = definition.split(structuredClone(node.config))
    } catch {
      throw new InvalidExecutionPlanError()
    }
    if (!Array.isArray(results) || results.length === 0 || !jsonCompatible(results, new WeakSet())) {
      throw new InvalidExecutionPlanError()
    }
    const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true })
    let validate: ReturnType<typeof ajv.compile>
    try {
      validate = ajv.compile(definition.configSchema)
    } catch {
      throw new InvalidExecutionPlanError()
    }
    const checked: SplitResult[] = []
    for (const result of results) {
      if (!isSplitResult(result) || !validate(result.config)) throw new InvalidExecutionPlanError()
      checked.push({ config: structuredClone(result.config), meta: structuredClone(result.meta) })
    }
    splits.set(node.id, checked)
  }

  const ordered = topologicalNodes(input.document)
  const counts = new Map<string, number>()
  const indexedNodes = new Set<string>()
  for (const node of ordered) {
    const definition = types.get(node.typeId)
    if (!definition) throw new InvalidExecutionPlanError()
    const split = splits.get(node.id)
    const incomingCounts = input.document.edges
      .filter((edge) => edge.target === node.id)
      .map((edge) => counts.get(edge.source) ?? 0)
    if (incomingCounts.some((count) => count === 0)) throw new InvalidExecutionPlanError()
    if (split) {
      if (incomingCounts.some((count) => count !== 1 && count !== split.length)) {
        throw new InvalidExecutionPlanError()
      }
      counts.set(node.id, split.length)
      indexedNodes.add(node.id)
      continue
    }
    if (joinsInputs(definition, node.config)) {
      counts.set(node.id, 1)
      continue
    }
    const expanded = [...new Set(incomingCounts.filter((count) => count > 1))]
    if (expanded.length > 1) throw new InvalidExecutionPlanError()
    counts.set(node.id, expanded[0] ?? 1)
    if (input.document.edges.some((edge) => edge.target === node.id && indexedNodes.has(edge.source))) {
      indexedNodes.add(node.id)
    }
  }

  const criticClones = new Map<string, boolean>()
  for (const node of input.document.nodes) {
    const definition = types.get(node.typeId)
    if (!definition || definition.targetMediaType === null) continue
    const targetId = typeof node.config.targetNodeId === 'string' ? node.config.targetNodeId : ''
    if (targetId === '') continue
    const targetCount = counts.get(targetId)
    if (targetCount === undefined) throw new InvalidExecutionPlanError()
    const clone = indexedNodes.has(targetId)
    criticClones.set(node.id, clone)
    if (clone) {
      counts.set(node.id, targetCount)
      indexedNodes.add(node.id)
    }
  }

  const executions: PlanExecution[] = []
  const executionIds = new Map<string, string[]>()
  for (const node of input.document.nodes) {
    const definition = types.get(node.typeId)
    if (!definition) throw new InvalidExecutionPlanError()
    const count = counts.get(node.id) ?? 1
    const split = splits.get(node.id)
    const criticClone = criticClones.get(node.id) === true
    const indexed = indexedNodes.has(node.id)
    const ids: string[] = []
    for (let index = 0; index < count; index += 1) {
      const child = split?.[index]
      const id = indexed ? `${node.id}.${index}` : input.createId()
      ids.push(id)
      executions.push({
        id,
        graphNodeId: node.id,
        typeId: node.typeId,
        config: child
          ? child.config
          : criticClone
            ? { ...node.config, targetNodeId: `${String(node.config.targetNodeId)}.${index}` }
            : node.config,
        meta: child?.meta ?? {},
        criticClone,
      })
    }
    executionIds.set(node.id, ids)
  }

  const edges: ExecutionPlan['edges'] = []
  for (const edge of input.document.edges) {
    const sourceCount = counts.get(edge.source) ?? 0
    const targetCount = counts.get(edge.target) ?? 0
    const sources = executionIds.get(edge.source) ?? []
    const targets = executionIds.get(edge.target) ?? []
    if (sourceCount === 1) {
      for (const target of targets) {
        edges.push({
          source: sources[0] ?? '',
          sourcePort: edge.sourcePort,
          target,
          targetPort: edge.targetPort,
        })
      }
    } else if (sourceCount === targetCount && sourceCount > 1) {
      for (let index = 0; index < sourceCount; index += 1) {
        edges.push({
          source: sources[index] ?? '',
          sourcePort: edge.sourcePort,
          target: targets[index] ?? '',
          targetPort: edge.targetPort,
        })
      }
    } else if (targetCount === 1 && sourceCount > 1) {
      const target = targets[0] ?? ''
      for (const source of sources) {
        edges.push({
          source,
          sourcePort: edge.sourcePort,
          target,
          targetPort: edge.targetPort,
        })
      }
    } else {
      throw new InvalidExecutionPlanError()
    }
  }

  return { executions, edges }
}

function joinsInputs(definition: NodeTypeDefinition, config: Record<string, unknown>): boolean {
  if (!definition.join) return false
  try {
    return definition.join(structuredClone(config)) === true
  } catch {
    throw new InvalidExecutionPlanError()
  }
}

function topologicalNodes(document: GraphDocument): GraphNode[] {
  const pending = new Set(document.nodes.map((node) => node.id))
  const ordered: GraphNode[] = []
  while (pending.size > 0) {
    let progressed = false
    for (const node of document.nodes) {
      if (!pending.has(node.id)) continue
      const blocked = document.edges.some((edge) => edge.target === node.id && pending.has(edge.source))
      if (blocked) continue
      ordered.push(node)
      pending.delete(node.id)
      progressed = true
    }
    if (!progressed) throw new InvalidExecutionPlanError()
  }
  return ordered
}

function isSplitResult(value: unknown): value is SplitResult {
  if (!plainObject(value)) return false
  const keys = Object.keys(value)
  if (keys.length !== 2 || !Object.hasOwn(value, 'config') || !Object.hasOwn(value, 'meta')) return false
  if (!plainObject(value.config) || !plainObject(value.meta)) return false
  return Object.values(value.meta).every((item) => typeof item === 'string')
}

function jsonCompatible(value: unknown, seen: WeakSet<object>): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value !== 'object') return false
  if (seen.has(value)) return false
  if (!Array.isArray(value) && !plainObject(value)) return false
  seen.add(value)
  const valid = Array.isArray(value)
    ? arrayJsonCompatible(value, seen)
    : Object.getOwnPropertySymbols(value).length === 0 &&
      Object.getOwnPropertyNames(value).every((key) => Object.getOwnPropertyDescriptor(value, key)?.enumerable === true) &&
      Object.values(value).every((item) => jsonCompatible(item, seen))
  seen.delete(value)
  return valid
}

function arrayJsonCompatible(value: unknown[], seen: WeakSet<object>): boolean {
  if (Object.getOwnPropertySymbols(value).length > 0 || Object.keys(value).length !== value.length) return false
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.hasOwn(value, index) || !jsonCompatible(value[index], seen)) return false
  }
  return true
}

function plainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value) as object | null
  return prototype === Object.prototype || prototype === null
}
