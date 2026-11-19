import assert from 'node:assert/strict'
import { test } from 'node:test'
import { register } from './index.ts'

const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'

test('register adds game.text', () => {
  const seen: {
    typeId: string
    targetMediaType: 'text' | 'image' | null
    ports: { id: string; direction: string; mediaType: string; required: boolean }[]
    configSchema: Record<string, unknown>
  }[] = []
  register({
    register(definition) {
      seen.push(definition)
    },
  })
  assert.equal(seen.length, 1)
  const entry = seen[0]
  assert.ok(entry)
  assert.equal(entry.typeId, 'game.text')
  assert.equal(entry.targetMediaType, null)
  assert.deepEqual(entry.ports, [
    { id: 'text', direction: 'in', mediaType: 'text', required: false },
    { id: 'text', direction: 'out', mediaType: 'text', required: true },
  ])
  assert.equal(entry.configSchema.$schema, schemaDialect)
  assert.equal(entry.configSchema.type, 'object')
  assert.equal(entry.configSchema.additionalProperties, false)
  assert.deepEqual(entry.configSchema.required, ['kind', 'instruction'])
  const properties = entry.configSchema.properties
  assert.ok(properties && typeof properties === 'object' && !Array.isArray(properties))
  assert.deepEqual(properties, {
    kind: {
      type: 'string',
      enum: ['lore', 'dialogue', 'corporate-letter'],
      title: 'Kind',
    },
    instruction: {
      type: 'string',
      title: 'Instruction',
    },
  })
})
