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
