import type { ArtifactRef, ExecutionStatus } from '@orchestrator/contracts'
import { CountedFailure } from './gateway.ts'

export type TextOutcome = {
  ref: ArtifactRef
  tokenIn: number | null
  tokenOut: number | null
}

export type SchedulerControl = {
  requeue(nodeId: string): void
  markFailed(nodeId: string): void
  complete(nodeId: string): void
}

type SchedNode = { id: string; typeId: string }
type SchedEdge = { source: string; target: string; targetPort: string }
type InputPort = { id: string; required: boolean }

export async function runTextNodes(options: {
  nodes: readonly SchedNode[]
  edges: readonly SchedEdge[]
  inputPorts: (typeId: string) => readonly InputPort[]
  isText: (typeId: string) => boolean
  localLimit: number
  needsPermit: (nodeId: string) => boolean
  execute: (nodeId: string, inputs: ArtifactRef[]) => Promise<TextOutcome>
  onRunning: (nodeId: string) => void
  onRetrying?: (nodeId: string) => void
  onCompleted: (nodeId: string, outcome: TextOutcome) => void
  onFailed: (nodeId: string, error: unknown) => void
  isRetry?: (nodeId: string) => boolean
  holdsDownstream?: (nodeId: string) => boolean
  afterPermit?: (
    nodeId: string,
    outcome: TextOutcome | null,
    error: unknown,
    control: SchedulerControl,
  ) => Promise<void>
  initialStatuses?: ReadonlyMap<string, ExecutionStatus>
  initialOutputs?: ReadonlyMap<string, ArtifactRef>
}): Promise<void> {
  const status = new Map<string, ExecutionStatus>()
  const outputs = new Map<string, ArtifactRef>()
  const textNodes = options.nodes.filter((node) => options.isText(node.typeId))
  for (const node of textNodes) status.set(node.id, options.initialStatuses?.get(node.id) ?? 'queued')
  if (options.initialOutputs) {
    for (const [nodeId, ref] of options.initialOutputs) outputs.set(nodeId, ref)
  }

  let permits = options.localLimit
  let active = 0
  let judging = 0
  let settled = false
  let resolveSettled = () => {}
  const done = new Promise<void>((resolve) => {
    resolveSettled = () => {
      if (settled) return
      settled = true
      resolve()
    }
  })

  const incoming = (nodeId: string) => options.edges.filter((edge) => edge.target === nodeId)

  const portEdges = (nodeId: string, portId: string) =>
    options.edges.filter((item) => item.target === nodeId && item.targetPort === portId)

  const ready = (node: SchedNode) => {
    for (const port of options.inputPorts(node.typeId)) {
      const edges = portEdges(node.id, port.id)
      if (edges.length === 0) {
        if (port.required) return false
        continue
      }
      for (const edge of edges) {
        if (options.holdsDownstream?.(edge.source)) return false
        if (status.get(edge.source) !== 'completed' || !outputs.has(edge.source)) return false
      }
    }
    return true
  }

  const inputsFor = (node: SchedNode) => {
    const refs: ArtifactRef[] = []
    for (const port of options.inputPorts(node.typeId)) {
      for (const edge of portEdges(node.id, port.id)) {
        const ref = outputs.get(edge.source)
        if (ref) refs.push(ref)
      }
    }
    return refs
  }

  let finish: (nodeId: string, permit: boolean, inputs: ArtifactRef[]) => Promise<void> = async () => {}

  const kick = () => {
    for (const node of textNodes) {
      if (status.get(node.id) !== 'queued') continue
      if (incoming(node.id).some((edge) => status.get(edge.source) === 'failed')) continue
      if (!ready(node)) continue
      const permit = options.needsPermit(node.id)
      if (permit && permits <= 0) continue
      if (permit) permits -= 1
      if (options.isRetry?.(node.id)) {
        status.set(node.id, 'retrying')
        options.onRetrying?.(node.id)
      }
      status.set(node.id, 'running')
      active += 1
      options.onRunning(node.id)
      void finish(node.id, permit, inputsFor(node))
    }
    if (active === 0 && judging === 0) resolveSettled()
  }

  finish = async (nodeId, permit, inputs) => {
    let outcome: TextOutcome | null = null
    let error: unknown = null
    try {
      outcome = await options.execute(nodeId, inputs)
      status.set(nodeId, 'completed')
      outputs.set(nodeId, outcome.ref)
      options.onCompleted(nodeId, outcome)
    } catch (caught) {
      error = caught
      if (!(caught instanceof CountedFailure) || !options.afterPermit) {
        status.set(nodeId, 'failed')
        options.onFailed(nodeId, caught)
      }
    } finally {
      if (permit) permits += 1
      active -= 1
      if (options.afterPermit) {
        judging += 1
        try {
          await options.afterPermit(nodeId, outcome, error, {
            requeue(id) {
              status.set(id, 'queued')
            },
            markFailed(id) {
              status.set(id, 'failed')
              outputs.delete(id)
            },
            complete(id) {
              status.set(id, 'completed')
            },
          })
        } finally {
          judging -= 1
          kick()
        }
      } else {
        kick()
      }
    }
  }

  kick()
  await done
}
