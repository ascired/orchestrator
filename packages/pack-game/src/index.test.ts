import assert from 'node:assert/strict'
import { test } from 'node:test'
import { register } from './index.ts'

test('register adds no types', () => {
  const seen: string[] = []
  register({
    register(typeId: string) {
      seen.push(typeId)
    },
  })
  assert.deepEqual(seen, [])
})
