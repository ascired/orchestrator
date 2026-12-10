import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { cacheKey, canonicalJson, isCachedCriticValue, isCachedGeneratorValue } from './cache.ts'

const sha = (text: string) => createHash('sha256').update(text).digest('hex')

test('cache key follows material order with sorted nested keys and no-fraction integers', () => {
  const key = cacheKey({
    typeId: 'game.text',
    config: { kind: 'lore', instruction: 'write', bound: 2 },
    inputSha256s: [sha('in-a'), sha('in-b')],
    bibleVersionId: '00000000-0000-4000-8000-0000000000b1',
    exemplarSha256s: [sha('ex-b'), sha('ex-a')],
    binding: { tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1' },
  })
  const payload = [
    'game.text',
    { bound: 2, instruction: 'write', kind: 'lore' },
    [sha('in-a'), sha('in-b')],
    '00000000-0000-4000-8000-0000000000b1',
    [sha('ex-b'), sha('ex-a')],
    { mode: 'local', target: 'http://127.0.0.1:11434/v1', tier: 'text' },
  ]
  assert.equal(key, createHash('sha256').update(Buffer.from(JSON.stringify(payload), 'utf8')).digest('hex'))
  assert.equal(canonicalJson({ z: 1, a: { c: 2, b: 3 } }), '{"a":{"b":3,"c":2},"z":1}')
  assert.equal(canonicalJson(2), '2')
  assert.equal(JSON.stringify(2), '2')
})

test('absent optional inputs are omitted and exemplar order is preserved unsorted', () => {
  const withOptional = cacheKey({
    typeId: 'game.text',
    config: { kind: 'lore', instruction: 'a' },
    inputSha256s: [sha('upstream')],
    bibleVersionId: '',
    exemplarSha256s: [sha('second'), sha('first')],
    binding: '',
  })
  const withoutOptional = cacheKey({
    typeId: 'game.text',
    config: { kind: 'lore', instruction: 'a' },
    inputSha256s: [],
    bibleVersionId: '',
    exemplarSha256s: [sha('second'), sha('first')],
    binding: '',
  })
  assert.notEqual(withOptional, withoutOptional)
  const sortedExemplars = cacheKey({
    typeId: 'game.text',
    config: { kind: 'lore', instruction: 'a' },
    inputSha256s: [],
    bibleVersionId: '',
    exemplarSha256s: [sha('first'), sha('second')],
    binding: '',
  })
  assert.notEqual(withoutOptional, sortedExemplars)
})

test('binding snapshot and empty bible or binding change the key', () => {
  const base = {
    typeId: 'core.critic-text',
    config: { checklist: [{ itemId: 'i', text: 'voice' }], targetNodeId: 'n', bound: 1 },
    inputSha256s: [sha('target')],
    bibleVersionId: '',
    exemplarSha256s: [] as string[],
    binding: { tier: 'text', mode: 'openrouter' as const, target: 'openai/gpt-4o-mini' },
  }
  const hosted = cacheKey(base)
  const local = cacheKey({
    ...base,
    binding: { tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1' },
  })
  const unset = cacheKey({ ...base, binding: '' })
  const withBible = cacheKey({ ...base, bibleVersionId: '00000000-0000-4000-8000-0000000000b1' })
  assert.notEqual(hosted, local)
  assert.notEqual(hosted, unset)
  assert.notEqual(hosted, withBible)
})

test('an image endpoint changes only an image cache key', () => {
  const material = {
    typeId: 'game.portrait',
    config: { character: 'Boris' },
    inputSha256s: [] as string[],
    bibleVersionId: '',
    exemplarSha256s: [] as string[],
  }
  const images = cacheKey({
    ...material,
    binding: { tier: 'image', mode: 'openrouter', target: 'author/model', imageEndpoint: 'images' },
  })
  const chat = cacheKey({
    ...material,
    binding: { tier: 'image', mode: 'openrouter', target: 'author/model', imageEndpoint: 'chat' },
  })
  const text = cacheKey({
    ...material,
    binding: { tier: 'text', mode: 'openrouter', target: 'author/model' },
  })
  const textPayload = [
    'game.portrait',
    { character: 'Boris' },
    [],
    '',
    [],
    { mode: 'openrouter', target: 'author/model', tier: 'text' },
  ]
  const imagePayload = [
    'game.portrait',
    { character: 'Boris' },
    [],
    '',
    [],
    { imageEndpoint: 'images', mode: 'openrouter', target: 'author/model', tier: 'image' },
  ]
  const local = {
    typeId: 'game.portrait',
    config: { character: 'Boris' },
    inputSha256s: [] as string[],
    bibleVersionId: '',
    exemplarSha256s: [] as string[],
  }
  const imagesLocal = cacheKey({
    ...local,
    binding: { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8188', imageEndpoint: 'images' },
  })
  const chatLocal = cacheKey({
    ...local,
    binding: { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8188', imageEndpoint: 'chat' },
  })
  const imagesWithModel = cacheKey({
    ...local,
    binding: {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:8188',
      imageEndpoint: 'images',
      model: 'sd15/v1-5-pruned-emaonly.safetensors',
    },
  })
  const chatWithModel = cacheKey({
    ...local,
    binding: {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:8188',
      imageEndpoint: 'chat',
      model: 'sd15/v1-5-pruned-emaonly.safetensors',
    },
  })
  const comfyA = cacheKey({
    ...local,
    binding: {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:8188',
      imageEndpoint: 'comfy',
      model: 'sd15/v1-5-pruned-emaonly.safetensors',
    },
  })
  const comfyB = cacheKey({
    ...local,
    binding: {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:8188',
      imageEndpoint: 'comfy',
      model: 'flux/flux1-dev.safetensors',
    },
  })
  const imagesLocalPayload = [
    'game.portrait',
    { character: 'Boris' },
    [],
    '',
    [],
    { imageEndpoint: 'images', mode: 'local', target: 'http://127.0.0.1:8188', tier: 'image' },
  ]
  const chatLocalPayload = [
    'game.portrait',
    { character: 'Boris' },
    [],
    '',
    [],
    { imageEndpoint: 'chat', mode: 'local', target: 'http://127.0.0.1:8188', tier: 'image' },
  ]
  const comfyPayload = [
    'game.portrait',
    { character: 'Boris' },
    [],
    '',
    [],
    {
      imageEndpoint: 'comfy',
      mode: 'local',
      model: 'sd15/v1-5-pruned-emaonly.safetensors',
      target: 'http://127.0.0.1:8188',
      tier: 'image',
    },
  ]
  assert.notEqual(images, chat)
  assert.notEqual(imagesLocal, chatLocal)
  assert.notEqual(imagesLocal, comfyA)
  assert.notEqual(comfyA, comfyB)
  assert.equal(imagesWithModel, imagesLocal)
  assert.equal(chatWithModel, chatLocal)
  const vision = cacheKey({
    ...material,
    binding: { tier: 'vision', mode: 'local', target: 'http://127.0.0.1:8188' },
  })
  const visionPayload = [
    'game.portrait',
    { character: 'Boris' },
    [],
    '',
    [],
    { mode: 'local', target: 'http://127.0.0.1:8188', tier: 'vision' },
  ]
  assert.equal(images, createHash('sha256').update(Buffer.from(JSON.stringify(imagePayload), 'utf8')).digest('hex'))
  assert.equal(text, createHash('sha256').update(Buffer.from(JSON.stringify(textPayload), 'utf8')).digest('hex'))
  assert.equal(vision, createHash('sha256').update(Buffer.from(JSON.stringify(visionPayload), 'utf8')).digest('hex'))
  assert.equal(
    imagesLocal,
    createHash('sha256').update(Buffer.from(JSON.stringify(imagesLocalPayload), 'utf8')).digest('hex'),
  )
  assert.equal(chatLocal, createHash('sha256').update(Buffer.from(JSON.stringify(chatLocalPayload), 'utf8')).digest('hex'))
  assert.equal(comfyA, createHash('sha256').update(Buffer.from(JSON.stringify(comfyPayload), 'utf8')).digest('hex'))
  assert.equal(JSON.stringify(imagesLocalPayload).includes('model'), false)
  assert.equal(JSON.stringify(chatLocalPayload).includes('model'), false)
})

test('portless critic input is the target artifact hash alone', () => {
  const key = cacheKey({
    typeId: 'core.critic-text',
    config: { checklist: [], targetNodeId: 't' },
    inputSha256s: [sha('artifact')],
    bibleVersionId: '',
    exemplarSha256s: [],
    binding: '',
  })
  const empty = cacheKey({
    typeId: 'core.critic-text',
    config: { checklist: [], targetNodeId: 't' },
    inputSha256s: [],
    bibleVersionId: '',
    exemplarSha256s: [],
    binding: '',
  })
  assert.notEqual(key, empty)
})

test('generator and critic cache value guards require a full pass shape', () => {
  const hash = sha('body')
  assert.equal(
    isCachedGeneratorValue({
      kind: 'generator',
      refs: [{ sha256: hash, mediaType: 'text/plain; charset=utf-8', byteLength: 4, meta: { kind: 'lore' } }],
    }),
    true,
  )
  assert.equal(isCachedGeneratorValue({ kind: 'generator', refs: [{ sha256: hash }] }), false)
  assert.equal(
    isCachedCriticValue({ kind: 'critic', rows: [{ itemId: 'i', result: 'met', reason: null }] }),
    true,
  )
  assert.equal(
    isCachedCriticValue({ kind: 'critic', rows: [{ itemId: 'i', result: 'missed', reason: 'no' }] }),
    false,
  )
})
