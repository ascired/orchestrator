import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRegistry, DuplicateTypeIdError } from './registry.ts'

test('a new registry lists no types', () => {
  assert.deepEqual(createRegistry().list(), [])
})

test('a duplicate type id is rejected and the first registration stays', () => {
  const registry = createRegistry()
  registry.register('game.text')
  assert.throws(
    () => registry.register('game.text'),
    (error: unknown) => {
      assert.ok(error instanceof DuplicateTypeIdError)
      assert.equal(error.typeId, 'game.text')
      assert.match(error.message, /game\.text/)
      return true
    },
  )
  assert.deepEqual(registry.list(), ['game.text'])
  assert.equal(registry.has('game.text'), true)
})
