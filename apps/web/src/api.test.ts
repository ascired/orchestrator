import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  blobPath,
  decideRunPath,
  editAndRerunPath,
  errorCodes,
  exemplarPath,
  exportRunPath,
  graphCommands,
  listRunsPath,
  pngMediaType,
  raiseTheBoundPath,
  retryRunPath,
  textMediaType,
} from '@orchestrator/contracts'
import { createRunnerClient, GraphRequestError } from './api.ts'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('save and open reject with the error envelope', async () => {
  const client = createRunnerClient(async (_input, init) => {
    if (init?.method === 'POST') {
      return jsonResponse(400, { error: { code: 'invalid-graph', message: 'The graph document is invalid.' } })
    }
    return jsonResponse(404, { error: { code: 'not-found', message: 'No graph with that id.' } })
  })

  await assert.rejects(client.save({ schemaVersion: 1, nodes: [], edges: [] }), (error: unknown) => {
    assert.ok(error instanceof Error)
    assert.equal((error as { code?: string }).code, 'invalid-graph')
    assert.equal(error.message, 'The graph document is invalid.')
    return true
  })
  await assert.rejects(client.open('00000000-0000-4000-8000-000000000099'), (error: unknown) => {
    assert.ok(error instanceof Error)
    assert.equal((error as { code?: string }).code, 'not-found')
    assert.equal(error.message, 'No graph with that id.')
    return true
  })
})

test('the node type list is read and a failed read does not become an empty list', async () => {
  const entry = {
    typeId: 'fixture.sample',
    configSchema: { $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object' },
    ports: [
      { id: 'in', direction: 'in', mediaType: 'text', required: true },
      { id: 'out', direction: 'out', mediaType: 'image', required: false },
    ],
    targetMediaType: 'text',
  }
  const calls: { url: string; method: string | undefined }[] = []
  const client = createRunnerClient(async (input, init) => {
    calls.push({ url: String(input), method: init?.method })
    return jsonResponse(200, { nodeTypes: [entry] })
  })
  assert.deepEqual(await client.nodeTypes(), [entry])
  assert.deepEqual(calls, [{ url: 'http://127.0.0.1:8787/node-types', method: 'GET' }])

  const empty = createRunnerClient(async () => jsonResponse(200, { nodeTypes: [] }))
  assert.deepEqual(await empty.nodeTypes(), [])

  const failed = createRunnerClient(async () => jsonResponse(500, {
    error: { code: 'list-failed', message: "Couldn't read the list." },
  }))
  await assert.rejects(failed.nodeTypes(), (error: unknown) => {
    assert.ok(error instanceof Error)
    assert.equal((error as { code?: string }).code, 'list-failed')
    assert.equal(error.message, "Couldn't read the list.")
    return true
  })

  const arrayBody = createRunnerClient(async () => jsonResponse(200, []))
  await assert.rejects(arrayBody.nodeTypes(), (error: unknown) => {
    assert.ok(error instanceof Error)
    assert.equal(Array.isArray(error), false)
    return true
  })
})

test('bible and exemplar calls use the command table and ignore a client hash', async () => {
  const version = {
    id: '00000000-0000-4000-8000-0000000000b1',
    label: 'Lore',
    sha256: 'ab'.repeat(32),
  }
  const exemplar = { sha256: 'cd'.repeat(32), mediaType: pngMediaType, byteLength: 3 }
  const calls: { url: string; method: string | undefined; body: unknown; contentType: string | null }[] = []
  const client = createRunnerClient(async (input, init) => {
    const headers = new Headers(init?.headers)
    calls.push({
      url: String(input),
      method: init?.method,
      body: init?.body,
      contentType: headers.get('content-type'),
    })
    const url = String(input)
    if (init?.method === 'POST' && url.endsWith(graphCommands.storeBibleVersion.path)) return jsonResponse(200, version)
    if (init?.method === 'GET' && url.endsWith(graphCommands.listBibleVersions.path)) {
      return jsonResponse(200, { versions: [version] })
    }
    if (init?.method === 'POST' && url.endsWith(graphCommands.storeExemplar.path)) return jsonResponse(200, exemplar)
    if (init?.method === 'POST' && url.endsWith(graphCommands.storeImage.path)) return jsonResponse(200, exemplar)
    if (init?.method === 'GET' && url.endsWith(graphCommands.listExemplars.path)) {
      return jsonResponse(200, { exemplars: [exemplar] })
    }
    if (url.endsWith(blobPath(version.sha256))) {
      return new Response(new Uint8Array([72, 105]), { status: 200, headers: { 'Content-Type': textMediaType } })
    }
    return jsonResponse(400, { error: { code: 'checksum-mismatch', message: 'Checksum did not match.' } })
  })

  assert.deepEqual(await client.storeBibleVersion({ label: 'Lore', text: 'Hi' }), version)
  const posted = calls[0]
  assert.ok(posted)
  assert.equal(posted.method, 'POST')
  assert.equal(posted.url, `http://127.0.0.1:8787${graphCommands.storeBibleVersion.path}`)
  assert.equal(posted.contentType, 'application/json')
  assert.deepEqual(JSON.parse(String(posted.body)), { label: 'Lore', text: 'Hi' })
  assert.deepEqual(await client.listBibleVersions(), [version])
  assert.equal(calls[1]?.method, 'GET')
  assert.equal(calls[1]?.url, `http://127.0.0.1:8787${graphCommands.listBibleVersions.path}`)

  const bytes = new Uint8Array([9, 8, 7])
  assert.deepEqual(await client.storeExemplar(bytes), exemplar)
  assert.equal(calls[2]?.method, 'POST')
  assert.equal(calls[2]?.url, `http://127.0.0.1:8787${graphCommands.storeExemplar.path}`)
  assert.equal(calls[2]?.contentType, null)
  assert.ok(calls[2]?.body instanceof ArrayBuffer)
  assert.deepEqual([...new Uint8Array(calls[2].body)], [...bytes])
  assert.deepEqual(await client.storeImage(bytes), exemplar)
  assert.equal(calls[3]?.method, graphCommands.storeImage.method)
  assert.equal(calls[3]?.url, `http://127.0.0.1:8787${graphCommands.storeImage.path}`)
  assert.equal(calls[3]?.contentType, null)
  assert.ok(calls[3]?.body instanceof ArrayBuffer)
  assert.deepEqual([...new Uint8Array(calls[3].body as ArrayBuffer)], [...bytes])
  assert.deepEqual(await client.listExemplars(), [exemplar])

  assert.deepEqual([...(await client.readBlob(version.sha256))], [72, 105])
  await assert.rejects(client.readBlob('f'.repeat(64)), (error: unknown) => {
    assert.ok(error instanceof GraphRequestError)
    assert.equal(error.code, 'checksum-mismatch')
    assert.equal(error.message, 'Checksum did not match.')
    return true
  })
})

test('listRuns, deleteArtifact, and deleteExemplar use the shared commands', async () => {
  const graphId = '00000000-0000-4000-8000-0000000000aa'
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const sha256 = 'ab'.repeat(32)
  const runs = {
    runs: [
      {
        id: runId,
        at: '2026-11-24T18:01:02.000Z',
        routes: 'text openrouter · image local · vision openrouter',
        hostedCost: '1.75',
      },
    ],
  }
  const calls: { url: string; method: string | undefined }[] = []
  const client = createRunnerClient(async (input, init) => {
    calls.push({ url: String(input), method: init?.method })
    if (init?.method === 'DELETE') return jsonResponse(200, { ok: true })
    return jsonResponse(200, runs)
  })
  assert.deepEqual(await client.listRuns(graphId), runs.runs)
  assert.equal(calls[0]?.method, graphCommands.listRuns.method)
  assert.equal(calls[0]?.url, `http://127.0.0.1:8787${listRunsPath(graphId)}`)
  await client.deleteArtifact(sha256)
  assert.equal(calls[1]?.method, graphCommands.deleteArtifact.method)
  assert.equal(calls[1]?.url, `http://127.0.0.1:8787${blobPath(sha256)}`)
  await client.deleteExemplar(sha256)
  assert.equal(calls[2]?.method, graphCommands.deleteExemplar.method)
  assert.equal(calls[2]?.url, `http://127.0.0.1:8787${exemplarPath(sha256)}`)

  const failed = createRunnerClient(async () =>
    jsonResponse(500, { error: { code: 'list-failed', message: "Couldn't read the list." } }),
  )
  await assert.rejects(failed.listRuns(graphId), (error: unknown) => {
    assert.ok(error instanceof GraphRequestError)
    assert.equal(error.code, 'list-failed')
    assert.equal(error.message, "Couldn't read the list.")
    return true
  })
})

test('a failed bible or exemplar list rejects and is not an array', async () => {
  const failed = createRunnerClient(async () => jsonResponse(500, {
    error: { code: 'list-failed', message: "Couldn't read the list." },
  }))
  const bare = createRunnerClient(async () => jsonResponse(200, []))
  for (const read of [
    () => failed.listBibleVersions(),
    () => failed.listExemplars(),
    () => bare.listBibleVersions(),
    () => bare.listExemplars(),
  ]) {
    await assert.rejects(read(), (error: unknown) => {
      assert.ok(error instanceof GraphRequestError)
      assert.equal(Array.isArray(error), false)
      assert.equal(error.code, 'list-failed')
      assert.equal(error.message, "Couldn't read the list.")
      return true
    })
  }
})

test('tier routes and the credential use the command table and hide the secret', async () => {
  const calls: { url: string; method: string | undefined; body: unknown }[] = []
  const client = createRunnerClient(async (input, init) => {
    calls.push({ url: String(input), method: init?.method, body: init?.body })
    const url = String(input)
    if (init?.method === 'GET' && url.endsWith(graphCommands.listTierRoutes.path)) {
      return jsonResponse(200, {
        routes: [
          {
            tier: 'text',
            mode: 'local',
            target: 'http://127.0.0.1:11434/v1',
            concurrency: 1,
            model: 'local',
            imageEndpoint: null,
          },
        ],
        credentialPresent: false,
      })
    }
    if (init?.method === 'POST' && url.endsWith(graphCommands.setTierRoute.path)) {
      const parsed = JSON.parse(String(init?.body)) as unknown
      if (Array.isArray(parsed)) {
        return jsonResponse(
          200,
          parsed.map(
            (item: {
              tier: string
              mode: string
              target: string
              concurrency?: number
              model?: string
              imageEndpoint?: string
            }) => ({
              tier: item.tier,
              mode: item.mode,
              target: item.target,
              concurrency: item.concurrency ?? null,
              model: item.model ?? null,
              imageEndpoint:
                item.tier === 'image' ? (item.imageEndpoint === 'chat' ? 'chat' : 'images') : null,
            }),
          ),
        )
      }
      return jsonResponse(200, {
        tier: 'vision',
        mode: 'openrouter',
        target: 'author/model',
        concurrency: null,
        model: null,
        imageEndpoint: null,
      })
    }
    if (init?.method === 'POST' && url.endsWith(graphCommands.setOpenRouterCredential.path)) {
      return jsonResponse(200, { credentialPresent: true })
    }
    if (init?.method === 'POST' && url.endsWith(graphCommands.clearOpenRouterCredential.path)) {
      return jsonResponse(200, { credentialPresent: false })
    }
    return jsonResponse(400, { error: { code: 'invalid-route', message: 'That route cannot be stored.' } })
  })

  const listed = await client.listTierRoutes()
  assert.equal(JSON.stringify(listed).includes('secret'), false)
  assert.equal(listed.credentialPresent, false)
  assert.equal(calls[0]?.url, `http://127.0.0.1:8787${graphCommands.listTierRoutes.path}`)
  assert.equal(calls[0]?.method, 'GET')
  const stored = await client.setTierRoute({ tier: 'vision', mode: 'openrouter', target: 'author/model' })
  assert.equal(stored.concurrency, null)
  assert.equal(calls[1]?.method, graphCommands.setTierRoute.method)
  assert.equal(calls[1]?.url, `http://127.0.0.1:8787${graphCommands.setTierRoute.path}`)
  assert.deepEqual(JSON.parse(String(calls[1]?.body)), { tier: 'vision', mode: 'openrouter', target: 'author/model' })
  await client.setTierRoute({ tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1', concurrency: 2 })
  assert.deepEqual(JSON.parse(String(calls[2]?.body)), {
    tier: 'text',
    mode: 'local',
    target: 'http://127.0.0.1:11434/v1',
    concurrency: 2,
  })
  const presence = await client.setOpenRouterCredential('sk-secret')
  assert.deepEqual(presence, { credentialPresent: true })
  assert.equal(JSON.stringify(presence).includes('sk-secret'), false)
  assert.equal(calls[3]?.url, `http://127.0.0.1:8787${graphCommands.setOpenRouterCredential.path}`)
  assert.deepEqual(JSON.parse(String(calls[3]?.body)), { secret: 'sk-secret' })
  assert.deepEqual(await client.clearOpenRouterCredential(), { credentialPresent: false })
  assert.equal(calls[4]?.url, `http://127.0.0.1:8787${graphCommands.clearOpenRouterCredential.path}`)
  assert.equal(calls[4]?.method, graphCommands.clearOpenRouterCredential.method)
  const batch = await client.setTierRoutes([
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:1/v1', concurrency: 1 },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:2/v1', concurrency: 2, imageEndpoint: 'chat' },
  ])
  assert.deepEqual(
    batch.map((route) => ({ tier: route.tier, target: route.target, concurrency: route.concurrency })),
    [
      { tier: 'text', target: 'http://127.0.0.1:1/v1', concurrency: 1 },
      { tier: 'image', target: 'http://127.0.0.1:2/v1', concurrency: 2 },
    ],
  )
  assert.deepEqual(JSON.parse(String(calls[5]?.body)), [
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:1/v1', concurrency: 1 },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:2/v1', concurrency: 2, imageEndpoint: 'chat' },
  ])
  await client.setTierRoute({
    tier: 'image',
    mode: 'openrouter',
    target: 'author/image',
    imageEndpoint: 'chat',
  })
  assert.deepEqual(JSON.parse(String(calls[6]?.body)), {
    tier: 'image',
    mode: 'openrouter',
    target: 'author/image',
    imageEndpoint: 'chat',
  })
})

test('start and subscribe use the command table and carry nodeId', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const graphId = '00000000-0000-4000-8000-0000000000aa'
  const nodeId = '00000000-0000-4000-8000-0000000000c1'
  const sha = 'ab'.repeat(32)
  const event = {
    runId,
    executionId: `${nodeId}.0`,
    graphNodeId: nodeId,
    status: 'completed',
    delta: null,
    artifacts: [
      {
        sha256: 'cd'.repeat(32),
        mediaType: textMediaType,
        byteLength: 4,
        meta: { kind: 'lore', canonChecked: 'no' },
      },
    ],
    tokenIn: 2,
    tokenOut: null,
  }
  const calls: { url: string; method: string | undefined; body: unknown }[] = []
  const client = createRunnerClient(async (input, init) => {
    calls.push({ url: String(input), method: init?.method, body: init?.body })
    if (init?.method === 'POST') return jsonResponse(200, { runId })
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(`event: status\ndata: ${JSON.stringify(event)}\n\n`))
        controller.close()
      },
    })
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
  })
  const order = ['ff'.repeat(32), sha]
  const started = await client.startRun({ graphId, bibleVersionId: null, exemplarSha256s: order })
  assert.equal(started.runId, runId)
  assert.equal(calls[0]?.method, graphCommands.startRun.method)
  assert.equal(calls[0]?.url, `http://127.0.0.1:8787${graphCommands.startRun.path}`)
  assert.deepEqual(JSON.parse(String(calls[0]?.body)).exemplarSha256s, order)
  const seen: { current: { status: string; tokenOut: number | null } | null } = { current: null }
  client.subscribeRun(runId, (item) => {
    seen.current = item
  })
  for (let attempt = 0; attempt < 20 && seen.current === null; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  assert.equal(seen.current?.status, 'completed')
  assert.equal(seen.current?.tokenOut, null)
  assert.equal(calls[1]?.method, graphCommands.subscribeRun.method)
  assert.equal(calls[1]?.url, `http://127.0.0.1:8787/runs/${runId}/events`)
  const refused = createRunnerClient(async () =>
    jsonResponse(400, { error: { code: 'bound-missing', message: 'Retry bound is missing.', nodeId } }),
  )
  await assert.rejects(
    refused.startRun({ graphId, bibleVersionId: null, exemplarSha256s: [] }),
    (error: unknown) => {
      assert.ok(error instanceof GraphRequestError)
      assert.equal(error.code, 'bound-missing')
      assert.equal(error.message, 'Retry bound is missing.')
      assert.equal(error.nodeId, nodeId)
      return true
    },
  )
})

test('a failed list rejects', async () => {
  const client = createRunnerClient(async () => jsonResponse(500, {
    error: { code: 'list-failed', message: "Couldn't read the list." },
  }))
  await assert.rejects(client.list(), (error: unknown) => {
    assert.ok(error instanceof Error)
    assert.equal((error as { code?: string }).code, 'list-failed')
    assert.equal(error.message, "Couldn't read the list.")
    return true
  })
})


test('open run uses the shared command and parses aggregate and execution statuses', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const graphId = '00000000-0000-4000-8000-0000000000aa'
  const nodeId = '00000000-0000-4000-8000-0000000000bb'
  const result = {
    snapshot: {
      document: { schemaVersion: 1, id: graphId, name: 'Split', nodes: [], edges: [] },
      plan: { executions: [], edges: [] },
    },
    graphNodeStatuses: { [nodeId]: 'running' },
    executions: [
      { id: `${nodeId}.0`, graphNodeId: nodeId, status: 'completed' },
      { id: `${nodeId}.1`, graphNodeId: nodeId, status: 'running' },
    ],
    records: [
      { seq: 1, kind: 'pin', at: '2026-11-22T00:00:00.000Z', executionId: null, sha256s: [] },
    ],
  }
  const calls: { url: string; method: string | undefined }[] = []
  const client = createRunnerClient(async (input, init) => {
    calls.push({ url: String(input), method: init?.method })
    return jsonResponse(200, result)
  })
  assert.deepEqual(await client.openRun(runId), result)
  assert.deepEqual(calls, [{ url: `http://127.0.0.1:8787/runs/${runId}`, method: 'GET' }])

  const malformed = [
    {
      ...result,
      executions: [{ id: `${nodeId}.invalid`, graphNodeId: nodeId, status: 'completed' }],
    },
    {
      ...result,
      records: [{
        seq: 2,
        kind: 'node-finished',
        at: '2026-11-22T00:00:01.000Z',
        executionId: `${nodeId}.0`,
        sha256s: ['not-a-checksum'],
      }],
    },
  ]
  for (const body of malformed) {
    const invalid = createRunnerClient(async () => jsonResponse(200, body))
    await assert.rejects(invalid.openRun(runId), (error: unknown) => {
      assert.ok(error instanceof GraphRequestError)
      assert.equal(error.code, 'invalid-graph')
      return true
    })
  }

  const missing = createRunnerClient(async () =>
    jsonResponse(404, { error: { code: 'not-found', message: 'No run with that id.' } }),
  )
  await assert.rejects(missing.openRun(runId), (error: unknown) => {
    assert.ok(error instanceof GraphRequestError)
    assert.equal(error.code, 'not-found')
    return true
  })
})

test('a checklist result and a miss reason survive the shared parsers', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const nodeId = '00000000-0000-4000-8000-0000000000bb'
  const executionId = '00000000-0000-4000-8000-0000000000c1'
  const event = {
    runId,
    executionId,
    graphNodeId: nodeId,
    status: 'retrying',
    delta: 'too sharp',
    artifacts: [],
    tokenIn: null,
    tokenOut: null,
  }
  const result = {
    snapshot: { spent: { [executionId]: 1 } },
    graphNodeStatuses: { [nodeId]: 'retrying' },
    executions: [{ id: executionId, graphNodeId: nodeId, status: 'retrying' }],
    records: [
      {
        seq: 2,
        kind: 'checklist-result',
        at: '2026-11-24T00:00:00.000Z',
        executionId,
        sha256s: ['ab'.repeat(32)],
        rows: [
          { itemId: 'item-1', result: 'missed', reason: 'too sharp' },
          { itemId: 'item-2', result: 'met', reason: null },
        ],
      },
    ],
  }
  const client = createRunnerClient(async (input, init) => {
    if (init?.method === 'GET' && String(input).endsWith('/events')) {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(`event: status\ndata: ${JSON.stringify(event)}\n\n`))
          controller.enqueue(
            new TextEncoder().encode(`event: status\ndata: ${JSON.stringify({ ...event, delta: '' })}\n\n`),
          )
          controller.close()
        },
      })
      return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
    }
    return jsonResponse(200, result)
  })
  const seen: { delta: string | null }[] = []
  client.subscribeRun(runId, (item) => {
    seen.push(item)
  })
  for (let attempt = 0; attempt < 20 && seen.length === 0; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  assert.deepEqual(seen.map((item) => item.delta), ['too sharp'])
  assert.deepEqual(await client.openRun(runId), result)
})

test('retry uses the shared command and error envelope', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const executionId = '00000000-0000-4000-8000-0000000000c1.0'
  const calls: { url: string; method: string | undefined; body: unknown }[] = []
  const client = createRunnerClient(async (input, init) => {
    calls.push({ url: String(input), method: init?.method, body: init?.body })
    return jsonResponse(200, { runId, executionId })
  })
  assert.deepEqual(await client.retryExecution(runId, executionId), { runId, executionId })
  assert.equal(calls[0]?.method, graphCommands.retryExecution.method)
  assert.equal(calls[0]?.url, `http://127.0.0.1:8787${retryRunPath(runId)}`)
  assert.deepEqual(JSON.parse(String(calls[0]?.body)), { executionId })

  const refused = createRunnerClient(async () =>
    jsonResponse(400, { error: { code: 'invalid-state', message: 'That execution is not failed.' } }),
  )
  await assert.rejects(refused.retryExecution(runId, executionId), (error: unknown) => {
    assert.ok(error instanceof GraphRequestError)
    assert.equal(error.code, 'invalid-state')
    assert.equal(error.message, 'That execution is not failed.')
    return true
  })

  const unreadable = createRunnerClient(async () => jsonResponse(200, { runId }))
  await assert.rejects(unreadable.retryExecution(runId, executionId), (error: unknown) => {
    assert.ok(error instanceof GraphRequestError)
    assert.equal(error.code, 'invalid-graph')
    return true
  })
})

test('decide, edit and rerun, and raise the bound use the shared commands', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const executionId = '00000000-0000-4000-8000-0000000000c1'
  const sha256 = 'ab'.repeat(32)
  const calls: { url: string; method: string | undefined; body: unknown }[] = []
  const client = createRunnerClient(async (input, init) => {
    calls.push({ url: String(input), method: init?.method, body: init?.body })
    return jsonResponse(200, { runId, executionId })
  })

  assert.deepEqual(
    await client.decide(runId, { executionId, sha256, action: 'reject' }),
    { runId, executionId },
  )
  assert.equal(calls[0]?.method, graphCommands.decide.method)
  assert.equal(calls[0]?.url, `http://127.0.0.1:8787${decideRunPath(runId)}`)
  assert.deepEqual(JSON.parse(String(calls[0]?.body)), { executionId, sha256, action: 'reject' })

  assert.deepEqual(
    await client.decide(runId, { executionId, sha256, action: 'accept' }),
    { runId, executionId },
  )
  assert.equal(calls[1]?.method, graphCommands.decide.method)
  assert.deepEqual(JSON.parse(String(calls[1]?.body)), { executionId, sha256, action: 'accept' })

  const config = { kind: 'lore', instruction: 'Rewrite' }
  const checklist = [{ itemId: 'item-1', text: 'voice' }]
  assert.deepEqual(
    await client.editAndRerun(runId, { executionId, config, checklist }),
    { runId, executionId },
  )
  assert.equal(calls[2]?.method, graphCommands.editAndRerun.method)
  assert.equal(calls[2]?.url, `http://127.0.0.1:8787${editAndRerunPath(runId)}`)
  assert.deepEqual(JSON.parse(String(calls[2]?.body)), { executionId, config, checklist })

  assert.deepEqual(await client.raiseTheBound(runId, { executionId, bound: 2 }), { runId, executionId })
  assert.equal(calls[3]?.method, graphCommands.raiseTheBound.method)
  assert.equal(calls[3]?.url, `http://127.0.0.1:8787${raiseTheBoundPath(runId)}`)
  assert.deepEqual(JSON.parse(String(calls[3]?.body)), { executionId, bound: 2 })

  const refused = createRunnerClient(async () =>
    jsonResponse(400, { error: { code: 'invalid-state', message: 'Accept is refused at needs decision.' } }),
  )
  await assert.rejects(
    refused.decide(runId, { executionId, sha256, action: 'accept' }),
    (error: unknown) => {
      assert.ok(error instanceof GraphRequestError)
      assert.equal(error.code, 'invalid-state')
      return true
    },
  )
})

test('export uses the shared command and error envelope', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const directory = 'C:\\pack\\out'
  const calls: { url: string; method: string | undefined; body: unknown }[] = []
  const client = createRunnerClient(async (input, init) => {
    calls.push({ url: String(input), method: init?.method, body: init?.body })
    return jsonResponse(200, { runId })
  })

  assert.deepEqual(await client.exportRun(runId, { runId, directory }), { runId })
  assert.equal(calls[0]?.method, graphCommands.export.method)
  assert.equal(calls[0]?.url, `http://127.0.0.1:8787${exportRunPath(runId)}`)
  assert.deepEqual(JSON.parse(String(calls[0]?.body)), { runId, directory })

  const refused = createRunnerClient(async () =>
    jsonResponse(500, { error: { code: errorCodes.exportFailed, message: 'Nothing was copied.' } }),
  )
  await assert.rejects(refused.exportRun(runId, { runId, directory }), (error: unknown) => {
    assert.ok(error instanceof GraphRequestError)
    assert.equal(error.code, errorCodes.exportFailed)
    assert.equal(error.message, 'Nothing was copied.')
    return true
  })
})
