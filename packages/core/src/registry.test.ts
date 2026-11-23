import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createRegistry,
  DuplicateTypeIdError,
  InvalidNodeTypeError,
  registerKernel,
  ReservedPackIdError,
  type NodeTypeDefinition,
} from './registry.ts'

const dialect = 'https://json-schema.org/draft/2020-12/schema'

function entry(typeId: string, targetMediaType: NodeTypeDefinition['targetMediaType'] = 'text'): NodeTypeDefinition {
  return {
    typeId,
    configSchema: { $schema: dialect, type: 'object' },
    ports: [
      { id: 'in', direction: 'in', mediaType: 'text', required: true },
      { id: 'out', direction: 'out', mediaType: 'image', required: false },
    ],
    targetMediaType,
  }
}

test('a new registry lists no types', () => {
  assert.deepEqual(createRegistry().list(), [])
})

test('a valid entry is listed with its four fields, in registration order', () => {
  const registry = createRegistry()
  const first = entry('fixture.one', null)
  const second = entry('fixture.two', 'image')
  registry.register(first)
  registry.register(second)
  assert.deepEqual(registry.list(), [first, second])
  assert.equal(registry.has('fixture.one'), true)
  assert.equal(registry.has('fixture.missing'), false)
})

test('a duplicate type id is rejected and the first registration stays', () => {
  const registry = createRegistry()
  const first = entry('fixture.sample')
  registry.register(first)
  assert.throws(
    () => registry.register(entry('fixture.sample', 'image')),
    (error: unknown) => {
      assert.ok(error instanceof DuplicateTypeIdError)
      assert.equal(error.typeId, 'fixture.sample')
      assert.equal(error.message, 'Duplicate type id: fixture.sample')
      return true
    },
  )
  assert.deepEqual(registry.list(), [first])
  assert.equal(registry.has('fixture.sample'), true)
})

test('pack id core is reserved and names the type id', () => {
  const registry = createRegistry()
  assert.throws(
    () => registry.register(entry('core.example')),
    (error: unknown) => {
      assert.ok(error instanceof ReservedPackIdError)
      assert.equal(error.typeId, 'core.example')
      assert.equal(error.message, 'Pack id core is reserved: core.example')
      return true
    },
  )
  assert.deepEqual(registry.list(), [])
  assert.equal(registry.has('core.example'), false)
})

test('the kernel registers both critics and register still rejects core', () => {
  const registry = createRegistry()
  registerKernel(registry)
  const listed = registry.list()
  assert.deepEqual(
    listed.map((entry) => entry.typeId),
    ['core.critic-text', 'core.critic-vision'],
  )
  assert.deepEqual(listed[0]?.ports, [])
  assert.deepEqual(listed[1]?.ports, [])
  assert.equal(listed[0]?.targetMediaType, 'text')
  assert.equal(listed[1]?.targetMediaType, 'image')
  const textSchema = listed[0]?.configSchema
  const visionSchema = listed[1]?.configSchema
  assert.deepEqual(textSchema, visionSchema)
  assert.equal(textSchema?.$schema, dialect)
  assert.equal(textSchema?.type, 'object')
  assert.equal(textSchema?.additionalProperties, false)
  assert.deepEqual(textSchema?.required, ['checklist', 'targetNodeId'])
  const properties = textSchema?.properties
  assert.ok(properties && typeof properties === 'object' && !Array.isArray(properties))
  const fields = properties as Record<string, Record<string, unknown>>
  assert.deepEqual(Object.keys(fields), ['checklist', 'bound', 'targetNodeId'])
  assert.equal(fields.checklist?.type, 'array')
  assert.equal(fields.checklist?.title, 'Checklist')
  assert.equal(fields.bound?.type, 'integer')
  assert.equal(fields.bound?.minimum, 0)
  assert.equal(fields.bound?.title, 'Bound')
  assert.equal(fields.targetNodeId?.type, 'string')
  assert.equal(fields.targetNodeId?.title, 'targetNodeId')
  assert.equal(Object.hasOwn(fields, 'tier'), false)
  const items = fields.checklist?.items
  assert.ok(items && typeof items === 'object' && !Array.isArray(items))
  const item = items as Record<string, unknown>
  assert.equal(item.type, 'object')
  assert.equal(item.additionalProperties, false)
  assert.deepEqual(item.required, ['itemId', 'text'])
  assert.deepEqual(item.properties, {
    itemId: { type: 'string' },
    text: { type: 'string' },
  })
  assert.throws(
    () => registry.register(entry('core.critic-text')),
    (error: unknown) => {
      assert.ok(error instanceof ReservedPackIdError)
      assert.equal(error.typeId, 'core.critic-text')
      assert.equal(error.message, 'Pack id core is reserved: core.critic-text')
      return true
    },
  )
  assert.deepEqual(
    registry.list().map((item) => item.typeId),
    ['core.critic-text', 'core.critic-vision'],
  )
})

test('a bad schema or port is rejected and names the type id', () => {
  const registry = createRegistry()
  const typeId = 'fixture.bad'
  assert.throws(
    () => registry.register({ ...entry(typeId), configSchema: { type: 'object' } }),
    (error: unknown) => {
      assert.ok(error instanceof InvalidNodeTypeError)
      assert.equal(error.typeId, typeId)
      assert.match(error.message, /fixture\.bad/)
      return true
    },
  )
  assert.throws(
    () =>
      registry.register({
        ...entry(typeId),
        ports: [{ id: 'in', direction: 'sideways' as 'in', mediaType: 'text', required: true }],
      }),
    (error: unknown) => {
      assert.ok(error instanceof InvalidNodeTypeError)
      assert.match(error.message, /fixture\.bad/)
      return true
    },
  )
  assert.throws(
    () => registry.register({ ...entry(typeId), targetMediaType: 'audio' as 'text' }),
    (error: unknown) => {
      assert.ok(error instanceof InvalidNodeTypeError)
      assert.match(error.message, /fixture\.bad/)
      return true
    },
  )
  assert.deepEqual(registry.list(), [])
})


test('an optional split is preserved without changing kernel registrations', () => {
  const registry = createRegistry()
  registerKernel(registry)
  const split = (config: Record<string, unknown>) => [{ config, meta: { emotion: 'calm' } }]
  registry.register({ ...entry('fixture.split', null), split })
  const registered = registry.list().find((item) => item.typeId === 'fixture.split')
  assert.equal(registered?.split, split)
  assert.equal(registry.list().filter((item) => item.typeId.startsWith('core.')).every((item) => item.split === undefined), true)
})
