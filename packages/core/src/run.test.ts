import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { textMediaType, type ArtifactRef, type GatewayRequest } from '@orchestrator/contracts'
import { createGateway, GatewayError, runTextNodes, type TextOutcome } from './index.ts'

const bibleSha = sha('bible')
const exemplarSha = sha('exemplar-b')
const earlierSha = sha('exemplar-a')
const inputSha = sha('input')

function sha(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

function ref(seed: string): ArtifactRef {
  const bytes = Buffer.from(seed, 'utf8')
  return {
    sha256: sha(seed),
    mediaType: textMediaType,
    byteLength: bytes.length,
    meta: { kind: 'lore', canonChecked: 'yes' },
  }
}

function request(patch: Partial<GatewayRequest> = {}): GatewayRequest {
  return {
    tier: 'text',
    bibleSha256: bibleSha,
    exemplarSha256s: [exemplarSha, earlierSha],
    parts: [{ text: 'Write' }, { sha256: bibleSha }],
    ...patch,
  }
}

function gateway(options: {
  route?: { mode: 'local'; baseUrl: string; model: string } | { mode: 'openrouter'; model: string } | null
  credential?: string | null
  blobs?: Record<string, string>
  fetch?: typeof fetch
}) {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const reads: string[] = []
  const writes: string[] = []
  const blobs = new Map<string, Uint8Array>(
    Object.entries(options.blobs ?? { [bibleSha]: 'The bible' }).map(([key, value]) => [key, Buffer.from(value, 'utf8')]),
  )
  const fetchImpl: typeof fetch =
    options.fetch ??
    (async (input, init) => {
      calls.push({ url: String(input), init })
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Dear board' } }],
          usage: { prompt_tokens: 3, completion_tokens: 5, cost: 0.12 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })
  const client = createGateway({
    fetch: fetchImpl,
    readBlob(hash) {
      reads.push(hash)
      return blobs.get(hash) ?? null
    },
    writeBlob(bytes) {
      const hash = createHash('sha256').update(bytes).digest('hex')
      writes.push(hash)
      return { sha256: hash, byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [exemplarSha, earlierSha],
    route: options.route === undefined ? { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'local' } : options.route,
    credential: options.credential === undefined ? null : options.credential,
  })
  return { client, calls, reads, writes }
}

test('a mismatched bible or exemplar list does not call fetch', async () => {
  const bible = gateway({})
  await assert.rejects(
    () => bible.client.call(request({ bibleSha256: sha('other') })),
    (error: unknown) => error instanceof GatewayError && error.code === 'context-mismatch',
  )
  assert.deepEqual(bible.calls, [])
  assert.deepEqual(bible.reads, [])
  assert.deepEqual(bible.writes, [])

  const order = gateway({})
  await assert.rejects(
    () => order.client.call(request({ exemplarSha256s: [earlierSha, exemplarSha] })),
    (error: unknown) => error instanceof GatewayError && error.code === 'context-mismatch',
  )
  assert.deepEqual(order.calls, [])
  assert.deepEqual(order.reads, [])
})

test('a missing credential or an unset route does not call fetch', async () => {
  const missing = gateway({ route: { mode: 'openrouter', model: 'author/model' }, credential: null })
  await assert.rejects(
    () => missing.client.call(request()),
    (error: unknown) => error instanceof GatewayError && error.code === 'credential-missing',
  )
  assert.deepEqual(missing.calls, [])
  assert.deepEqual(missing.writes, [])

  const unset = gateway({ route: null, credential: 'sk-secret' })
  await assert.rejects(
    () => unset.client.call(request()),
    (error: unknown) => error instanceof GatewayError && error.code === 'route-unset',
  )
  assert.deepEqual(unset.calls, [])
})

test('a local call posts the snapshotted model and does not contact OpenRouter', async () => {
  const local = gateway({
    route: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'llama' },
    blobs: { [bibleSha]: 'The bible' },
  })
  const result = await local.client.call(request())
  assert.equal(local.calls.length, 1)
  assert.equal(local.calls[0]?.url, 'http://127.0.0.1:11434/v1/chat/completions')
  assert.equal(local.calls[0]?.url.includes('openrouter.ai'), false)
  const init = local.calls[0]?.init
  assert.equal(JSON.stringify(init?.headers).includes('Authorization'), false)
  const body = JSON.parse(String(init?.body)) as { model: string; messages: { role: string; content: string }[] }
  assert.equal(body.model, 'llama')
  assert.deepEqual(body.messages, [{ role: 'user', content: 'Write\n\nThe bible' }])
  assert.equal(result.amount, '0')
  assert.equal(result.currency, null)
  assert.equal(result.mode, 'local')
  assert.equal(result.tokenIn, 3)
  assert.equal(result.tokenOut, 5)
  assert.equal(result.text, 'Dear board')
  assert.equal(local.writes.length, 1)
})

test('OpenRouter records the hosted amount and a missing blob does not call fetch', async () => {
  const hosted = gateway({
    route: { mode: 'openrouter', model: 'author/model' },
    credential: 'sk-secret',
    fetch: async (input, init) => {
      hosted.calls.push({ url: String(input), init })
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Noted' } }],
          usage: { cost: Number.NaN, prompt_tokens: 1.5 },
        }),
        { status: 200 },
      )
    },
  })
  const result = await hosted.client.call(request({ parts: [{ text: 'Write' }] }))
  assert.equal(hosted.calls[0]?.url, 'https://openrouter.ai/api/v1/chat/completions')
  const headers = hosted.calls[0]?.init?.headers as Record<string, string>
  assert.equal(headers.Authorization, 'Bearer sk-secret')
  const body = JSON.parse(String(hosted.calls[0]?.init?.body)) as { model: string }
  assert.equal(body.model, 'author/model')
  assert.equal(result.amount, '0')
  assert.equal(result.currency, null)
  assert.equal(result.tokenIn, null)
  assert.equal(result.tokenOut, null)
  assert.equal(result.mode, 'openrouter')

  const priced = gateway({
    route: { mode: 'openrouter', model: 'author/model' },
    credential: 'sk-secret',
  })
  const pricedResult = await priced.client.call(request({ parts: [{ text: 'Write' }] }))
  assert.equal(pricedResult.amount, '0.12')
  assert.equal(pricedResult.currency, null)
  const tiny = gateway({
    route: { mode: 'openrouter', model: 'author/model' },
    credential: 'sk-secret',
    fetch: async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Noted' } }],
          usage: { cost: 1e-7 },
        }),
        { status: 200 },
      ),
  })
  assert.equal((await tiny.client.call(request({ parts: [{ text: 'Write' }] }))).amount, '0.0000001')

  const missing = gateway({ blobs: {} })
  await assert.rejects(
    () => missing.client.call(request()),
    (error: unknown) => error instanceof GatewayError && error.code === 'blob-missing',
  )
  assert.deepEqual(missing.calls, [])
  assert.deepEqual(missing.writes, [])

  const bad = gateway({
    fetch: async () => new Response(JSON.stringify({ choices: [{ message: { content: { text: 'no' } } }] }), { status: 200 }),
  })
  await assert.rejects(() => bad.client.call(request({ parts: [{ text: 'Write' }] })), GatewayError)
  assert.deepEqual(bad.writes, [])
})

test('a local permit of 1 holds the second call and an OpenRouter call does not wait', async () => {
  const first = '00000000-0000-4000-8000-0000000000a1'
  const second = '00000000-0000-4000-8000-0000000000a2'
  const hosted = '00000000-0000-4000-8000-0000000000a3'
  const downstream = '00000000-0000-4000-8000-0000000000a4'
  const sibling = '00000000-0000-4000-8000-0000000000a5'
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const started: string[] = []
  const running: string[] = []
  const completed: string[] = []
  const failed: string[] = []

  const ports = () => [{ id: 'text', required: false }]
  const outcome = (seed: string): TextOutcome => ({ ref: ref(seed), tokenIn: 1, tokenOut: 2 })

  const run = runTextNodes({
    nodes: [
      { id: first, typeId: 'game.text' },
      { id: second, typeId: 'game.text' },
      { id: hosted, typeId: 'game.text' },
      { id: sibling, typeId: 'game.text' },
      { id: downstream, typeId: 'game.text' },
      { id: '00000000-0000-4000-8000-0000000000c1', typeId: 'core.critic-text' },
    ],
    edges: [{ source: first, target: downstream, targetPort: 'text' }],
    inputPorts: ports,
    isText: (typeId) => typeId === 'game.text',
    localLimit: 1,
    needsPermit: (nodeId) => nodeId === first || nodeId === second,
    async execute(nodeId) {
      started.push(nodeId)
      if (nodeId === first) {
        await gate
        throw new Error('upstream failed')
      }
      return outcome(nodeId)
    },
    onRunning(nodeId) {
      running.push(nodeId)
    },
    onCompleted(nodeId) {
      completed.push(nodeId)
    },
    onFailed(nodeId) {
      failed.push(nodeId)
    },
  })

  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.deepEqual(started.filter((id) => id === first || id === second), [first])
  assert.equal(started.includes(hosted), true)
  assert.equal(started.includes(sibling), true)
  assert.equal(started.includes(downstream), false)
  assert.equal(running.includes('00000000-0000-4000-8000-0000000000c1'), false)
  release()
  await run
  assert.deepEqual(started.filter((id) => id === first || id === second), [first, second])
  assert.equal(started.includes(downstream), false)
  assert.deepEqual(failed, [first])
  assert.equal(completed.includes(sibling), true)
  assert.equal(completed.includes(hosted), true)
  assert.equal(completed.includes(downstream), false)
})

test('vision sends png parts on the vision route and stores one text blob', async () => {
  const pngSha = sha('png-bytes')
  const png = Buffer.from('89504e470d0a1a0a' + 'shot', 'utf8')
  const calls: { url: string; body: string }[] = []
  const client = createGateway({
    fetch: async (input, init) => {
      calls.push({ url: String(input), body: String(init?.body) })
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '[{"itemId":"voice","result":"met","reason":null}]' } }],
          usage: { prompt_tokens: 2, completion_tokens: 4, cost: 0.5 },
        }),
        { status: 200 },
      )
    },
    readBlob(hash) {
      if (hash === bibleSha) return Buffer.from('The bible', 'utf8')
      if (hash === pngSha) return png
      return null
    },
    writeBlob(bytes) {
      const hash = createHash('sha256').update(bytes).digest('hex')
      return { sha256: hash, byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [exemplarSha],
    pngExemplarSha256s: [pngSha],
    route: { mode: 'local', baseUrl: 'http://127.0.0.1:9/v1', model: 'text-model' },
    visionRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'vision-model' },
    credential: null,
  })
  const result = await client.call(
    request({
      tier: 'vision',
      exemplarSha256s: [pngSha],
      parts: [{ sha256: pngSha }, { text: 'look' }],
    }),
  )
  assert.equal(calls.length, 1)
  assert.equal(calls[0]?.url, 'http://127.0.0.1:11434/v1/chat/completions')
  const body = JSON.parse(calls[0]?.body ?? '{}') as {
    model: string
    messages: { content: { type: string; text?: string; image_url?: { url: string } }[] }[]
  }
  assert.equal(body.model, 'vision-model')
  assert.equal(body.messages[0]?.content[0]?.type, 'image_url')
  assert.equal(body.messages[0]?.content[0]?.image_url?.url.startsWith('data:image/png;base64,'), true)
  assert.deepEqual(body.messages[0]?.content[1], { type: 'text', text: 'look' })
  assert.equal(result.text?.includes('met'), true)
  assert.equal(result.amount, '0')
  assert.equal(result.mode, 'local')
  assert.equal(calls[0]?.url.includes('openrouter.ai'), false)

  await assert.rejects(
    () => client.call(request({ tier: 'vision', exemplarSha256s: [exemplarSha], parts: [{ text: 'look' }] })),
    (error: unknown) => error instanceof GatewayError && error.code === 'context-mismatch',
  )
  assert.equal(calls.length, 1)
})

test('a requeued node reports retrying before running and a held downstream waits', async () => {
  const upstream = '00000000-0000-4000-8000-0000000000d1'
  const downstream = '00000000-0000-4000-8000-0000000000d2'
  const sibling = '00000000-0000-4000-8000-0000000000d3'
  const order: string[] = []
  let hold = true
  await runTextNodes({
    nodes: [upstream, downstream, sibling].map((id) => ({ id, typeId: 'game.text' })),
    edges: [{ source: upstream, target: downstream, targetPort: 'text' }],
    inputPorts: () => [{ id: 'text', required: false }],
    isText: () => true,
    localLimit: 2,
    needsPermit: () => false,
    isRetry: (nodeId) => nodeId === upstream,
    holdsDownstream: (nodeId) => nodeId === upstream && hold,
    async execute(nodeId) {
      order.push(`execute:${nodeId}`)
      return { ref: ref(nodeId), tokenIn: null, tokenOut: null }
    },
    onRetrying(nodeId) {
      order.push(`retrying:${nodeId}`)
    },
    onRunning(nodeId) {
      order.push(`running:${nodeId}`)
    },
    onCompleted() {},
    onFailed() {},
    async afterPermit(nodeId) {
      if (nodeId === upstream) hold = false
    },
  })
  assert.deepEqual(order.slice(0, 3), [`retrying:${upstream}`, `running:${upstream}`, `execute:${upstream}`])
  assert.ok(order.includes(`execute:${sibling}`))
  assert.ok(order.indexOf(`execute:${downstream}`) > order.indexOf(`execute:${upstream}`))

  const blocked: string[] = []
  await runTextNodes({
    nodes: [upstream, downstream, sibling].map((id) => ({ id, typeId: 'game.text' })),
    edges: [{ source: upstream, target: downstream, targetPort: 'text' }],
    inputPorts: () => [{ id: 'text', required: false }],
    isText: () => true,
    localLimit: 1,
    needsPermit: () => false,
    holdsDownstream: (nodeId) => nodeId === upstream,
    async execute(nodeId) {
      blocked.push(nodeId)
      return { ref: ref(nodeId), tokenIn: null, tokenOut: null }
    },
    onRunning() {},
    onCompleted() {},
    onFailed() {},
    async afterPermit() {},
  })
  assert.equal(blocked.includes(downstream), false)
  assert.equal(blocked.includes(sibling), true)
  assert.equal(blocked.includes(upstream), true)
})

test('seeded statuses resume queued work and leave completed and failed-upstream nodes', async () => {
  const upstream = '00000000-0000-4000-8000-0000000000b1'
  const retry = '00000000-0000-4000-8000-0000000000b2'
  const sibling = '00000000-0000-4000-8000-0000000000b3'
  const downstream = '00000000-0000-4000-8000-0000000000b4'
  const blocked = '00000000-0000-4000-8000-0000000000b5'
  const blocker = '00000000-0000-4000-8000-0000000000b6'
  const started: string[] = []
  const inputsSeen: string[][] = []
  await runTextNodes({
    nodes: [upstream, retry, sibling, downstream, blocked, blocker].map((id) => ({ id, typeId: 'game.text' })),
    edges: [
      { source: upstream, target: retry, targetPort: 'text' },
      { source: retry, target: downstream, targetPort: 'text' },
      { source: blocker, target: blocked, targetPort: 'text' },
    ],
    inputPorts: () => [{ id: 'text', required: true }],
    isText: (typeId) => typeId === 'game.text',
    localLimit: 1,
    needsPermit: () => true,
    initialStatuses: new Map([
      [upstream, 'completed'],
      [retry, 'queued'],
      [sibling, 'completed'],
      [downstream, 'queued'],
      [blocked, 'queued'],
      [blocker, 'failed'],
    ]),
    initialOutputs: new Map([
      [upstream, ref('upstream-text')],
      [sibling, ref('sibling-text')],
    ]),
    async execute(nodeId, inputs) {
      started.push(nodeId)
      inputsSeen.push(inputs.map((item) => item.sha256))
      return { ref: ref(nodeId), tokenIn: 1, tokenOut: 1 }
    },
    onRunning() {},
    onCompleted() {},
    onFailed() {},
  })
  assert.deepEqual(started, [retry, downstream])
  assert.deepEqual(inputsSeen[0], [ref('upstream-text').sha256])
  assert.equal(started.includes(upstream), false)
  assert.equal(started.includes(sibling), false)
  assert.equal(started.includes(blocker), false)
  assert.equal(started.includes(blocked), false)
})

const validPng = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
)

test('a node waits for every edge on one port and receives those artifacts in order', async () => {
  const left = '00000000-0000-4000-8000-0000000000d1'
  const right = '00000000-0000-4000-8000-0000000000d2'
  const joined = '00000000-0000-4000-8000-0000000000d3'
  const started: string[] = []
  const inputsSeen: string[][] = []
  await runTextNodes({
    nodes: [left, right, joined].map((id) => ({ id, typeId: 'game.text' })),
    edges: [
      { source: left, target: joined, targetPort: 'text' },
      { source: right, target: joined, targetPort: 'text' },
    ],
    inputPorts: () => [{ id: 'text', required: false }],
    isText: () => true,
    localLimit: 1,
    needsPermit: () => false,
    initialStatuses: new Map<string, 'completed' | 'queued'>([
      [left, 'completed'],
      [right, 'queued'],
      [joined, 'queued'],
    ]),
    initialOutputs: new Map([[left, ref('left')]]),
    async execute(nodeId, inputs) {
      started.push(nodeId)
      inputsSeen.push(inputs.map((item) => item.sha256))
      return { ref: ref(nodeId), tokenIn: null, tokenOut: null }
    },
    onRunning() {},
    onCompleted() {},
    onFailed() {},
  })
  assert.deepEqual(started, [right, joined])
  assert.deepEqual(inputsSeen[1], [ref('left').sha256, ref(right).sha256])
})

test('image tier routes local and openrouter calls, enforces credential/unset, and rejects bad counts', async () => {
  const pngExemplar = sha('png-exemplar')
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const writes: Uint8Array[] = []
  const makeClient = (options: {
    imageRoute:
      | { mode: 'local'; baseUrl: string; model: string }
      | { mode: 'openrouter'; model: string; imageEndpoint?: 'images' | 'chat' }
      | null
    credential?: string | null
    fetch: typeof fetch
  }) =>
    createGateway({
      fetch: options.fetch,
      readBlob(hash) {
        if (hash === bibleSha) return Buffer.from('The bible', 'utf8')
        if (hash === pngExemplar) return validPng
        return null
      },
      writeBlob(bytes) {
        writes.push(bytes)
        const hash = createHash('sha256').update(bytes).digest('hex')
        return { sha256: hash, byteLength: bytes.byteLength }
      },
      bibleSha256: bibleSha,
      exemplarSha256s: [],
      pngExemplarSha256s: [pngExemplar],
      route: null,
      imageRoute: options.imageRoute,
      credential: options.credential ?? null,
    })

  const unset = makeClient({
    imageRoute: null,
    fetch: async () => {
      throw new Error('should not fetch')
    },
  })
  await assert.rejects(
    () =>
      unset.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [pngExemplar],
        parts: [{ text: 'Draw a sword' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'route-unset',
  )

  const missingCred = makeClient({
    imageRoute: { mode: 'openrouter', model: 'img/model' },
    credential: '',
    fetch: async () => {
      throw new Error('should not fetch')
    },
  })
  await assert.rejects(
    () =>
      missingCred.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [pngExemplar],
        parts: [{ text: 'Draw a sword' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'credential-missing',
  )

  const local = makeClient({
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'flux-local' },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init })
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: 'ok',
                images: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${validPng.toString('base64')}` } }],
              },
            },
          ],
          usage: { prompt_tokens: 4, completion_tokens: 1, cost: 0.5 },
        }),
        { status: 200 },
      )
    },
  })
  const localResult = await local.call({
    tier: 'image',
    bibleSha256: bibleSha,
    exemplarSha256s: [pngExemplar],
    parts: [{ text: 'Draw a sword' }, { sha256: bibleSha }, { sha256: pngExemplar }],
  })
  assert.equal(calls[0]?.url, 'http://127.0.0.1:11434/v1/chat/completions')
  const localBody = JSON.parse(String(calls[0]?.init?.body)) as {
    model: string
    modalities: string[]
    messages: { role: string; content: { type: string; text?: string; image_url?: { url: string } }[] }[]
  }
  assert.equal(localBody.model, 'flux-local')
  assert.deepEqual(localBody.modalities, ['image', 'text'])
  assert.deepEqual(localBody.messages[0]?.content[0], { type: 'text', text: 'Draw a sword' })
  assert.deepEqual(localBody.messages[0]?.content[1], { type: 'text', text: 'The bible' })
  assert.equal(localBody.messages[0]?.content[2]?.type, 'image_url')
  assert.equal(
    localBody.messages[0]?.content[2]?.image_url?.url,
    `data:image/png;base64,${validPng.toString('base64')}`,
  )
  assert.equal(localResult.mode, 'local')
  assert.equal(localResult.amount, '0')
  assert.equal(localResult.currency, null)
  assert.equal(localResult.tokenIn, 4)
  assert.equal(localResult.tokenOut, 1)
  assert.equal(localResult.byteLength, validPng.length)

  const hosted = makeClient({
    imageRoute: { mode: 'openrouter', model: 'img/model', imageEndpoint: 'images' },
    credential: 'sk-img',
    fetch: async (url, init) => {
      calls.push({ url: String(url), init })
      return new Response(
        JSON.stringify({
          data: [{ b64_json: validPng.toString('base64') }],
          usage: { prompt_tokens: 2, completion_tokens: 0, cost: 0.04, currency: 'USD' },
        }),
        { status: 200 },
      )
    },
  })
  const hostedResult = await hosted.call({
    tier: 'image',
    bibleSha256: bibleSha,
    exemplarSha256s: [pngExemplar],
    parts: [{ text: 'Draw a shield' }],
  })
  assert.equal(calls[1]?.url, 'https://openrouter.ai/api/v1/images')
  const hostedBody = JSON.parse(String(calls[1]?.init?.body)) as {
    model: string
    prompt: string
    response_format: string
    output_format: string
    messages?: unknown
    modalities?: unknown
    input_references?: unknown
  }
  assert.equal(hostedBody.model, 'img/model')
  assert.equal(hostedBody.prompt, 'Draw a shield')
  assert.equal(hostedBody.response_format, 'b64_json')
  assert.equal(hostedBody.output_format, 'png')
  assert.equal(hostedBody.messages, undefined)
  assert.equal(hostedBody.modalities, undefined)
  assert.equal(hostedBody.input_references, undefined)
  assert.equal((calls[1]?.init?.headers as Record<string, string>).Authorization, 'Bearer sk-img')
  assert.equal(hostedResult.mode, 'openrouter')
  assert.equal(hostedResult.amount, '0.04')
  assert.equal(hostedResult.currency, 'USD')

  const urlOk = makeClient({
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'flux-local' },
    fetch: async (url) => {
      if (String(url) === 'https://cdn.example.test/icon.png') {
        return new Response(validPng, { status: 200 })
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: [{ type: 'image_url', image_url: { url: 'https://cdn.example.test/icon.png' } }] } }],
        }),
        { status: 200 },
      )
    },
  })
  const urlOkResult = await urlOk.call({
    tier: 'image',
    bibleSha256: bibleSha,
    exemplarSha256s: [pngExemplar],
    parts: [{ text: 'Draw from url' }],
  })
  assert.equal(urlOkResult.byteLength, validPng.length)

  const urlBad = makeClient({
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'flux-local' },
    fetch: async (url) => {
      if (String(url) === 'https://cdn.example.test/missing.png') {
        return new Response('nope', { status: 404 })
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: [{ type: 'image_url', image_url: { url: 'https://cdn.example.test/missing.png' } }] } }],
        }),
        { status: 200 },
      )
    },
  })
  await assert.rejects(
    () =>
      urlBad.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [pngExemplar],
        parts: [{ text: 'Draw missing url' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result',
  )

  const badCount = makeClient({
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'flux-local' },
    fetch: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                images: [
                  { image_url: { url: `data:image/png;base64,${validPng.toString('base64')}` } },
                  { image_url: { url: `data:image/png;base64,${validPng.toString('base64')}` } },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      ),
  })
  await assert.rejects(
    () =>
      badCount.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [pngExemplar],
        parts: [{ text: 'Draw two' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result',
  )

  const nonPng = makeClient({
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'flux-local' },
    fetch: async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'just text, no image' } }],
        }),
        { status: 200 },
      ),
  })
  await assert.rejects(
    () =>
      nonPng.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [pngExemplar],
        parts: [{ text: 'Draw text' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result',
  )

  const rejected = makeClient({
    imageRoute: { mode: 'openrouter', model: 'black-forest-labs/flux.2-klein-4b' },
    credential: 'sk-img',
    fetch: async (url, init) => {
      calls.push({ url: String(url), init })
      return new Response(
        JSON.stringify({
          error: { message: 'No endpoints found that support the requested output modalities: image, text', code: 404 },
        }),
        { status: 404 },
      )
    },
  })
  await assert.rejects(
    () =>
      rejected.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [pngExemplar],
        parts: [{ text: 'Draw Boris' }, { sha256: pngExemplar }],
      }),
    (error: unknown) =>
      error instanceof GatewayError &&
      error.code === 'provider-rejected' &&
      error.message === '404: No endpoints found that support the requested output modalities: image, text',
  )
  const rejectedBody = JSON.parse(String(calls.at(-1)?.init?.body)) as {
    prompt: string
    input_references: { image_url: { url: string } }[]
  }
  assert.equal(calls.at(-1)?.url, 'https://openrouter.ai/api/v1/images')
  assert.equal(rejectedBody.prompt, 'Draw Boris')
  assert.equal(rejectedBody.input_references.length, 1)
  assert.equal(rejectedBody.input_references[0]?.image_url.url.startsWith('data:image/png;base64,'), true)

  const unavailable = makeClient({
    imageRoute: { mode: 'openrouter', model: 'img/model' },
    credential: 'sk-img',
    fetch: async () => new Response(JSON.stringify({ error: { message: 'overloaded' } }), { status: 503 }),
  })
  await assert.rejects(
    () =>
      unavailable.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [pngExemplar],
        parts: [{ text: 'Draw again' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result' && error.message === '503: overloaded',
  )
  assert.equal(writes.length, 3)
})

test('an OpenRouter image chat choice uses chat completions and the image message parts', async () => {
  const pngExemplar = sha('png-exemplar-chat')
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const client = createGateway({
    fetch: async (url, init) => {
      calls.push({ url: String(url), init })
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                images: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${validPng.toString('base64')}` } }],
              },
            },
          ],
          usage: { prompt_tokens: 3, completion_tokens: 1, cost: 0.02, currency: 'USD' },
        }),
        { status: 200 },
      )
    },
    readBlob(hash) {
      if (hash === bibleSha) return Buffer.from('The bible', 'utf8')
      if (hash === pngExemplar) return validPng
      return null
    },
    writeBlob(bytes) {
      const hash = createHash('sha256').update(bytes).digest('hex')
      return { sha256: hash, byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    pngExemplarSha256s: [pngExemplar],
    route: null,
    imageRoute: { mode: 'openrouter', model: 'img/chat', imageEndpoint: 'chat' },
    credential: 'sk-chat',
  })
  const result = await client.call({
    tier: 'image',
    bibleSha256: bibleSha,
    exemplarSha256s: [pngExemplar],
    parts: [{ text: 'Draw a helm' }, { sha256: pngExemplar }],
  })
  assert.equal(calls[0]?.url, 'https://openrouter.ai/api/v1/chat/completions')
  const body = JSON.parse(String(calls[0]?.init?.body)) as {
    model: string
    modalities: string[]
    prompt?: unknown
    response_format?: unknown
    messages: { role: string; content: { type: string; text?: string; image_url?: { url: string } }[] }[]
  }
  assert.equal(body.model, 'img/chat')
  assert.deepEqual(body.modalities, ['image', 'text'])
  assert.equal(body.prompt, undefined)
  assert.equal(body.response_format, undefined)
  assert.equal(body.messages[0]?.role, 'user')
  assert.deepEqual(body.messages[0]?.content[0], { type: 'text', text: 'Draw a helm' })
  assert.equal(body.messages[0]?.content[1]?.type, 'image_url')
  assert.equal(body.messages[0]?.content[1]?.image_url?.url.startsWith('data:image/png;base64,'), true)
  assert.equal((calls[0]?.init?.headers as Record<string, string>).Authorization, 'Bearer sk-chat')
  assert.equal(result.mode, 'openrouter')
  assert.equal(result.amount, '0.02')
  assert.equal(result.currency, 'USD')
  assert.equal(result.text, null)
  assert.equal(result.byteLength, validPng.length)
})

type ComfyNode = { class_type: string; inputs: Record<string, unknown> }

function comfyPrompt(body: string): Record<string, ComfyNode> {
  return (JSON.parse(body) as { prompt: Record<string, ComfyNode> }).prompt
}

function comfyOf(graph: Record<string, ComfyNode>, classType: string): ComfyNode[] {
  return Object.values(graph).filter((node) => node.class_type === classType)
}

test('a local comfy image route posts the checkpoint graph and stores one png', async () => {
  const checkpoint = 'sd15/v1-5-pruned-emaonly.safetensors'
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const writes: Uint8Array[] = []
  let historyHits = 0
  const client = createGateway({
    fetch: async (url, init) => {
      calls.push({ url: String(url), init })
      const path = new URL(String(url)).pathname
      if (path === '/prompt') {
        return new Response(JSON.stringify({ prompt_id: 'prompt-1', node_errors: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (path === '/history/prompt-1') {
        historyHits += 1
        if (historyHits === 1) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
        return new Response(
          JSON.stringify({
            'prompt-1': {
              outputs: {
                '7': { images: [{ filename: 'orchestrator_00001_.png', subfolder: '', type: 'output' }] },
              },
              status: { status_str: 'success', completed: true },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (path === '/view') return new Response(validPng, { status: 200 })
      throw new Error(`unexpected ${String(url)}`)
    },
    readBlob(hash) {
      if (hash === bibleSha) return Buffer.from('The bible', 'utf8')
      return null
    },
    writeBlob(bytes) {
      writes.push(bytes)
      return { sha256: sha('comfy-png'), byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    pngExemplarSha256s: [],
    route: null,
    imageRoute: {
      mode: 'local',
      baseUrl: 'http://127.0.0.1:8188',
      model: checkpoint,
      imageEndpoint: 'comfy',
    },
    credential: null,
  })
  const result = await client.call({
    tier: 'image',
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    parts: [{ text: 'Draw a sword' }, { text: 'on a table' }, { sha256: bibleSha }],
  })
  assert.deepEqual(
    calls.map((call) => new URL(call.url).pathname),
    ['/prompt', '/history/prompt-1', '/history/prompt-1', '/view'],
  )
  assert.equal(calls.some((call) => call.url.includes('chat/completions')), false)
  const graph = comfyPrompt(String(calls[0]?.init?.body))
  const checkpointNodes = comfyOf(graph, 'CheckpointLoaderSimple')
  assert.equal(checkpointNodes.length, 1)
  assert.equal(checkpointNodes[0]?.inputs.ckpt_name, checkpoint)
  const encoded = comfyOf(graph, 'CLIPTextEncode')
  assert.equal(encoded.length, 2)
  assert.equal(encoded.some((node) => node.inputs.text === 'Draw a sword\n\non a table\n\nThe bible'), true)
  assert.equal(encoded.some((node) => node.inputs.text === ''), true)
  const latent = comfyOf(graph, 'EmptyLatentImage')
  assert.equal(latent.length, 1)
  assert.equal(latent[0]?.inputs.width, 1024)
  assert.equal(latent[0]?.inputs.height, 1024)
  assert.equal(comfyOf(graph, 'LoadImage').length, 0)
  assert.equal(comfyOf(graph, 'VAEEncode').length, 0)
  const sampler = comfyOf(graph, 'KSampler')
  assert.equal(sampler.length, 1)
  assert.equal(sampler[0]?.inputs.steps, 20)
  assert.equal(sampler[0]?.inputs.cfg, 7)
  assert.equal(sampler[0]?.inputs.sampler_name, 'euler')
  assert.equal(sampler[0]?.inputs.scheduler, 'normal')
  assert.equal(sampler[0]?.inputs.denoise, 1)
  assert.equal(Number.isInteger(sampler[0]?.inputs.seed), true)
  assert.equal(comfyOf(graph, 'VAEDecode').length, 1)
  assert.equal(comfyOf(graph, 'SaveImage').length, 1)
  const view = new URL(calls[3]?.url ?? '')
  assert.equal(view.searchParams.get('filename'), 'orchestrator_00001_.png')
  assert.equal(view.searchParams.get('subfolder'), '')
  assert.equal(view.searchParams.get('type'), 'output')
  assert.equal(writes.length, 1)
  assert.equal(result.mode, 'local')
  assert.equal(result.amount, '0')
  assert.equal(result.currency, null)
  assert.equal(result.tokenIn, null)
  assert.equal(result.tokenOut, null)
  assert.equal(result.text, null)
  assert.equal(result.byteLength, validPng.length)
})

test('a comfy image part uploads the first png at denoise 0.75', async () => {
  const first = Buffer.from(validPng)
  const second = Buffer.from(validPng)
  second[second.length - 1] = 0x83
  const firstHash = sha('png-first')
  const secondHash = sha('png-second')
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const client = createGateway({
    fetch: async (url, init) => {
      calls.push({ url: String(url), init })
      const path = new URL(String(url)).pathname
      if (path === '/upload/image') {
        return new Response(JSON.stringify({ name: 'input/first.png', subfolder: '', type: 'input' }), { status: 200 })
      }
      if (path === '/prompt') {
        return new Response(JSON.stringify({ prompt_id: 'prompt-2' }), { status: 200 })
      }
      if (path === '/history/prompt-2') {
        return new Response(
          JSON.stringify({
            'prompt-2': {
              outputs: { '8': { images: [{ filename: 'out.png', subfolder: 'gen', type: 'output' }] } },
              status: { completed: true, status_str: 'success' },
            },
          }),
          { status: 200 },
        )
      }
      if (path === '/view') return new Response(validPng, { status: 200 })
      throw new Error(`unexpected ${String(url)}`)
    },
    readBlob(hash) {
      if (hash === firstHash) return first
      if (hash === secondHash) return second
      return null
    },
    writeBlob(bytes) {
      return { sha256: sha('stored'), byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    pngExemplarSha256s: [],
    route: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'llama' },
    imageRoute: {
      mode: 'local',
      baseUrl: 'http://127.0.0.1:8188/',
      model: 'flux/flux1-dev.safetensors',
      imageEndpoint: 'comfy',
    },
    credential: null,
  })
  const result = await client.call({
    tier: 'image',
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    parts: [{ text: 'Repaint' }, { sha256: firstHash }, { sha256: secondHash }],
  })
  assert.deepEqual(
    calls.map((call) => new URL(call.url).pathname),
    ['/upload/image', '/prompt', '/history/prompt-2', '/view'],
  )
  const upload = calls[0]?.init?.body
  assert.ok(upload instanceof FormData)
  const file = upload.get('image')
  assert.ok(file instanceof Blob)
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), first)
  const graph = comfyPrompt(String(calls[1]?.init?.body))
  assert.equal(comfyOf(graph, 'CheckpointLoaderSimple')[0]?.inputs.ckpt_name, 'flux/flux1-dev.safetensors')
  assert.equal(comfyOf(graph, 'EmptyLatentImage').length, 0)
  assert.equal(comfyOf(graph, 'LoadImage')[0]?.inputs.image, 'input/first.png')
  assert.equal(comfyOf(graph, 'VAEEncode').length, 1)
  assert.equal(comfyOf(graph, 'KSampler')[0]?.inputs.denoise, 0.75)
  assert.equal(comfyOf(graph, 'CLIPTextEncode').some((node) => node.inputs.text === 'Repaint'), true)
  const view = new URL(calls[3]?.url ?? '')
  assert.equal(view.searchParams.get('filename'), 'out.png')
  assert.equal(view.searchParams.get('subfolder'), 'gen')
  assert.equal(view.searchParams.get('type'), 'output')
  assert.equal(result.amount, '0')
  assert.equal(result.byteLength, validPng.length)
})

test('a comfy failure does not fall back to chat completions', async () => {
  const calls: string[] = []
  for (const status of [400, 401, 403, 404]) {
    const rejected = createGateway({
      fetch: async (url) => {
        calls.push(String(url))
        return new Response(JSON.stringify({ error: { message: 'missing' } }), { status })
      },
      readBlob() {
        return null
      },
      writeBlob(bytes) {
        return { sha256: sha('nope'), byteLength: bytes.byteLength }
      },
      bibleSha256: bibleSha,
      exemplarSha256s: [],
      pngExemplarSha256s: [],
      route: null,
      imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:8188', model: 'ckpt.safetensors', imageEndpoint: 'comfy' },
      credential: null,
    })
    await assert.rejects(
      () =>
        rejected.call({
          tier: 'image',
          bibleSha256: bibleSha,
          exemplarSha256s: [],
          parts: [{ text: 'Draw' }],
        }),
      (error: unknown) => error instanceof GatewayError && error.code === 'provider-rejected',
    )
  }
  assert.deepEqual(calls.map((url) => new URL(url).pathname), ['/prompt', '/prompt', '/prompt', '/prompt'])

  const broken = createGateway({
    fetch: async (url) => {
      calls.push(String(url))
      const path = new URL(String(url)).pathname
      if (path === '/prompt') return new Response(JSON.stringify({ prompt_id: 'bad' }), { status: 200 })
      if (path === '/history/bad') {
        return new Response(
          JSON.stringify({
            bad: {
              outputs: {
                '7': {
                  images: [
                    { filename: 'a.png', subfolder: '', type: 'output' },
                    { filename: 'b.png', subfolder: '', type: 'output' },
                  ],
                },
              },
              status: { status_str: 'success', completed: true },
            },
          }),
          { status: 200 },
        )
      }
      return new Response(validPng, { status: 200 })
    },
    readBlob() {
      return null
    },
    writeBlob(bytes) {
      return { sha256: sha('nope'), byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    pngExemplarSha256s: [],
    route: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'llama' },
    visionRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:8188', model: 'ckpt.safetensors', imageEndpoint: 'comfy' },
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:8188', model: 'ckpt.safetensors', imageEndpoint: 'comfy' },
    credential: null,
  })
  const before = calls.length
  await assert.rejects(
    () =>
      broken.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [],
        parts: [{ text: 'Draw' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result',
  )
  assert.equal(calls.slice(before).some((url) => url.includes('chat/completions') || new URL(url).pathname === '/view'), false)

  let stored = 0
  const notPng = createGateway({
    fetch: async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/prompt') return new Response(JSON.stringify({ prompt_id: 'plain' }), { status: 200 })
      if (path === '/history/plain') {
        return new Response(
          JSON.stringify({
            plain: {
              outputs: { '7': { images: [{ filename: 'x.bin', subfolder: '', type: 'output' }] } },
              status: { status_str: 'success', completed: true },
            },
          }),
          { status: 200 },
        )
      }
      return new Response(Buffer.from('not-a-png'), { status: 200 })
    },
    readBlob() {
      return null
    },
    writeBlob(bytes) {
      stored += 1
      return { sha256: sha('plain'), byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    pngExemplarSha256s: [],
    route: null,
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:8188', model: 'ckpt.safetensors', imageEndpoint: 'comfy' },
    credential: null,
  })
  await assert.rejects(
    () =>
      notPng.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [],
        parts: [{ text: 'Draw' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result',
  )
  assert.equal(stored, 0)

  let emptyStored = 0
  const noImage = createGateway({
    fetch: async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/prompt') return new Response(JSON.stringify({ prompt_id: 'none' }), { status: 200 })
      return new Response(
        JSON.stringify({ none: { outputs: {}, status: { status_str: 'success', completed: true } } }),
        { status: 200 },
      )
    },
    readBlob() {
      return null
    },
    writeBlob(bytes) {
      emptyStored += 1
      return { sha256: sha('none'), byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    pngExemplarSha256s: [],
    route: null,
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:8188', model: 'ckpt.safetensors', imageEndpoint: 'comfy' },
    credential: null,
  })
  await assert.rejects(
    () =>
      noImage.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [],
        parts: [{ text: 'Draw' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result',
  )
  assert.equal(emptyStored, 0)

  const failedImageCalls: string[] = []
  let failedStored = 0
  const failedImage = createGateway({
    fetch: async (url) => {
      failedImageCalls.push(String(url))
      const path = new URL(String(url)).pathname
      if (path === '/prompt') return new Response(JSON.stringify({ prompt_id: 'err' }), { status: 200 })
      return new Response(
        JSON.stringify({
          err: {
            outputs: { '7': { images: [{ filename: 'err.png', subfolder: '', type: 'output' }] } },
            status: { status_str: 'error', completed: true, messages: [['execution_error', { exception_message: 'missing checkpoint' }]] },
          },
        }),
        { status: 200 },
      )
    },
    readBlob() {
      return null
    },
    writeBlob(bytes) {
      failedStored += 1
      return { sha256: sha('err'), byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    pngExemplarSha256s: [],
    route: null,
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:8188', model: 'ckpt.safetensors', imageEndpoint: 'comfy' },
    credential: null,
  })
  await assert.rejects(
    () =>
      failedImage.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [],
        parts: [{ text: 'Draw' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result',
  )
  assert.equal(failedStored, 0)
  assert.equal(failedImageCalls.some((url) => new URL(url).pathname === '/view'), false)

  const unknownHistory = createGateway({
    fetch: async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/prompt') return new Response(JSON.stringify({ prompt_id: 'odd' }), { status: 200 })
      return new Response(JSON.stringify({ error: 'not a history entry' }), { status: 200 })
    },
    readBlob() {
      return null
    },
    writeBlob(bytes) {
      return { sha256: sha('odd'), byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [],
    pngExemplarSha256s: [],
    route: null,
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:8188', model: 'ckpt.safetensors', imageEndpoint: 'comfy' },
    credential: null,
  })
  await assert.rejects(
    () =>
      unknownHistory.call({
        tier: 'image',
        bibleSha256: bibleSha,
        exemplarSha256s: [],
        parts: [{ text: 'Draw' }],
      }),
    (error: unknown) => error instanceof GatewayError && error.code === 'bad-result',
  )

  const textCalls: string[] = []
  const textClient = createGateway({
    fetch: async (url) => {
      textCalls.push(String(url))
      return new Response(JSON.stringify({ choices: [{ message: { content: 'Dear board' } }] }), { status: 200 })
    },
    readBlob(hash) {
      if (hash === bibleSha) return Buffer.from('The bible', 'utf8')
      return null
    },
    writeBlob(bytes) {
      return { sha256: sha('text'), byteLength: bytes.byteLength }
    },
    bibleSha256: bibleSha,
    exemplarSha256s: [exemplarSha, earlierSha],
    route: { mode: 'local', baseUrl: 'http://127.0.0.1:11434/v1', model: 'llama' },
    imageRoute: { mode: 'local', baseUrl: 'http://127.0.0.1:8188', model: 'ckpt.safetensors', imageEndpoint: 'comfy' },
    credential: null,
  })
  await textClient.call(request())
  assert.equal(textCalls[0], 'http://127.0.0.1:11434/v1/chat/completions')
})
