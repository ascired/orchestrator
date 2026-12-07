import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  geometrySettingsSchema,
  pngMediaType,
  textMediaType,
  type ArtifactRef,
  type ExecutionContext,
  type GatewayRequest,
} from '@orchestrator/contracts'
import { register, runGameIcon, runGameImage, runGamePortrait, runGameText } from './index.ts'

const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'

test('register adds game.text, game.icon, game.portrait, game.pixel, and game.image', () => {
  const seen: {
    typeId: string
    targetMediaType: 'text' | 'image' | null
    ports: { id: string; direction: string; mediaType: string; required: boolean }[]
    configSchema: Record<string, unknown>
    split?: (config: Record<string, unknown>) => {
      config: Record<string, unknown>
      meta: Record<string, string>
    }[]
    join?: (config: Record<string, unknown>) => boolean
  }[] = []
  register({
    register(definition) {
      seen.push(definition)
    },
  })
  assert.equal(seen.length, 5)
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

  const icon = seen[1]
  assert.ok(icon)
  assert.equal(icon.typeId, 'game.icon')
  assert.equal(icon.targetMediaType, null)
  assert.equal(icon.split, undefined)
  assert.deepEqual(icon.ports, [
    { id: 'image', direction: 'in', mediaType: 'image', required: false },
    { id: 'image', direction: 'out', mediaType: 'image', required: true },
  ])
  assert.equal(icon.configSchema.$schema, schemaDialect)
  assert.equal(icon.configSchema.type, 'object')
  assert.equal(icon.configSchema.additionalProperties, false)
  assert.deepEqual(icon.configSchema.required, ['instruction'])
  assert.deepEqual(icon.configSchema.properties, {
    instruction: {
      type: 'string',
      title: 'Instruction',
    },
  })

  const portrait = seen[2]
  assert.ok(portrait)
  assert.equal(portrait.typeId, 'game.portrait')
  assert.equal(portrait.targetMediaType, null)
  assert.equal(typeof portrait.split, 'function')
  assert.deepEqual(portrait.ports, [
    { id: 'image', direction: 'in', mediaType: 'image', required: false },
    { id: 'image', direction: 'out', mediaType: 'image', required: true },
  ])
  assert.equal(portrait.configSchema.$schema, schemaDialect)
  assert.equal(portrait.configSchema.type, 'object')
  assert.equal(portrait.configSchema.additionalProperties, false)
  assert.deepEqual(portrait.configSchema.required, ['character', 'emotions'])
  assert.deepEqual(portrait.configSchema.properties, {
    character: {
      type: 'string',
      minLength: 1,
      title: 'Character',
    },
    emotions: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'string',
        minLength: 1,
      },
      title: 'Emotions',
    },
  })
  assert.deepEqual(portrait.split?.({ character: 'Kai', emotions: ['angry', 'calm', 'angry'] }), [
    { config: { character: 'Kai', emotions: ['angry'] }, meta: { character: 'Kai', emotion: 'angry' } },
    { config: { character: 'Kai', emotions: ['calm'] }, meta: { character: 'Kai', emotion: 'calm' } },
    { config: { character: 'Kai', emotions: ['angry'] }, meta: { character: 'Kai', emotion: 'angry' } },
  ])

  const pixel = seen[3]
  assert.ok(pixel)
  assert.equal(pixel.typeId, 'game.pixel')
  assert.equal(pixel.targetMediaType, null)
  assert.equal(pixel.split, undefined)
  assert.equal(pixel.join?.({}), false)
  assert.equal(pixel.join?.({ atlas: { columns: 2, cellWidth: 8, cellHeight: 8 } }), true)
  assert.deepEqual(pixel.ports, [
    { id: 'image', direction: 'in', mediaType: 'image', required: true },
    { id: 'image', direction: 'out', mediaType: 'image', required: true },
  ])
  assert.deepEqual(pixel.configSchema, geometrySettingsSchema)

  const image = seen[4]
  assert.ok(image)
  assert.equal(image.typeId, 'game.image')
  assert.equal(image.targetMediaType, null)
  assert.equal(image.split, undefined)
  assert.equal(image.join, undefined)
  assert.deepEqual(image.ports, [{ id: 'image', direction: 'out', mediaType: 'image', required: true }])
  assert.equal(image.configSchema.$schema, schemaDialect)
  assert.equal(image.configSchema.additionalProperties, false)
  assert.equal(image.configSchema.required, undefined)
  assert.deepEqual(image.configSchema.properties, {
    sha256: {
      type: 'string',
      pattern: '^[0-9a-f]{64}$',
      title: 'Image',
      contentMediaType: pngMediaType,
    },
  })
})

test('runGameImage publishes the stored PNG and does not call the gateway', async () => {
  const sha256 = 'ab'.repeat(32)
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
  let calls = 0
  const ref = await runGameImage({
    config: { sha256 },
    inputs: [],
    bible: { sha256: 'b'.repeat(64) },
    exemplars: [{ sha256: 'c'.repeat(64) }],
    misses: [{ itemId: 'face', reason: 'blurred' }],
    readBlob() {
      return bytes
    },
    async callGateway() {
      calls += 1
      throw new Error('the gateway should not be called')
    },
  })
  assert.equal(calls, 0)
  assert.deepEqual(ref, {
    sha256,
    mediaType: pngMediaType,
    byteLength: bytes.byteLength,
    meta: {},
  })
  await assert.rejects(
    () =>
      runGameImage({
        config: {},
        inputs: [],
        bible: null,
        exemplars: [],
        misses: [],
        readBlob() {
          throw new Error('read should not run')
        },
        async callGateway() {
          throw new Error('the gateway should not be called')
        },
      }),
    /The image file is missing\./,
  )
  await assert.rejects(
    () =>
      runGameImage({
        config: { sha256 },
        inputs: [],
        bible: null,
        exemplars: [],
        misses: [],
        readBlob() {
          return new Uint8Array([1, 2, 3])
        },
        async callGateway() {
          throw new Error('the gateway should not be called')
        },
      }),
    /The image file is not a PNG\./,
  )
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

test('runGameIcon sends instruction, bible, png exemplars, then input, and returns image/png ref', async () => {
  let seen: GatewayRequest | undefined
  const ref = await runGameIcon({
    config: { instruction: 'Iron key icon' },
    inputs: [{ sha256: inputSha, mediaType: pngMediaType, byteLength: 8, meta: { canonChecked: 'yes' } }],
    bible: { sha256: bibleSha },
    exemplars: [{ sha256: exemplarSha }],
    misses: [],
    readBlob() {
      throw new Error('read should not run')
    },
    async callGateway(request) {
      seen = request
      return { sha256: outputSha, byteLength: 67 }
    },
  })
  assert.deepEqual(seen, {
    tier: 'image',
    bibleSha256: bibleSha,
    exemplarSha256s: [exemplarSha],
    parts: [{ text: 'Iron key icon' }, { sha256: bibleSha }, { sha256: exemplarSha }, { sha256: inputSha }],
  })
  for (const part of seen?.parts ?? []) {
    assert.equal(Object.hasOwn(part, 'text') && Object.hasOwn(part, 'sha256'), false)
  }
  assert.deepEqual(ref, {
    sha256: outputSha,
    mediaType: pngMediaType,
    byteLength: 67,
    meta: { canonChecked: 'yes' },
  })

  let noBibleSeen: GatewayRequest | undefined
  const noBibleRef = await runGameIcon({
    config: { instruction: 'Coin icon' },
    inputs: [],
    bible: null,
    exemplars: [],
    misses: [],
    readBlob() {
      throw new Error('read should not run')
    },
    async callGateway(request) {
      noBibleSeen = request
      return { sha256: outputSha, byteLength: 67 }
    },
  })
  assert.deepEqual(noBibleSeen?.parts, [{ text: 'Coin icon' }])
  assert.deepEqual(noBibleRef.meta, { canonChecked: 'no' })
})

test('runGamePortrait sends character, emotion, bible, png exemplars, input, and misses, and returns image/png ref', async () => {
  let seen: GatewayRequest | undefined
  const ref = await runGamePortrait({
    config: { character: 'Kai', emotions: ['angry'] },
    inputs: [{ sha256: inputSha, mediaType: pngMediaType, byteLength: 8, meta: { canonChecked: 'yes' } }],
    bible: { sha256: bibleSha },
    exemplars: [{ sha256: exemplarSha }],
    misses: [{ itemId: 'item-1', reason: 'wrong expression' }],
    readBlob() {
      throw new Error('read should not run')
    },
    async callGateway(request) {
      seen = request
      return { sha256: outputSha, byteLength: 67 }
    },
  })
  assert.deepEqual(seen, {
    tier: 'image',
    bibleSha256: bibleSha,
    exemplarSha256s: [exemplarSha],
    parts: [
      { text: 'Kai' },
      { text: 'angry' },
      { sha256: bibleSha },
      { sha256: exemplarSha },
      { sha256: inputSha },
      { text: 'item-1\nwrong expression' },
    ],
  })
  for (const part of seen?.parts ?? []) {
    assert.equal(Object.hasOwn(part, 'text') && Object.hasOwn(part, 'sha256'), false)
  }
  assert.deepEqual(ref, {
    sha256: outputSha,
    mediaType: pngMediaType,
    byteLength: 67,
    meta: { character: 'Kai', emotion: 'angry', canonChecked: 'yes' },
  })

  let noBibleSeen: GatewayRequest | undefined
  const noBibleRef = await runGamePortrait({
    config: { character: 'Kai', emotions: ['calm'] },
    inputs: [],
    bible: null,
    exemplars: [],
    misses: [],
    readBlob() {
      throw new Error('read should not run')
    },
    async callGateway(request) {
      noBibleSeen = request
      return { sha256: outputSha, byteLength: 67 }
    },
  })
  assert.deepEqual(noBibleSeen?.parts, [{ text: 'Kai' }, { text: 'calm' }])
  assert.deepEqual(noBibleRef.meta, { character: 'Kai', emotion: 'calm', canonChecked: 'no' })
})
