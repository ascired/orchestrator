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
  assert.equal(result.text.includes('met'), true)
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
