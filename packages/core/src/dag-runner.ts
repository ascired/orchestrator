export type RunCache = {
  get(key: string): unknown | null
  set(key: string, value: unknown): void
}

export type RunCacheOptions = {
  bypassCache?: boolean
  bypassNodeIds?: string[]
}

export type DagNode = {
  id: string
  dependsOn?: readonly string[]
}

export function cacheReadSkipped(nodeId: string, options?: RunCacheOptions): boolean {
  if (options?.bypassCache === true) return true
  return options?.bypassNodeIds?.includes(nodeId) === true
}

export class DAGRunner {
  readonly #cache: RunCache

  constructor(cache: RunCache) {
    this.#cache = cache
  }

  read(key: string, nodeIds: readonly string[], options?: RunCacheOptions): unknown | null {
    if (nodeIds.some((id) => cacheReadSkipped(id, options))) return null
    return this.#cache.get(key)
  }

  write(key: string, value: unknown): void {
    this.#cache.set(key, value)
  }

  async run<T>(
    nodes: readonly DagNode[],
    execute: (node: DagNode, inputs: ReadonlyMap<string, T>) => Promise<T>,
    inputHash: (node: DagNode, inputs: ReadonlyMap<string, T>) => string,
    options?: RunCacheOptions,
  ): Promise<Map<string, T>> {
    const results = new Map<string, T>()
    const remaining = [...nodes]
    const done = new Set<string>()
    while (remaining.length > 0) {
      const index = remaining.findIndex((node) => (node.dependsOn ?? []).every((id) => done.has(id)))
      const node = index < 0 ? undefined : remaining[index]
      if (!node) throw new Error('The graph document is invalid.')
      remaining.splice(index, 1)
      const inputs = new Map<string, T>()
      for (const id of node.dependsOn ?? []) {
        const value = results.get(id)
        if (value !== undefined) inputs.set(id, value)
      }
      const key = inputHash(node, inputs)
      const cached = this.read(key, [node.id], options)
      const missed = cached === null || cached === undefined
      const value = missed ? await execute(node, inputs) : (cached as T)
      if (missed) this.write(key, value)
      results.set(node.id, value)
      done.add(node.id)
    }
    return results
  }
}
