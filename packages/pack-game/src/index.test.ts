import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { textMediaType, type ArtifactRef, type ExecutionContext, type GatewayRequest } from '@orchestrator/contracts'
import { register, runGameText } from './index.ts'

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

const inputSha = 'a'.repeat(64)
const bibleSha = 'b'.repeat(64)
const exemplarSha = 'c'.repeat(64)
const outputSha = 'd'.repeat(64)

function artifact(sha256: string): ArtifactRef {
  return {
    sha256,
    mediaType: textMediaType,
    byteLength: 4,
    meta: { kind: 'lore', canonChecked: 'yes' },
  }
}

test('runGameText sends instruction, inputs, the bible, then text exemplars, and misses stays empty', async () => {
  let seen: GatewayRequest | undefined
  const context: ExecutionContext = {
    config: { kind: 'corporate-letter', instruction: 'Write' },
    inputs: [artifact(inputSha)],
    bible: { sha256: bibleSha },
    exemplars: [{ sha256: exemplarSha }],
    misses: [],
    readBlob() {
      throw new Error('read should not run')
    },
    async callGateway(request) {
      seen = request
      return { text: 'Dear board', sha256: outputSha, byteLength: 10 }
    },
  }
  const ref = await runGameText(context)
  assert.equal(context.misses.length, 0)
  assert.deepEqual(seen, {
    tier: 'text',
    bibleSha256: bibleSha,
    exemplarSha256s: [exemplarSha],
    parts: [{ text: 'Write' }, { sha256: inputSha }, { sha256: bibleSha }, { sha256: exemplarSha }],
  })
  assert.equal(Object.hasOwn(seen ?? {}, 'misses'), false)
  for (const part of seen?.parts ?? []) {
    assert.equal(Object.hasOwn(part, 'text') && Object.hasOwn(part, 'sha256'), false)
  }
  assert.equal(ref.meta.kind, 'corporate-letter')
  assert.equal(ref.meta.canonChecked, 'yes')
  assert.equal(ref.mediaType, textMediaType)
  assert.equal(ref.sha256, outputSha)
  assert.equal(ref.byteLength, 10)
})

test('an absent bible omits that part and a non-string result publishes no ref', async () => {
  let seen: GatewayRequest | undefined
  const ref = await runGameText({
    config: { kind: 'dialogue', instruction: 'Say' },
    inputs: [],
    bible: null,
    exemplars: [],
    misses: [],
    readBlob() {
      throw new Error('read should not run')
    },
    async callGateway(request) {
      seen = request
      return { text: 'Hello', sha256: outputSha, byteLength: 5 }
    },
  })
  assert.deepEqual(seen?.parts, [{ text: 'Say' }])
  assert.equal(seen?.bibleSha256, null)
  assert.deepEqual(seen?.exemplarSha256s, [])
  assert.equal(ref.meta.kind, 'dialogue')
  assert.equal(ref.meta.canonChecked, 'no')
  await assert.rejects(() =>
    runGameText({
      config: { kind: 'lore', instruction: 'Write' },
      inputs: [],
      bible: null,
      exemplars: [],
      misses: [],
      readBlob() {
        return new Uint8Array()
      },
      async callGateway() {
        return { text: null as unknown as string, sha256: outputSha, byteLength: 0 }
      },
    }),
  )
})

test('a miss adds one text part and an empty list adds none', async () => {
  const seen: GatewayRequest[] = []
  const base = {
    config: { kind: 'lore' as const, instruction: 'Write' },
    inputs: [],
    bible: null,
    exemplars: [],
    readBlob() {
      return new Uint8Array()
    },
    async callGateway(request: GatewayRequest) {
      seen.push(request)
      return { text: 'Hello', sha256: outputSha, byteLength: 5 }
    },
  }
  await runGameText({ ...base, misses: [] })
  await runGameText({
    ...base,
    misses: [
      { itemId: 'item-a', reason: 'too sharp' },
      { itemId: 'item-b', reason: 'no judgment recorded' },
    ],
  })
  assert.deepEqual(seen[0]?.parts, [{ text: 'Write' }])
  assert.deepEqual(seen[1]?.parts, [
    { text: 'Write' },
    { text: 'item-a\ntoo sharp' },
    { text: 'item-b\nno judgment recorded' },
  ])
})

test('the pack does not import the kernel', () => {
  const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
  assert.equal(source.includes('@orchestrator/core'), false)
})
