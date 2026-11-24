import type { ArtifactRef, ExecutionStatus } from '@orchestrator/contracts'

export type TextOutcome = {
  ref: ArtifactRef
  tokenIn: number | null
  tokenOut: number | null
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
  onCompleted: (nodeId: string, outcome: TextOutcome) => void
  onFailed: (nodeId: string) => void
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

  const ready = (node: SchedNode) => {
    for (const port of options.inputPorts(node.typeId)) {
      const edge = options.edges.find((item) => item.target === node.id && item.targetPort === port.id)
      if (!edge) {
        if (port.required) return false
        continue
      }
      if (status.get(edge.source) !== 'completed' || !outputs.has(edge.source)) return false
    }
    return true
  }

  const inputsFor = (node: SchedNode) => {
    const refs: ArtifactRef[] = []
    for (const port of options.inputPorts(node.typeId)) {
      const edge = options.edges.find((item) => item.target === node.id && item.targetPort === port.id)
      if (!edge) continue
      const ref = outputs.get(edge.source)
      if (ref) refs.push(ref)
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
      status.set(node.id, 'running')
      active += 1
      options.onRunning(node.id)
      void finish(node.id, permit, inputsFor(node))
    }
    if (active === 0) resolveSettled()
  }

  finish = async (nodeId, permit, inputs) => {
    try {
      const outcome = await options.execute(nodeId, inputs)
      status.set(nodeId, 'completed')
      outputs.set(nodeId, outcome.ref)
      options.onCompleted(nodeId, outcome)
    } catch {
      status.set(nodeId, 'failed')
      options.onFailed(nodeId)
    } finally {
      if (permit) permits += 1
      active -= 1
      kick()
    }
  }

  kick()
  await done
}
