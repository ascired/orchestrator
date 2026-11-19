import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createRegistry,
  DuplicateTypeIdError,
  InvalidNodeTypeError,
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
