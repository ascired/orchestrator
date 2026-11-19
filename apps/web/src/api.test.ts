import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRunnerClient } from './api.ts'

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
