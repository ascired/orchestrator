import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DAGRunner, type DagNode } from './dag-runner.ts'

function memoryCache() {
  const store = new Map<string, string>()
  const gets: string[] = []
  const sets: { key: string; value: string }[] = []
  return {
    gets,
    sets,
    cache: {
      get(key: string) {
        gets.push(key)
        return store.has(key) ? (store.get(key) ?? null) : null
      },
      set(key: string, value: unknown) {
        const stored = String(value)
        sets.push({ key, value: stored })
        store.set(key, stored)
      },
    },
  }
}

function hash(node: DagNode, inputs: ReadonlyMap<string, string>): string {
  const upstream = [...inputs.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([id, value]) => `${id}=${value}`)
    .join('|')
  return `${node.id}:${upstream}`
}

test('bypassCache skips cache reads, reruns nodes, and the next plain run reads the fresh value', async () => {
  const { cache, gets, sets } = memoryCache()
  const runner = new DAGRunner(cache)
  const nodes = [{ id: 'solo' }]
  let produced = 'first'
  let executions = 0
  const execute = async () => {
    executions += 1
    return produced
  }

  const first = await runner.run(nodes, execute, hash)
  assert.equal(first.get('solo'), 'first')
  assert.equal(executions, 1)
  assert.deepEqual(gets, ['solo:'])
  assert.deepEqual(sets, [{ key: 'solo:', value: 'first' }])

  produced = 'second'
  const forced = await runner.run(nodes, execute, hash, { bypassCache: true })
  assert.equal(forced.get('solo'), 'second')
  assert.equal(executions, 2)
  assert.deepEqual(gets, ['solo:'])
  assert.deepEqual(sets, [
    { key: 'solo:', value: 'first' },
    { key: 'solo:', value: 'second' },
  ])

  const replay = await runner.run(nodes, execute, hash)
  assert.equal(replay.get('solo'), 'second')
  assert.equal(executions, 2)
  assert.deepEqual(gets, ['solo:', 'solo:'])
})

test('bypassNodeIds reruns the target and a downstream node whose input hash changed', async () => {
  const { cache, gets } = memoryCache()
  const runner = new DAGRunner(cache)
  const nodes: DagNode[] = [
    { id: 'upstream' },
    { id: 'target', dependsOn: ['upstream'] },
    { id: 'downstream', dependsOn: ['target'] },
    { id: 'parallel' },
  ]
  const produced = new Map<string, string>([
    ['upstream', 'up'],
    ['target', 'old-target'],
    ['downstream', 'down'],
    ['parallel', 'side'],
  ])
  const executions: string[] = []
  const execute = async (node: DagNode) => {
    executions.push(node.id)
    return produced.get(node.id) ?? node.id
  }

  await runner.run(nodes, execute, hash)
  assert.deepEqual(executions, ['upstream', 'target', 'downstream', 'parallel'])

  executions.length = 0
  gets.length = 0
  produced.set('target', 'new-target')
  produced.set('downstream', 'down-again')
  const rerolled = await runner.run(nodes, execute, hash, { bypassNodeIds: ['target'] })

  assert.equal(rerolled.get('upstream'), 'up')
  assert.equal(rerolled.get('parallel'), 'side')
  assert.equal(rerolled.get('target'), 'new-target')
  assert.equal(rerolled.get('downstream'), 'down-again')
  assert.deepEqual(executions, ['target', 'downstream'])
  assert.equal(gets.some((key) => key.startsWith('target:')), false)
  assert.equal(gets.some((key) => key.startsWith('upstream:')), true)
  assert.equal(gets.some((key) => key.startsWith('parallel:')), true)
  assert.equal(
    gets.some((key) => key.startsWith('downstream:') && key.includes('new-target')),
    true,
  )

  executions.length = 0
  const replay = await runner.run(nodes, execute, hash)
  assert.equal(replay.get('target'), 'new-target')
  assert.equal(replay.get('downstream'), 'down-again')
  assert.deepEqual(executions, [])
})
