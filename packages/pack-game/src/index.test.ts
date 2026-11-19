import assert from 'node:assert/strict'
import { test } from 'node:test'
import { register } from './index.ts'

test('register adds no types', () => {
  const seen: string[] = []
  register({
    register(definition) {
      seen.push(definition.typeId)
    },
  })
  assert.deepEqual(seen, [])
})
