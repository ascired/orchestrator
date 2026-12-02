import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { GraphDocument } from '@orchestrator/contracts'
import { createExecutionPlan, InvalidExecutionPlanError } from './execution-plan.ts'
import type { NodeTypeDefinition } from './registry.ts'

const dialect = 'https://json-schema.org/draft/2020-12/schema'
const firstNodeId = '00000000-0000-4000-8000-000000000001'
const secondNodeId = '00000000-0000-4000-8000-000000000002'

function document(config: Record<string, unknown> = {}, secondConfig?: Record<string, unknown>): GraphDocument {
  return {
    schemaVersion: 1,
    id: '00000000-0000-4000-8000-0000000000aa',
    name: 'Plan',
    nodes: [
      { id: firstNodeId, typeId: 'fixture.first', position: { x: 0, y: 0 }, config },
      ...(secondConfig === undefined ? [] : [
        { id: secondNodeId, typeId: 'fixture.second', position: { x: 0, y: 0 }, config: secondConfig },
      ]),
    ],
    edges: [],
  }
}

function type(
  typeId: string,
  split: NonNullable<NodeTypeDefinition['split']>,
  id = `urn:example:${typeId}`,
): NodeTypeDefinition {
  return {
    typeId,
    configSchema: { $schema: dialect, $id: id, type: 'object' },
    ports: [],
    targetMediaType: null,
    split,
  }
}

function plan(documentValue: GraphDocument, types: NodeTypeDefinition[]) {
  return createExecutionPlan({
    document: documentValue,
    types,
    createId: () => '00000000-0000-4000-8000-0000000000ff',
  })
}

test('checked split children do not retain callback-owned config or meta objects', () => {
  const sharedConfig = { value: 'before' }
  const sharedMeta = { emotion: 'calm' }
  const result = plan(document({}, {}), [
    type('fixture.first', () => [{ config: sharedConfig, meta: sharedMeta }]),
    type('fixture.second', () => {
      sharedConfig.value = 'after'
      sharedMeta.emotion = 'sharp'
      return [{ config: { value: 'second' }, meta: {} }]
    }),
  ])
  assert.deepEqual(result.executions.map((execution) => [execution.config, execution.meta]), [
    [{ value: 'before' }, { emotion: 'calm' }],
    [{ value: 'second' }, {}],
  ])
})

test('independent split schemas can reuse the same $id', () => {
  const result = plan(document({}, {}), [
    type('fixture.first', () => [{ config: {}, meta: {} }], 'urn:example:shared'),
    type('fixture.second', () => [{ config: {}, meta: {} }], 'urn:example:shared'),
  ])
  assert.deepEqual(result.executions.map((execution) => execution.id), [`${firstNodeId}.0`, `${secondNodeId}.0`])
})

test('a join keeps one execution and fans every upstream image into it in order', () => {
  const sourceId = firstNodeId
  const pixelId = secondNodeId
  const edgeId = '00000000-0000-4000-8000-0000000000e1'
  const graph: GraphDocument = {
    schemaVersion: 1,
    id: '00000000-0000-4000-8000-0000000000aa',
    name: 'Plan',
    nodes: [
      { id: sourceId, typeId: 'fixture.first', position: { x: 0, y: 0 }, config: {} },
      {
        id: pixelId,
        typeId: 'fixture.second',
        position: { x: 40, y: 0 },
        config: { atlas: { columns: 2 } },
      },
    ],
    edges: [
      { id: edgeId, source: sourceId, sourcePort: 'image', target: pixelId, targetPort: 'image' },
    ],
  }
  const joined = plan(graph, [
    type('fixture.first', () => [
      { config: {}, meta: { emotion: 'calm' } },
      { config: {}, meta: { emotion: 'angry' } },
    ]),
    {
      ...type('fixture.second', () => [{ config: {}, meta: {} }]),
      split: undefined,
      join: (config) => Object.hasOwn(config, 'atlas'),
    },
  ])
  assert.deepEqual(
    joined.executions.map((execution) => execution.id),
    [`${sourceId}.0`, `${sourceId}.1`, '00000000-0000-4000-8000-0000000000ff'],
  )
  assert.deepEqual(joined.edges.map((edge) => [edge.source, edge.target]), [
    [`${sourceId}.0`, '00000000-0000-4000-8000-0000000000ff'],
    [`${sourceId}.1`, '00000000-0000-4000-8000-0000000000ff'],
  ])

  const zipped = plan(graph, [
    type('fixture.first', () => [
      { config: {}, meta: { emotion: 'calm' } },
      { config: {}, meta: { emotion: 'angry' } },
    ]),
    { ...type('fixture.second', () => [{ config: {}, meta: {} }]), split: undefined },
  ])
  assert.deepEqual(zipped.edges.map((edge) => [edge.source, edge.target]), [
    [`${sourceId}.0`, `${pixelId}.0`],
    [`${sourceId}.1`, `${pixelId}.1`],
  ])
})

test('a throwing join refuses the plan', () => {
  const graph = document({}, {})
  graph.edges = []
  assert.throws(
    () =>
      plan(graph, [
        type('fixture.first', () => [{ config: {}, meta: {} }]),
        {
          ...type('fixture.second', () => [{ config: {}, meta: {} }]),
          split: undefined,
          join: () => {
            throw new Error('join failed')
          },
        },
      ]),
    InvalidExecutionPlanError,
  )
})

test('non-enumerable config and meta properties are not JSON-compatible', () => {
  const config = {}
  Object.defineProperty(config, 'hidden', { value: 'config' })
  const nested = { nested: {} }
  Object.defineProperty(nested.nested, 'hidden', { value: 'nested' })
  const meta = {}
  Object.defineProperty(meta, 'emotion', { value: 7 })
  for (const result of [
    { config, meta: {} },
    { config: nested, meta: {} },
    { config: {}, meta },
  ]) {
    assert.throws(
      () => plan(document(), [type('fixture.first', () => [result])]),
      InvalidExecutionPlanError,
    )
  }
})
