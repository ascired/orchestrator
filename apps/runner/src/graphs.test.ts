import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  blobPath,
  decideRunPath,
  deleteArtifactResultSchema,
  deleteGraphPath,
  deleteRunPath,
  editAndRerunPath,
  errorCodes,
  exemplarPath,
  exportRunPath,
  graphCommands,
  listRunsPath,
  openRunResultSchema,
  pngMediaType,
  raiseTheBoundPath,
  retryRunPath,
  runEventsPath,
  runListSchema,
  textMediaType,
  untitledGraphName,
  type BibleVersion,
  type ExemplarRef,
  type GraphDocument,
  type OpenRunResult,
} from '@orchestrator/contracts'
import {
  createRegistry,
  DuplicateTypeIdError,
  InvalidNodeTypeError,
  ReservedPackIdError,
  type ExecutionPlan,
  type NodeTypeDefinition,
  type Registry,
} from '@orchestrator/core'
import Database from 'better-sqlite3'
import { createBlobStore, type BlobStore } from './blobs.ts'
import { createCacheStore } from './cache.ts'
import { createGraphStore } from './graphs.ts'
import { createRunStore } from './runs.ts'
import { createTierRouteStore } from './tier-routes.ts'
import { createApp, loadPacks, resolveConfig, start, type RunningRunner } from './server.ts'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const origin = 'http://127.0.0.1:5173'
const root = fileURLToPath(new URL('../../../', import.meta.url))

const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'

function listedType(entry: NodeTypeDefinition): Omit<NodeTypeDefinition, 'split' | 'join'> {
  const { split: _split, join: _join, ...rest } = entry
  return rest
}

function definition(typeId: string, targetMediaType: NodeTypeDefinition['targetMediaType'] = null): NodeTypeDefinition {
  return {
    typeId,
    configSchema: { $schema: schemaDialect },
    ports: [
      { id: 'in', direction: 'in', mediaType: 'text', required: false },
      { id: 'out', direction: 'out', mediaType: 'text', required: true },
    ],
    targetMediaType,
  }
}

function setup() {
  const db = new Database(':memory:')
  const registry = createRegistry()
  registry.register(definition('note'))
  const store = createGraphStore(db)
  const app = createApp({ store, origin, registry })
  return { db, store, app }
}

async function post(app: ReturnType<typeof createApp>, body: unknown) {
  return app.request('/graphs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function count(db: Database.Database): number {
  const row = db.prepare('SELECT COUNT(*) AS n FROM graphs').get() as { n: number }
  return row.n
}

const node = {
  id: '00000000-0000-4000-8000-000000000010',
  typeId: 'note',
  position: { x: 3, y: 4 },
  config: { instruction: 'hello' },
}

function loadedGameText(): NodeTypeDefinition {
  const entry = loadPacks().list().find((item) => item.typeId === 'game.text')
  assert.ok(entry)
  return entry
}

function firstEnumValue(entry: NodeTypeDefinition, key: string): string {
  const properties = entry.configSchema.properties
  assert.ok(properties && typeof properties === 'object' && !Array.isArray(properties))
  const property = (properties as Record<string, unknown>)[key]
  assert.ok(property && typeof property === 'object' && !Array.isArray(property))
  const values = (property as { enum?: unknown }).enum
  assert.ok(Array.isArray(values) && typeof values[0] === 'string')
  return values[0]
}

test('the first save stores one Untitled graph and mints a lowercase id', async () => {
  const { db, app } = setup()
  const response = await post(app, { schemaVersion: 1, nodes: [], edges: [] })
  assert.equal(response.status, 200)
  const saved = (await response.json()) as GraphDocument
  assert.equal(saved.schemaVersion, 1)
  assert.equal(saved.name, untitledGraphName)
  assert.match(saved.id, uuid)
  assert.deepEqual(saved.nodes, [])
  assert.deepEqual(saved.edges, [])
  assert.equal(count(db), 1)
  const listed = await app.request('/graphs')
  assert.deepEqual(await listed.json(), { graphs: [{ id: saved.id, name: untitledGraphName }] })
})

test('renaming keeps the same id and one row, and a blank name is Untitled', async () => {
  const { db, app } = setup()
  const created = (await (await post(app, {
    schemaVersion: 1,
    nodes: [node],
    edges: [],
  })).json()) as GraphDocument

  const renamedResponse = await post(app, { ...created, name: 'Letter' })
  assert.equal(renamedResponse.status, 200)
  const renamed = (await renamedResponse.json()) as GraphDocument
  assert.equal(renamed.id, created.id)
  assert.equal(renamed.name, 'Letter')
  assert.deepEqual(renamed.nodes, [node])
  assert.equal(count(db), 1)

  const blank = (await (await post(app, { ...renamed, name: '   ' })).json()) as GraphDocument
  assert.equal(blank.id, created.id)
  assert.equal(blank.name, untitledGraphName)
  assert.deepEqual(blank.nodes, [node])
  assert.equal(count(db), 1)
  const listed = (await (await app.request('/graphs')).json()) as { graphs: { id: string; name: string }[] }
  assert.deepEqual(listed.graphs, [{ id: created.id, name: untitledGraphName }])
})

test('a bad document is refused and nothing is written', async () => {
  const cases: unknown[] = [
    { schemaVersion: 2, nodes: [], edges: [] },
    { nodes: [], edges: [] },
    { schemaVersion: 1, nodes: {}, edges: [] },
    { schemaVersion: 1, nodes: [], edges: 'no' },
    { schemaVersion: 1, id: 'not-a-uuid', nodes: [], edges: [] },
    { schemaVersion: 1, id: '00000000-0000-4000-8000-0000000000AA', nodes: [], edges: [] },
    { schemaVersion: 1, nodes: [{ id: node.id }], edges: [] },
    { schemaVersion: 1, nodes: [], edges: [], runs: [] },
    null,
    [],
  ]
  for (const body of cases) {
    const { db, app } = setup()
    const response = await post(app, body)
    assert.equal(response.status, 400, JSON.stringify(body))
    const payload = (await response.json()) as { error?: { code?: string; message?: string }; graphs?: unknown }
    assert.equal(payload.error?.code, 'invalid-graph')
    assert.equal(typeof payload.error?.message, 'string')
    assert.notEqual(payload.error?.message, '')
    assert.equal(payload.graphs, undefined)
    assert.equal(Array.isArray(payload), false)
    assert.equal(count(db), 0)
  }
})

test('an unknown id returns not-found and does not write', async () => {
  const { db, app } = setup()
  const response = await app.request('/graphs/00000000-0000-4000-8000-000000000099')
  assert.equal(response.status, 404)
  const payload = (await response.json()) as { error: { code: string; message: string } }
  assert.equal(payload.error.code, 'not-found')
  assert.notEqual(payload.error.message, '')
  assert.equal(count(db), 0)
})

test('opening a saved id returns that document', async () => {
  const { app } = setup()
  const saved = (await (await post(app, { schemaVersion: 1, name: 'Letter', nodes: [], edges: [] })).json()) as GraphDocument
  const response = await app.request(`/graphs/${saved.id}`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), saved)
})

test('an empty list is an object and a failed list is not an array', async () => {
  const empty = setup()
  const emptyResponse = await empty.app.request('/graphs')
  assert.equal(emptyResponse.status, 200)
  assert.deepEqual(await emptyResponse.json(), { graphs: [] })

  const failed = createApp({
    origin,
    registry: createRegistry(),
    store: {
      save() {
        throw new Error('save should not run')
      },
      list() {
        throw new Error('disk read failed')
      },
      open() {
        return null
      },
      remove() {
        return false
      },
    },
  })
  const failedResponse = await failed.request('/graphs')
  const payload = await failedResponse.json()
  assert.equal(failedResponse.status, 500)
  assert.equal(Array.isArray(payload), false)
  assert.deepEqual(payload, { error: { code: 'list-failed', message: "Couldn't read the list." } })
})

test('the list is ordered by name, then id', async () => {
  const { app } = setup()
  const second = '00000000-0000-4000-8000-000000000002'
  const first = '00000000-0000-4000-8000-000000000001'
  await post(app, { schemaVersion: 1, id: second, name: 'Same', nodes: [], edges: [] })
  await post(app, { schemaVersion: 1, id: first, name: 'Same', nodes: [], edges: [] })
  await post(app, { schemaVersion: 1, name: 'Zed', nodes: [], edges: [] })
  await post(app, { schemaVersion: 1, name: 'Alpha', nodes: [], edges: [] })
  const listed = (await (await app.request('/graphs')).json()) as { graphs: { id: string; name: string }[] }
  assert.deepEqual(
    listed.graphs.map((graph) => graph.name),
    ['Alpha', 'Same', 'Same', 'Zed'],
  )
  const same = listed.graphs.filter((graph) => graph.name === 'Same').map((graph) => graph.id)
  assert.deepEqual(same, [first, second])
})

test('the only table is graphs', () => {
  const { db } = setup()
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all() as { name: string }[]
  assert.deepEqual(tables, [{ name: 'graphs' }])
})

test('a valid edge is stored and an edge missing sourcePort is refused', async () => {
  const sourceId = '00000000-0000-4000-8000-000000000010'
  const targetId = '00000000-0000-4000-8000-000000000011'
  const edge = {
    id: '00000000-0000-4000-8000-000000000012',
    source: sourceId,
    sourcePort: 'out',
    target: targetId,
    targetPort: 'in',
  }
  const nodes = [
    { id: sourceId, typeId: 'note', position: { x: 0, y: 0 }, config: {} },
    { id: targetId, typeId: 'note', position: { x: 40, y: 0 }, config: {} },
  ]
  const { app } = setup()
  const saved = (await (await post(app, { schemaVersion: 1, name: 'Linked', nodes, edges: [edge] })).json()) as GraphDocument
  const opened = await app.request(`/graphs/${saved.id}`)
  assert.equal(opened.status, 200)
  assert.deepEqual(((await opened.json()) as GraphDocument).edges, [edge])

  const refused = setup()
  const missingPort = await post(refused.app, {
    schemaVersion: 1,
    nodes,
    edges: [{ id: edge.id, source: sourceId, target: targetId, targetPort: 'in' }],
  })
  assert.equal(missingPort.status, 400)
  assert.equal(((await missingPort.json()) as { error: { code: string } }).error.code, 'invalid-graph')
  assert.equal(count(refused.db), 0)
})

test('the save preflight allows POST and Content-Type', async () => {
  const { app } = setup()
  const response = await app.request('/graphs', {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
    },
  })
  assert.match(response.headers.get('access-control-allow-methods') ?? '', /POST/)
  assert.match(response.headers.get('access-control-allow-headers') ?? '', /content-type/i)
})

test('the runner allows one origin and does not allow every origin', async () => {
  const { app } = setup()
  assert.throws(() => createApp({ store: createGraphStore(new Database(':memory:')), origin: '*', registry: createRegistry() }))
  const allowed = await app.request('/graphs', { headers: { Origin: origin } })
  const denied = await app.request('/graphs', { headers: { Origin: 'http://evil.example' } })
  assert.equal(allowed.headers.get('access-control-allow-origin'), origin)
  assert.notEqual(allowed.headers.get('access-control-allow-origin'), '*')
  assert.notEqual(denied.headers.get('access-control-allow-origin'), '*')
  assert.notEqual(denied.headers.get('access-control-allow-origin'), 'http://evil.example')
})

test('a foreign origin cannot post or delete', async () => {
  const { app, db } = setup()
  const foreign = await app.request('/graphs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://evil.example' },
    body: JSON.stringify({ schemaVersion: 1, nodes: [node], edges: [] }),
  })
  assert.equal(foreign.status, 403)
  assert.deepEqual(await foreign.json(), {
    error: { code: errorCodes.originRefused, message: 'That origin is refused.' },
  })
  assert.equal(count(db), 0)

  const matching = await app.request('/graphs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ schemaVersion: 1, nodes: [node], edges: [] }),
  })
  assert.equal(matching.status, 200)
  const saved = (await matching.json()) as GraphDocument
  assert.equal(count(db), 1)

  const removed = await app.request(deleteGraphPath(saved.id), {
    method: 'DELETE',
    headers: { Origin: 'http://evil.example' },
  })
  assert.equal(removed.status, 403)
  assert.equal(((await removed.json()) as { error: { code: string } }).error.code, errorCodes.originRefused)
  assert.equal(count(db), 1)

  const tiers = tierApp()
  assert.equal(
    (await postCommand(tiers.app, graphCommands.setOpenRouterCredential.path, { secret: 'sk-kept' })).status,
    200,
  )
  const cleared = await tiers.app.request(graphCommands.clearOpenRouterCredential.path, {
    method: 'POST',
    headers: { Origin: 'http://evil.example' },
  })
  assert.equal(cleared.status, 403)
  assert.equal(storedSecret(tiers.db), 'sk-kept')
})

test('a two-tier save stores neither new row when the later tier is refused', async () => {
  const { app, db } = tierApp()
  const first = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'text',
    mode: 'local',
    target: 'http://127.0.0.1:11434/v1',
    concurrency: 1,
  })
  assert.equal(first.status, 200)
  const refused = await postCommand(app, graphCommands.setTierRoute.path, [
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: 4 },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: 0 },
  ])
  assert.equal(refused.status, 400)
  assert.equal(((await refused.json()) as { error: { code: string } }).error.code, 'invalid-route')
  assert.deepEqual(routeRows(db), [
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1', concurrency: 1, model: 'local', imageEndpoint: null },
  ])
  const saved = await postCommand(app, graphCommands.setTierRoute.path, [
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: 4 },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8/v1', concurrency: 2 },
  ])
  assert.equal(saved.status, 200)
  assert.deepEqual(routeRows(db), [
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8/v1', concurrency: 2, model: 'local', imageEndpoint: 'images' },
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: 4, model: 'local', imageEndpoint: null },
  ])
})

test('an unsplit idle execution emits idle first', async () => {
  const fixture = runFixture(async () => new Response('no', { status: 500 }))
  try {
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: runCritic,
            typeId: 'core.critic-text',
            position: { x: 0, y: 0 },
            config: { checklist: [{ itemId: 'item-1', text: 'voice' }], targetNodeId: '', bound: 0 },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    const events = fixture.runs.events(runId).filter((event) => event.graphNodeId === runCritic)
    assert.equal(events[0]?.status, 'idle')
    assert.equal(events[0]?.delta, null)
    assert.deepEqual(events[0]?.artifacts, [])
    assert.equal(events[0]?.tokenIn, null)
    assert.equal(events[0]?.tokenOut, null)
    assert.equal(events[0]?.runId, runId)
    assert.equal(events[0]?.executionId.includes('.'), false)
  } finally {
    fixture.close()
  }
})

test('the default bind is loopback and the data directory holds one sqlite file', async () => {
  assert.deepEqual(resolveConfig({}), {
    bind: '127.0.0.1',
    port: 8787,
    dataDir: './data',
    origin,
    workerBaseUrl: '',
  })
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-'))
  const running = await start({ dataDir, port: 0 })
  try {
    assert.equal(running.bind, '127.0.0.1')
    assert.deepEqual(readdirSync(dataDir), ['runner.sqlite'])
  } finally {
    await running.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('the runner lists the critics and then game.text', () => {
  const listed = loadPacks().list()
  assert.deepEqual(
    listed.map((entry) => entry.typeId),
    ['core.critic-text', 'core.critic-vision', 'game.text', 'game.icon', 'game.portrait', 'game.pixel', 'game.image'],
  )
  assert.equal(listed[0]?.targetMediaType, 'text')
  assert.equal(listed[1]?.targetMediaType, 'image')
  assert.deepEqual(listed[0]?.ports, [])
  assert.deepEqual(listed[1]?.ports, [])
  assert.equal(listed[2]?.targetMediaType, null)
  assert.equal(JSON.stringify(listed[0]?.configSchema).includes('tier'), false)
  assert.equal(JSON.stringify(listed[1]?.configSchema).includes('tier'), false)
})

test('an empty pack beside the kernel and the game pack lists the critics then game.text', async () => {
  const db = new Database(':memory:')
  const registry = loadPacks(() => {})
  const app = createApp({ store: createGraphStore(db), origin, registry })
  const response = await app.request('/node-types')
  assert.equal(response.status, 200)
  const body = (await response.json()) as { nodeTypes: NodeTypeDefinition[] }
  assert.deepEqual(
    body.nodeTypes,
    registry.list().map(listedType),
  )
  assert.deepEqual(
    body.nodeTypes.map((entry) => entry.typeId),
    ['core.critic-text', 'core.critic-vision', 'game.text', 'game.icon', 'game.portrait', 'game.pixel', 'game.image'],
  )
  const gameText = body.nodeTypes.find((entry) => entry.typeId === 'game.text')
  assert.equal(gameText?.targetMediaType, null)
  assert.deepEqual(
    gameText?.ports.map((port) => [port.id, port.direction, port.mediaType, port.required]),
    [
      ['text', 'in', 'text', false],
      ['text', 'out', 'text', true],
    ],
  )
  const schema = gameText?.configSchema
  assert.equal(schema?.type, 'object')
  assert.equal(schema?.additionalProperties, false)
  assert.deepEqual(schema?.required, ['kind', 'instruction'])
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all() as { name: string }[]
  assert.deepEqual(tables, [{ name: 'graphs' }])
})

test('one fixture type is listed with its four fields', async () => {
  const entry: NodeTypeDefinition = {
    typeId: 'fixture.sample',
    configSchema: { $schema: schemaDialect, type: 'object' },
    ports: [
      { id: 'in', direction: 'in', mediaType: 'text', required: true },
      { id: 'out', direction: 'out', mediaType: 'image', required: false },
    ],
    targetMediaType: 'text',
  }
  const db = new Database(':memory:')
  const registry = loadPacks((registrar) => {
    registrar.register(entry)
  })
  const app = createApp({ store: createGraphStore(db), origin, registry })
  const response = await app.request('/node-types')
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    nodeTypes: [...loadPacks().list().map(listedType), entry],
  })

  const sample = { ...node, typeId: 'fixture.sample' }
  const savedResponse = await post(app, { schemaVersion: 1, nodes: [sample], edges: [] })
  assert.equal(savedResponse.status, 200)
  const saved = (await savedResponse.json()) as GraphDocument
  assert.deepEqual(saved.nodes, [sample])
  const opened = await app.request(`/graphs/${saved.id}`)
  assert.deepEqual(((await opened.json()) as GraphDocument).nodes, [sample])
  assert.equal(count(db), 1)

  const refused = await post(app, {
    schemaVersion: 1,
    nodes: [{ ...node, typeId: 'fixture.other' }],
    edges: [],
  })
  assert.equal(refused.status, 400)
  assert.deepEqual(await refused.json(), {
    error: { code: 'type-unregistered', message: 'Type is not registered: fixture.other' },
  })
  assert.equal(count(db), 1)
})

test('an unregistered type id is not written and stored nodes stay', async () => {
  const created = setup()
  const saved = (await (await post(created.app, {
    schemaVersion: 1,
    nodes: [node],
    edges: [],
  })).json()) as GraphDocument
  const refused = await post(created.app, {
    ...saved,
    nodes: [{ ...node, typeId: 'game.text' }],
  })
  assert.equal(refused.status, 400)
  assert.deepEqual(await refused.json(), {
    error: { code: 'type-unregistered', message: 'Type is not registered: game.text' },
  })
  assert.equal(count(created.db), 1)
  const opened = await created.app.request(`/graphs/${saved.id}`)
  assert.deepEqual(((await opened.json()) as GraphDocument).nodes, [node])

  const fresh = setup()
  const response = await post(fresh.app, {
    schemaVersion: 1,
    nodes: [{ ...node, typeId: 'game.text' }],
    edges: [],
  })
  assert.equal(response.status, 400)
  const payload = await response.json()
  assert.equal(Array.isArray(payload), false)
  assert.deepEqual(payload, {
    error: { code: 'type-unregistered', message: 'Type is not registered: game.text' },
  })
  assert.equal(count(fresh.db), 0)
})

test('a saved game.text node returns kind, instruction, and position', async () => {
  const kind = firstEnumValue(loadedGameText(), 'kind')
  const text = {
    id: '00000000-0000-4000-8000-0000000000c1',
    typeId: 'game.text',
    position: { x: 32, y: 64 },
    config: { kind, instruction: 'Hold the gate.' },
  }
  const emptyInstruction = {
    id: '00000000-0000-4000-8000-0000000000c2',
    typeId: 'game.text',
    position: { x: 0, y: 0 },
    config: { kind, instruction: '' },
  }
  const db = new Database(':memory:')
  const app = createApp({ store: createGraphStore(db), origin, registry: loadPacks() })
  const saved = (await (await post(app, {
    schemaVersion: 1,
    nodes: [text, emptyInstruction],
    edges: [],
  })).json()) as GraphDocument
  const opened = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
  assert.deepEqual(opened.nodes, [text, emptyInstruction])
  assert.equal(count(db), 1)
})

test('a game.text config outside its schema is not written', async () => {
  const kind = firstEnumValue(loadedGameText(), 'kind')
  const stored = {
    id: '00000000-0000-4000-8000-0000000000c1',
    typeId: 'game.text',
    position: { x: 1, y: 2 },
    config: { kind, instruction: 'Hold the gate.' },
  }
  const db = new Database(':memory:')
  const app = createApp({ store: createGraphStore(db), origin, registry: loadPacks() })
  const saved = (await (await post(app, { schemaVersion: 1, nodes: [stored], edges: [] })).json()) as GraphDocument
  const cases = [
    { kind: 'outside', instruction: 'Hold the gate.' },
    { kind, instruction: 12 },
    { kind, instruction: 'Hold the gate.', extra: true },
    { instruction: 'Hold the gate.' },
    { kind },
  ]
  for (const config of cases) {
    const response = await post(app, { ...saved, nodes: [{ ...stored, config }] })
    assert.equal(response.status, 400, JSON.stringify(config))
    assert.deepEqual(await response.json(), {
      error: { code: 'invalid-graph', message: 'The graph document is invalid.' },
    })
    assert.equal(count(db), 1)
    const opened = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.deepEqual(opened.nodes, [stored])
  }

  const mixed = await post(app, {
    ...saved,
    nodes: [
      { ...stored, config: { kind: 'outside', instruction: '' } },
      { ...node, id: '00000000-0000-4000-8000-0000000000c3', typeId: 'game.absent' },
    ],
  })
  assert.equal(mixed.status, 400)
  assert.deepEqual(await mixed.json(), {
    error: { code: 'type-unregistered', message: 'Type is not registered: game.absent' },
  })
  assert.equal(count(db), 1)
  const still = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
  assert.deepEqual(still.nodes, [stored])

  const freshDb = new Database(':memory:')
  const fresh = createApp({ store: createGraphStore(freshDb), origin, registry: loadPacks() })
  const refused = await post(fresh, {
    schemaVersion: 1,
    nodes: [{ ...stored, config: { kind: 'outside', instruction: '' } }],
    edges: [],
  })
  assert.equal(refused.status, 400)
  assert.deepEqual(await refused.json(), {
    error: { code: 'invalid-graph', message: 'The graph document is invalid.' },
  })
  assert.equal(count(freshDb), 0)
})

test('game.pixel is registered and an empty config is written', async () => {
  const db = new Database(':memory:')
  const app = createApp({ store: createGraphStore(db), origin, registry: loadPacks() })
  const stored = { ...node, typeId: 'game.pixel', config: {} }
  const response = await post(app, {
    schemaVersion: 1,
    nodes: [stored],
    edges: [],
  })
  assert.equal(response.status, 200)
  const saved = (await response.json()) as GraphDocument
  const opened = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
  assert.deepEqual(opened.nodes, [stored])
  assert.equal(count(db), 1)
  const types = (await (await app.request('/node-types')).json()) as {
    nodeTypes: { typeId: string; targetMediaType: null; ports: { id: string; direction: string; mediaType: string; required: boolean }[] }[]
  }
  const pixel = types.nodeTypes.find((entry) => entry.typeId === 'game.pixel')
  assert.ok(pixel)
  assert.equal(pixel.targetMediaType, null)
  assert.deepEqual(pixel.ports, [
    { id: 'image', direction: 'in', mediaType: 'image', required: true },
    { id: 'image', direction: 'out', mediaType: 'image', required: true },
  ])
})

test('a duplicate type id during load does not listen and the first stays', async () => {
  const entry = definition('fixture.sample', 'text')
  let registry: Registry | undefined
  let running: RunningRunner | undefined
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-'))
  try {
    await assert.rejects(
      async () => {
        running = await start({ dataDir, port: 0 }, (registrar) => {
          registrar.register(entry)
          registry = registrar
          registrar.register(entry)
        })
      },
      (error: unknown) => {
        assert.ok(error instanceof DuplicateTypeIdError)
        assert.equal(error.typeId, 'fixture.sample')
        assert.equal(error.message, 'Duplicate type id: fixture.sample')
        return true
      },
    )
    assert.equal(running, undefined)
    assert.deepEqual(registry?.list().map(listedType), [...loadPacks().list().map(listedType), entry])
  } finally {
    if (running) await running.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('pack id core during load does not listen and names the type id', async () => {
  let listed: NodeTypeDefinition[] = []
  let running: RunningRunner | undefined
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-'))
  try {
    await assert.rejects(
      async () => {
        running = await start({ dataDir, port: 0 }, (registrar) => {
          try {
            registrar.register(definition('core.example'))
          } finally {
            listed = registrar.list()
          }
        })
      },
      (error: unknown) => {
        assert.ok(error instanceof ReservedPackIdError)
        assert.equal(error.message, 'Pack id core is reserved: core.example')
        return true
      },
    )
    assert.equal(running, undefined)
    assert.deepEqual(
      listed.map((entry) => entry.typeId),
      ['core.critic-text', 'core.critic-vision', 'game.text', 'game.icon', 'game.portrait', 'game.pixel', 'game.image'],
    )
    assert.equal(listed.some((entry) => entry.typeId === 'core.example'), false)
  } finally {
    if (running) await running.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('a bad schema during load does not listen and names the type id', async () => {
  let running: RunningRunner | undefined
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-'))
  try {
    await assert.rejects(
      async () => {
        running = await start({ dataDir, port: 0 }, (registrar) => {
          registrar.register({ ...definition('fixture.bad'), configSchema: { type: 'object' } })
        })
      },
      (error: unknown) => {
        assert.ok(error instanceof InvalidNodeTypeError)
        assert.match(error.message, /fixture\.bad/)
        return true
      },
    )
    assert.equal(running, undefined)
  } finally {
    if (running) await running.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('a failed node type read is not an empty list', async () => {
  const app = createApp({
    origin,
    store: createGraphStore(new Database(':memory:')),
    registry: {
      register() {},
      has() {
        return false
      },
      list() {
        throw new Error('unreadable')
      },
    },
  })
  const response = await app.request('/node-types')
  const payload = await response.json()
  assert.equal(response.status, 500)
  assert.equal(Array.isArray(payload), false)
  assert.deepEqual(payload, { error: { code: 'list-failed', message: "Couldn't read the list." } })
})

function gameTextNode(id: string, x = 0) {
  return {
    id,
    typeId: 'game.text',
    position: { x, y: 0 },
    config: { kind: firstEnumValue(loadedGameText(), 'kind'), instruction: '' },
  }
}

function runnerApp() {
  const db = new Database(':memory:')
  const app = createApp({ store: createGraphStore(db), origin, registry: loadPacks() })
  return { db, app }
}

test('a legal text edge is stored and an open input stays valid', async () => {
  const sourceId = '00000000-0000-4000-8000-0000000000a1'
  const targetId = '00000000-0000-4000-8000-0000000000a2'
  const edge = {
    id: '00000000-0000-4000-8000-0000000000a3',
    source: sourceId,
    sourcePort: 'text',
    target: targetId,
    targetPort: 'text',
  }
  const nodes = [gameTextNode(sourceId), gameTextNode(targetId, 40)]
  const { db, app } = runnerApp()
  const open = await post(app, { schemaVersion: 1, nodes, edges: [] })
  assert.equal(open.status, 200)
  assert.deepEqual(((await open.json()) as GraphDocument).edges, [])
  const saved = (await (await post(app, { schemaVersion: 1, nodes, edges: [edge] })).json()) as GraphDocument
  const opened = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
  assert.deepEqual(opened.edges, [edge])
  assert.equal(count(db), 2)

  const thirdId = '00000000-0000-4000-8000-0000000000a4'
  const chain = [
    edge,
    {
      id: '00000000-0000-4000-8000-0000000000a5',
      source: targetId,
      sourcePort: 'text',
      target: thirdId,
      targetPort: 'text',
    },
  ]
  const chained = await post(app, {
    schemaVersion: 1,
    nodes: [...nodes, gameTextNode(thirdId, 80)],
    edges: chain,
  })
  assert.equal(chained.status, 200)
  assert.deepEqual(((await chained.json()) as GraphDocument).edges, chain)
})

test('a cycle, a second edge, or a media mismatch is not stored', async () => {
  const sourceId = '00000000-0000-4000-8000-0000000000a1'
  const targetId = '00000000-0000-4000-8000-0000000000a2'
  const otherId = '00000000-0000-4000-8000-0000000000a6'
  const edge = {
    id: '00000000-0000-4000-8000-0000000000a3',
    source: sourceId,
    sourcePort: 'text',
    target: targetId,
    targetPort: 'text',
  }
  const nodes = [gameTextNode(sourceId), gameTextNode(targetId, 40)]
  const { db, app } = runnerApp()
  const saved = (await (await post(app, { schemaVersion: 1, nodes, edges: [edge] })).json()) as GraphDocument
  const cases = [
    [edge, { ...edge, id: '00000000-0000-4000-8000-0000000000a7', source: sourceId, target: sourceId }],
    [
      edge,
      {
        id: '00000000-0000-4000-8000-0000000000a8',
        source: otherId,
        sourcePort: 'text',
        target: targetId,
        targetPort: 'text',
      },
    ],
    [
      edge,
      {
        id: '00000000-0000-4000-8000-0000000000a9',
        source: targetId,
        sourcePort: 'text',
        target: sourceId,
        targetPort: 'text',
      },
    ],
    [edge, { ...edge, id: '00000000-0000-4000-8000-0000000000b1', sourcePort: 'in' }],
    [edge, { ...edge, id: '00000000-0000-4000-8000-0000000000b2', targetPort: 'out' }],
    [edge, { ...edge, id: '00000000-0000-4000-8000-0000000000b3', sourcePort: 'missing' }],
  ]
  for (const edges of cases) {
    const extra = edges.some((item) => item.source === otherId) ? [gameTextNode(otherId, 80)] : []
    const response = await post(app, { ...saved, nodes: [...nodes, ...extra], edges })
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), {
      error: { code: 'edge-refused', message: 'That output does not match the next input.' },
    })
    assert.equal(count(db), 1)
    const opened = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.deepEqual(opened.edges, [edge])
  }

  const fresh = runnerApp()
  const image = {
    typeId: 'fixture.image',
    configSchema: { $schema: schemaDialect },
    ports: [{ id: 'image', direction: 'out' as const, mediaType: 'image' as const, required: true }],
    targetMediaType: null,
  }
  const mismatch = createApp({
    store: createGraphStore(fresh.db),
    origin,
    registry: loadPacks((registrar) => {
      registrar.register(image)
    }),
  })
  const response = await post(mismatch, {
    schemaVersion: 1,
    nodes: [
      { id: sourceId, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
      gameTextNode(targetId, 40),
    ],
    edges: [
      {
        id: edge.id,
        source: sourceId,
        sourcePort: 'image',
        target: targetId,
        targetPort: 'text',
      },
    ],
  })
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), {
    error: { code: 'edge-refused', message: 'That output does not match the next input.' },
  })
  assert.equal(count(fresh.db), 0)
})

test('an unregistered type still wins over a bad edge, then an invalid config', async () => {
  const sourceId = '00000000-0000-4000-8000-0000000000a1'
  const targetId = '00000000-0000-4000-8000-0000000000a2'
  const edge = {
    id: '00000000-0000-4000-8000-0000000000a3',
    source: sourceId,
    sourcePort: 'text',
    target: sourceId,
    targetPort: 'text',
  }
  const { db, app } = runnerApp()
  const unregistered = await post(app, {
    schemaVersion: 1,
    nodes: [{ ...gameTextNode(sourceId), typeId: 'game.absent' }, gameTextNode(targetId, 40)],
    edges: [edge],
  })
  assert.equal(unregistered.status, 400)
  assert.deepEqual(await unregistered.json(), {
    error: { code: 'type-unregistered', message: 'Type is not registered: game.absent' },
  })
  const invalid = await post(app, {
    schemaVersion: 1,
    nodes: [{ ...gameTextNode(sourceId), config: { kind: 'outside', instruction: '' } }, gameTextNode(targetId, 40)],
    edges: [edge],
  })
  assert.equal(invalid.status, 400)
  assert.deepEqual(await invalid.json(), {
    error: { code: 'invalid-graph', message: 'The graph document is invalid.' },
  })
  assert.equal(count(db), 0)
})

test('an empty critic is stored, and a bad bound or checklist item is not written', async () => {
  const criticId = '00000000-0000-4000-8000-0000000000c1'
  const stored = {
    id: criticId,
    typeId: 'core.critic-text',
    position: { x: 8, y: 12 },
    config: { checklist: [], targetNodeId: '' },
  }
  const withBound = {
    ...stored,
    config: { checklist: [], targetNodeId: '', bound: 0 },
  }
  const { db, app } = runnerApp()
  const saved = (await (await post(app, { schemaVersion: 1, nodes: [stored], edges: [] })).json()) as GraphDocument
  const opened = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
  assert.deepEqual(opened.nodes, [stored])
  assert.deepEqual(opened.edges, [])
  const zero = (await (await post(app, { ...saved, nodes: [withBound] })).json()) as GraphDocument
  assert.deepEqual(zero.nodes, [withBound])
  const cases = [
    { checklist: [], targetNodeId: '', bound: -1 },
    { checklist: [], targetNodeId: '', bound: 1.5 },
    { checklist: [{ itemId: '00000000-0000-4000-8000-0000000000c2' }], targetNodeId: '' },
  ]
  for (const config of cases) {
    const response = await post(app, { ...saved, nodes: [{ ...stored, config }] })
    assert.equal(response.status, 400, JSON.stringify(config))
    assert.deepEqual(await response.json(), {
      error: { code: 'invalid-graph', message: 'The graph document is invalid.' },
    })
    const still = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.deepEqual(still.nodes, [withBound])
  }
  assert.equal(count(db), 1)
})

test('a critic aim is stored, and a bad aim leaves the previous target', async () => {
  const textId = '00000000-0000-4000-8000-0000000000b1'
  const otherId = '00000000-0000-4000-8000-0000000000b2'
  const criticId = '00000000-0000-4000-8000-0000000000c1'
  const otherCriticId = '00000000-0000-4000-8000-0000000000c2'
  const imageId = '00000000-0000-4000-8000-0000000000d1'
  const edge = {
    id: '00000000-0000-4000-8000-0000000000e1',
    source: textId,
    sourcePort: 'text',
    target: otherId,
    targetPort: 'text',
  }
  const aimed = {
    id: criticId,
    typeId: 'core.critic-text',
    position: { x: 4, y: 8 },
    config: {
      checklist: [{ itemId: '00000000-0000-4000-8000-0000000000c3', text: 'Names the city' }],
      targetNodeId: textId,
    },
  }
  const nodes = [gameTextNode(textId), gameTextNode(otherId, 48), aimed]
  const { db, app } = runnerApp()
  const saved = (await (await post(app, { schemaVersion: 1, nodes, edges: [edge] })).json()) as GraphDocument
  const opened = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
  assert.deepEqual(opened.nodes, nodes)
  assert.deepEqual(opened.edges, [edge])
  assert.equal(count(db), 1)

  const cleared = { ...aimed, config: { ...aimed.config, targetNodeId: '' } }
  const clear = (await (await post(app, { ...saved, nodes: [gameTextNode(textId), gameTextNode(otherId, 48), cleared] })).json()) as GraphDocument
  assert.equal(clear.nodes[2]?.config.targetNodeId, '')

  const badTargets = ['00000000-0000-4000-8000-000000000099', criticId, otherCriticId]
  for (const targetNodeId of badTargets) {
    const nextNodes = [
      gameTextNode(textId),
      gameTextNode(otherId, 48),
      { ...aimed, config: { ...aimed.config, targetNodeId } },
      {
        id: otherCriticId,
        typeId: 'core.critic-text',
        position: { x: 0, y: 40 },
        config: { checklist: [], targetNodeId: textId },
      },
    ]
    const response = await post(app, { ...clear, nodes: nextNodes })
    assert.equal(response.status, 400, targetNodeId)
    assert.deepEqual(await response.json(), {
      error: { code: 'edge-refused', message: 'That critic cannot target that node.' },
    })
    const still = (await (await app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.equal(still.nodes[2]?.config.targetNodeId, '')
    assert.deepEqual(still.edges, [edge])
  }

  const taken = await post(app, {
    ...clear,
    nodes: [
      gameTextNode(textId),
      gameTextNode(otherId, 48),
      { ...aimed, config: { ...aimed.config, targetNodeId: otherId } },
      {
        id: otherCriticId,
        typeId: 'core.critic-text',
        position: { x: 0, y: 40 },
        config: { checklist: [], targetNodeId: otherId },
      },
    ],
  })
  assert.equal(taken.status, 400)
  assert.deepEqual(await taken.json(), {
    error: { code: 'edge-refused', message: 'That critic cannot target that node.' },
  })

  const imageRegistry = loadPacks((registrar) => {
    registrar.register({
      typeId: 'fixture.image',
      configSchema: { $schema: schemaDialect },
      ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
      targetMediaType: null,
    })
  })
  const imageDb = new Database(':memory:')
  const imageApp = createApp({ store: createGraphStore(imageDb), origin, registry: imageRegistry })
  const vision = await post(imageApp, {
    schemaVersion: 1,
    nodes: [
      { id: imageId, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
      {
        id: criticId,
        typeId: 'core.critic-vision',
        position: { x: 20, y: 0 },
        config: { checklist: [], targetNodeId: imageId },
      },
    ],
    edges: [],
  })
  assert.equal(vision.status, 200)
  const visionSaved = (await vision.json()) as GraphDocument
  const visionMiss = await post(imageApp, {
    ...visionSaved,
    nodes: [
      gameTextNode(textId),
      { ...visionSaved.nodes[1], config: { checklist: [], targetNodeId: textId } },
    ],
  })
  assert.equal(visionMiss.status, 400)
  assert.deepEqual(await visionMiss.json(), {
    error: { code: 'edge-refused', message: 'That critic cannot target that node.' },
  })
  const visionOpened = (await (await imageApp.request(`/graphs/${visionSaved.id}`)).json()) as GraphDocument
  assert.equal(visionOpened.nodes[1]?.config.targetNodeId, imageId)
  assert.equal(count(imageDb), 1)
})

test('a bad edge is reported before a bad critic aim', async () => {
  const textId = '00000000-0000-4000-8000-0000000000b1'
  const criticId = '00000000-0000-4000-8000-0000000000c1'
  const { db, app } = runnerApp()
  const response = await post(app, {
    schemaVersion: 1,
    nodes: [
      gameTextNode(textId),
      {
        id: criticId,
        typeId: 'core.critic-text',
        position: { x: 0, y: 0 },
        config: { checklist: [], targetNodeId: '00000000-0000-4000-8000-000000000099' },
      },
    ],
    edges: [
      {
        id: '00000000-0000-4000-8000-0000000000e1',
        source: textId,
        sourcePort: 'text',
        target: textId,
        targetPort: 'text',
      },
    ],
  })
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), {
    error: { code: 'edge-refused', message: 'That output does not match the next input.' },
  })
  assert.equal(count(db), 0)
})

test('the workspace seeds six packages and keeps the stated boundaries', () => {
  const rootPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    engines: { node: string }
    workspaces: string[]
  }
  assert.equal(rootPackage.engines.node, '26.13.1')
  assert.deepEqual(rootPackage.workspaces, [
    'apps/web',
    'apps/runner',
    'apps/worker',
    'packages/contracts',
    'packages/core',
    'packages/pack-game',
  ])

  const web = JSON.parse(readFileSync(join(root, 'apps/web/package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
  const webDeps = { ...web.dependencies, ...web.devDependencies }
  assert.equal(webDeps['@orchestrator/core'], undefined)
  assert.equal(webDeps['@orchestrator/pack-game'], undefined)
  assert.equal(webDeps.react, '19.3.1')
  assert.equal(webDeps['react-dom'], '19.3.1')
  assert.equal(webDeps.vite, '8.3.8')
  assert.equal(webDeps['@xyflow/react'], '13.0.2')

  const runner = JSON.parse(readFileSync(join(root, 'apps/runner/package.json'), 'utf8')) as {
    dependencies: Record<string, string>
    devDependencies: Record<string, string>
    scripts: Record<string, string>
  }
  assert.equal(runner.dependencies.hono, '4.13.19')
  assert.equal(runner.dependencies['@hono/node-server'], '2.1.9')
  assert.equal(runner.dependencies['better-sqlite3'], '13.2.0')
  assert.equal(runner.devDependencies.typescript, '7.0.2')
  assert.equal(runner.scripts.listen, undefined)

  const worker = JSON.parse(readFileSync(join(root, 'apps/worker/package.json'), 'utf8')) as {
    scripts?: Record<string, string>
    dependencies?: Record<string, string>
  }
  assert.equal(worker.scripts, undefined)
  assert.equal(worker.dependencies, undefined)
  const pyproject = readFileSync(join(root, 'apps/worker/pyproject.toml'), 'utf8')
  assert.match(pyproject, /name = "orchestrator-worker"/)
  for (const pin of [
    'requires-python = ">=3.14.5,<3.15"',
    'fastapi==0.164.0',
    'uvicorn==0.54.0',
    'pydantic==2.14.3',
    'pillow==13.0.0',
    'opencv-python-headless==5.1.0.95',
    'rembg==2.0.87',
    'onnxruntime==1.32.0',
  ]) {
    assert.equal(pyproject.includes(pin), true, pin)
  }

  const contracts = JSON.parse(readFileSync(join(root, 'packages/contracts/package.json'), 'utf8')) as {
    dependencies: Record<string, string>
  }
  assert.equal(contracts.dependencies.zod, '4.6.7')

  for (const file of sourceFiles(join(root, 'apps/web/src'))) {
    const text = readFileSync(file, 'utf8')
    assert.equal(text.includes('@orchestrator/core'), false, file)
    assert.equal(text.includes('@orchestrator/pack-game'), false, file)
    assert.equal(text.includes('engineering-record'), false, file)
  }
  for (const file of sourceFiles(join(root, 'packages/core/src'))) {
    assert.equal(readFileSync(file, 'utf8').includes('pack-game'), false, file)
  }
  for (const file of sourceFiles(join(root, 'packages/pack-game/src'))) {
    assert.equal(readFileSync(file, 'utf8').includes('@orchestrator/core'), false, file)
  }
  for (const dir of ['apps/runner/src', 'apps/web/src', 'packages']) {
    for (const file of sourceFiles(join(root, dir))) {
      assert.equal(readFileSync(file, 'utf8').includes('engineering-record'), false, file)
    }
  }
})

function sourceFiles(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'fonts') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...sourceFiles(full))
    else if (/\.(ts|tsx|js|mjs|css|toml|json)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) found.push(full)
  }
  return found
}

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

function blobNames(dataDir: string): string[] {
  const dir = join(dataDir, 'blobs')
  if (!existsSync(dir)) return []
  return readdirSync(dir).sort()
}

function openBlobApp(options?: { fetchImpl?: typeof fetch; workerBaseUrl?: string }) {
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-blobs-'))
  const db = new Database(':memory:')
  const app = createApp({
    store: createGraphStore(db),
    origin,
    registry: loadPacks(),
    blobs: createBlobStore(db, dataDir),
    fetchImpl: options?.fetchImpl,
    workerBaseUrl: options?.workerBaseUrl,
  })
  return { dataDir, db, app }
}

async function postBible(app: ReturnType<typeof createApp>, body: unknown) {
  return app.request('/bible-versions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function postExemplar(app: ReturnType<typeof createApp>, bytes: Buffer, headers?: Record<string, string>) {
  return app.request('/exemplars', { method: 'POST', headers, body: bytes })
}

function pngBytes(suffix: string): Buffer {
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(suffix)])
}

test('a stored image is a PNG blob and not an exemplar', async () => {
  const fixture = openBlobApp()
  try {
    const png = pngBytes('upload')
    const response = await fixture.app.request(graphCommands.storeImage.path, {
      method: graphCommands.storeImage.method,
      body: png,
    })
    assert.equal(response.status, 200)
    const stored = (await response.json()) as { sha256: string; mediaType: string; byteLength: number }
    assert.equal(stored.sha256, sha256(png))
    assert.equal(stored.mediaType, pngMediaType)
    assert.equal(stored.byteLength, png.length)
    const read = await fixture.app.request(`/blobs/${stored.sha256}`)
    assert.equal(read.status, 200)
    assert.deepEqual(Buffer.from(await read.arrayBuffer()), png)
    const listed = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: unknown[] }
    assert.deepEqual(listed.exemplars, [])
    const refused = await fixture.app.request(graphCommands.storeImage.path, {
      method: graphCommands.storeImage.method,
      body: Buffer.from('not a png'),
    })
    assert.equal(refused.status, 400)
    assert.deepEqual(await refused.json(), {
      error: { code: 'invalid-blob', message: 'The image file is not a PNG or JPEG.' },
    })
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('a stored JPEG is converted to PNG and is not an exemplar', async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
  const png = pngBytes('from-jpeg')
  const calls: Buffer[] = []
  const workerBaseUrl = 'http://127.0.0.1:9090'
  const fixture = openBlobApp({
    workerBaseUrl,
    fetchImpl: async (input, init) => {
      assert.equal(String(input), `${workerBaseUrl}/png`)
      assert.equal(init?.method, 'POST')
      const body = init?.body
      assert.ok(body instanceof FormData)
      const source = body.get('source')
      assert.ok(source instanceof Blob)
      const posted = Buffer.from(await source.arrayBuffer())
      calls.push(posted)
      return new Response(png, { status: 200, headers: { 'content-type': pngMediaType } })
    },
  })
  try {
    const response = await fixture.app.request(graphCommands.storeImage.path, {
      method: graphCommands.storeImage.method,
      body: jpeg,
    })
    assert.equal(response.status, 200)
    const stored = (await response.json()) as { sha256: string; mediaType: string; byteLength: number }
    assert.equal(calls.length, 1)
    assert.deepEqual(calls[0], jpeg)
    assert.equal(stored.sha256, sha256(png))
    assert.notEqual(stored.sha256, sha256(jpeg))
    assert.equal(stored.mediaType, pngMediaType)
    assert.equal(stored.byteLength, png.length)
    const read = await fixture.app.request(`/blobs/${stored.sha256}`)
    assert.equal(read.status, 200)
    assert.deepEqual(Buffer.from(await read.arrayBuffer()), png)
    const listed = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: unknown[] }
    assert.deepEqual(listed.exemplars, [])

    const plain = pngBytes('plain')
    const kept = await fixture.app.request(graphCommands.storeImage.path, {
      method: graphCommands.storeImage.method,
      body: plain,
    })
    assert.equal(kept.status, 200)
    assert.equal(calls.length, 1)
    const keptBody = (await kept.json()) as { sha256: string }
    assert.equal(keptBody.sha256, sha256(plain))
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('a JPEG is refused when it cannot be converted to PNG', async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00])
  let called = false
  const missingWorker = openBlobApp({
    workerBaseUrl: '',
    fetchImpl: async () => {
      called = true
      throw new Error('fetch should not run')
    },
  })
  try {
    const response = await missingWorker.app.request(graphCommands.storeImage.path, {
      method: graphCommands.storeImage.method,
      body: jpeg,
    })
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), {
      error: { code: 'invalid-blob', message: 'The image file could not be converted to PNG.' },
    })
    assert.equal(called, false)
    assert.deepEqual(blobNames(missingWorker.dataDir), [])
  } finally {
    rmSync(missingWorker.dataDir, { recursive: true, force: true })
  }

  const failed = openBlobApp({
    workerBaseUrl: 'http://127.0.0.1:9090',
    fetchImpl: async () => new Response('no', { status: 400, headers: { 'content-type': 'text/plain' } }),
  })
  try {
    const response = await failed.app.request(graphCommands.storeImage.path, {
      method: graphCommands.storeImage.method,
      body: jpeg,
    })
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), {
      error: { code: 'invalid-blob', message: 'The image file could not be converted to PNG.' },
    })
    assert.deepEqual(blobNames(failed.dataDir), [])
  } finally {
    rmSync(failed.dataDir, { recursive: true, force: true })
  }
})

test('a bible version stores one file and a new lowercase id', async () => {
  const fixture = openBlobApp()
  try {
    const columns = fixture.db.prepare('PRAGMA table_info(bible_versions)').all() as { name: string }[]
    assert.deepEqual(
      columns.map((column) => column.name),
      ['id', 'label', 'sha256'],
    )
    const response = await postBible(fixture.app, { label: '  Lore  ', text: 'é', sha256: '0'.repeat(64), hash: 'ab' })
    assert.equal(response.status, 200)
    const saved = (await response.json()) as BibleVersion
    assert.match(saved.id, uuid)
    assert.equal(saved.label, '  Lore  ')
    assert.equal(saved.sha256, sha256(Buffer.from('é', 'utf8')))
    assert.notEqual(saved.sha256, '0'.repeat(64))
    assert.deepEqual(blobNames(fixture.dataDir), [saved.sha256])
    const rows = fixture.db.prepare('SELECT id, label, sha256 FROM bible_versions').all()
    assert.deepEqual(rows, [saved])
    const read = await fixture.app.request(`/blobs/${saved.sha256}`)
    assert.equal(read.status, 200)
    assert.equal(read.headers.get('content-type'), textMediaType)
    assert.deepEqual(Buffer.from(await read.arrayBuffer()), Buffer.from('é', 'utf8'))

    const empty = await postBible(fixture.app, { label: 'Empty', text: '' })
    assert.equal(empty.status, 200)
    const blank = (await empty.json()) as BibleVersion
    assert.equal(blank.sha256, sha256(Buffer.alloc(0)))
    assert.equal(blobNames(fixture.dataDir).length, 2)
    const listed = (await (await fixture.app.request('/bible-versions')).json()) as { versions: BibleVersion[] }
    assert.deepEqual(
      listed.versions.map((version) => version.id),
      [blank.id, saved.id],
    )
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('the same bible text with a new label adds no second file', async () => {
  const fixture = openBlobApp()
  try {
    const first = (await (await postBible(fixture.app, { label: 'One', text: 'same' })).json()) as BibleVersion
    const second = (await (
      await postBible(fixture.app, { label: 'Two', text: 'same', sha256: 'f'.repeat(64) })
    ).json()) as BibleVersion
    assert.notEqual(first.id, second.id)
    assert.match(second.id, uuid)
    assert.equal(first.sha256, second.sha256)
    assert.notEqual(second.sha256, 'f'.repeat(64))
    assert.deepEqual(blobNames(fixture.dataDir), [first.sha256])
    const rows = fixture.db.prepare('SELECT id FROM bible_versions').all()
    assert.equal(rows.length, 2)
    const listed = (await (await fixture.app.request('/bible-versions')).json()) as { versions: BibleVersion[] }
    assert.deepEqual(
      listed.versions.map((version) => version.id),
      [second.id, first.id],
    )
    const exemplars = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(exemplars.exemplars, [])
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('a bad bible writes nothing and leaves blobs unchanged', async () => {
  const fresh = openBlobApp()
  try {
    const cases: { body?: unknown; raw?: Buffer }[] = [
      { raw: Buffer.from('not-json') },
      { raw: Buffer.from('89504e470d0a1a0a', 'hex') },
      { body: { label: '', text: 'Hello' } },
      { body: { label: '   ', text: 'Hello' } },
      { body: { label: '\n\t', text: 'Hello' } },
      { body: { label: 'Lore', text: 1 } },
      { body: { label: 'Lore' } },
      { body: { text: 'Hello' } },
      { body: null },
      { body: ['Lore'] },
      { body: { label: 'Lore', text: 'Hello', pin: true } },
    ]
    for (const item of cases) {
      const response = await fresh.app.request('/bible-versions', {
        method: 'POST',
        headers: item.raw ? undefined : { 'Content-Type': 'application/json' },
        body: item.raw ?? JSON.stringify(item.body),
      })
      assert.equal(response.status, 400, JSON.stringify(item.body ?? 'raw'))
      assert.deepEqual(await response.json(), {
        error: { code: 'invalid-blob', message: 'That cannot be stored.' },
      })
      assert.equal(existsSync(join(fresh.dataDir, 'blobs')), false)
    }
  } finally {
    rmSync(fresh.dataDir, { recursive: true, force: true })
  }

  const kept = openBlobApp()
  try {
    const stored = (await (await postBible(kept.app, { label: 'Lore', text: 'Hello' })).json()) as BibleVersion
    const before = blobNames(kept.dataDir)
    const response = await postBible(kept.app, { label: '  ', text: 'Other' })
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: { code: 'invalid-blob', message: 'That cannot be stored.' } })
    assert.deepEqual(blobNames(kept.dataDir), before)
    const rows = kept.db.prepare('SELECT id, label, sha256 FROM bible_versions').all()
    assert.deepEqual(rows, [stored])
  } finally {
    rmSync(kept.dataDir, { recursive: true, force: true })
  }
})

test('an exemplar is listed once in first-stored order', async () => {
  const fixture = openBlobApp()
  try {
    const columns = fixture.db.prepare('PRAGMA table_info(exemplars)').all() as { name: string }[]
    assert.deepEqual(
      columns.map((column) => column.name),
      ['sha256', 'media_type', 'byte_length'],
    )
    const first = Buffer.from('first letter')
    const image = pngBytes('pixel')
    let third = Buffer.from('later letter')
    for (let i = 0; i < 40; i += 1) {
      third = Buffer.from(`later letter ${i}`)
      const digests = [sha256(first), sha256(image), sha256(third)]
      if (digests.join() !== [...digests].sort().join()) break
    }
    const payloads = [first, image, third]
    const digests = payloads.map((bytes) => sha256(bytes))
    assert.notEqual(digests.join(), [...digests].sort().join())
    const stored: ExemplarRef[] = []
    for (const bytes of payloads) {
      const response = await postExemplar(fixture.app, bytes, { 'Content-Type': 'text/plain' })
      assert.equal(response.status, 200)
      stored.push((await response.json()) as ExemplarRef)
    }
    assert.deepEqual(
      stored.map((item) => item.mediaType),
      [textMediaType, pngMediaType, textMediaType],
    )
    assert.deepEqual(
      stored.map((item) => item.byteLength),
      payloads.map((bytes) => bytes.length),
    )
    assert.deepEqual(
      stored.map((item) => item.sha256),
      digests,
    )
    const listed = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(listed.exemplars, stored)
    assert.deepEqual(blobNames(fixture.dataDir), [...digests].sort())
    const imageRead = await fixture.app.request(`/blobs/${stored[1]?.sha256}`)
    assert.equal(imageRead.headers.get('content-type'), pngMediaType)
    assert.deepEqual(Buffer.from(await imageRead.arrayBuffer()), image)
    const versions = (await (await fixture.app.request('/bible-versions')).json()) as { versions: BibleVersion[] }
    assert.deepEqual(versions.versions, [])
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('the same exemplar bytes add no second file or row', async () => {
  const fixture = openBlobApp()
  try {
    const text = Buffer.from('Hold the tone.', 'utf8')
    const image = pngBytes('same')
    const firstText = (await (await postExemplar(fixture.app, text)).json()) as ExemplarRef
    const secondText = (await (await postExemplar(fixture.app, text)).json()) as ExemplarRef
    const firstImage = (await (await postExemplar(fixture.app, image)).json()) as ExemplarRef
    const secondImage = (await (await postExemplar(fixture.app, image)).json()) as ExemplarRef
    assert.deepEqual(secondText, firstText)
    assert.deepEqual(secondImage, firstImage)
    assert.deepEqual(blobNames(fixture.dataDir), [firstText.sha256, firstImage.sha256].sort())
    const rows = fixture.db.prepare('SELECT sha256 FROM exemplars ORDER BY rowid').all() as { sha256: string }[]
    assert.deepEqual(
      rows.map((row) => row.sha256),
      [firstText.sha256, firstImage.sha256],
    )
    const bible = await postBible(fixture.app, { label: 'Letter', text: 'Hold the tone.' })
    assert.equal(bible.status, 200)
    assert.deepEqual(blobNames(fixture.dataDir), [firstText.sha256, firstImage.sha256].sort())
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('deleting an exemplar removes its row and file', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-blobs-'))
  const db = new Database(':memory:')
  const cache = createCacheStore(db)
  const app = createApp({
    store: createGraphStore(db),
    origin,
    registry: loadPacks(),
    blobs: createBlobStore(db, dataDir),
    cache,
  })
  try {
    const text = Buffer.from('Hold the tone.', 'utf8')
    const stored = (await (await postExemplar(app, text)).json()) as ExemplarRef
    cache.put('cited', {
      kind: 'generator',
      refs: [
        {
          sha256: stored.sha256,
          mediaType: textMediaType,
          byteLength: text.length,
          meta: { kind: 'lore', canonChecked: 'no' },
        },
      ],
    })
    cache.put('other', {
      kind: 'generator',
      refs: [
        {
          sha256: 'ab'.repeat(32),
          mediaType: textMediaType,
          byteLength: 1,
          meta: { kind: 'lore', canonChecked: 'no' },
        },
      ],
    })
    const deleted = await app.request(exemplarPath(stored.sha256), { method: graphCommands.deleteExemplar.method })
    assert.equal(deleted.status, 200)
    assert.deepEqual(deleteArtifactResultSchema.parse(await deleted.json()), { ok: true })
    const listed = (await (await app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(listed.exemplars, [])
    assert.equal(existsSync(join(dataDir, 'blobs', stored.sha256)), false)
    assert.equal(cache.get('cited'), null)
    assert.ok(cache.get('other'))
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('removing an exemplar whose file is already gone deletes the row', async () => {
  const fixture = openBlobApp()
  try {
    const text = Buffer.from('Hold the tone.', 'utf8')
    const stored = (await (await postExemplar(fixture.app, text)).json()) as ExemplarRef
    unlinkSync(join(fixture.dataDir, 'blobs', stored.sha256))
    const still = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(still.exemplars, [stored])
    const deleted = await fixture.app.request(exemplarPath(stored.sha256), {
      method: graphCommands.deleteExemplar.method,
    })
    assert.equal(deleted.status, 200)
    assert.deepEqual(deleteArtifactResultSchema.parse(await deleted.json()), { ok: true })
    const listed = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(listed.exemplars, [])
    assert.equal(existsSync(join(fixture.dataDir, 'blobs', stored.sha256)), false)
    const again = await fixture.app.request(exemplarPath(stored.sha256), {
      method: graphCommands.deleteExemplar.method,
    })
    assert.equal(again.status, 200)
    assert.deepEqual(deleteArtifactResultSchema.parse(await again.json()), { ok: true })
    const bad = await fixture.app.request(exemplarPath('short'), { method: graphCommands.deleteExemplar.method })
    assert.equal(bad.status, 200)
    assert.deepEqual(deleteArtifactResultSchema.parse(await bad.json()), { ok: true })
    const after = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(after.exemplars, [])
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('removing an exemplar unlinks a file that a bible version still names', async () => {
  const fixture = openBlobApp()
  try {
    const text = 'shared canon'
    const bible = (await (await postBible(fixture.app, { label: 'Lore', text })).json()) as BibleVersion
    const stored = (await (await postExemplar(fixture.app, Buffer.from(text, 'utf8'))).json()) as ExemplarRef
    assert.equal(stored.sha256, bible.sha256)
    const deleted = await fixture.app.request(exemplarPath(stored.sha256), {
      method: graphCommands.deleteExemplar.method,
    })
    assert.equal(deleted.status, 200)
    assert.deepEqual(deleteArtifactResultSchema.parse(await deleted.json()), { ok: true })
    const listed = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(listed.exemplars, [])
    assert.equal(existsSync(join(fixture.dataDir, 'blobs', stored.sha256)), false)
    const versions = (await (await fixture.app.request('/bible-versions')).json()) as { versions: BibleVersion[] }
    assert.deepEqual(versions.versions, [bible])
    const reread = await fixture.app.request(blobPath(bible.sha256))
    assert.equal(reread.status, 400)
    const mismatch = (await reread.json()) as { error: { code: string; message: string } }
    assert.equal(mismatch.error.code, errorCodes.checksumMismatch)
    assert.equal(mismatch.error.message, 'Checksum did not match.')
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('artifact delete of an exemplar file leaves the exemplar row', async () => {
  const fixture = openBlobApp()
  try {
    const text = Buffer.from('Hold the tone.', 'utf8')
    const stored = (await (await postExemplar(fixture.app, text)).json()) as ExemplarRef
    const deleted = await fixture.app.request(blobPath(stored.sha256), { method: graphCommands.deleteArtifact.method })
    assert.equal(deleted.status, 200)
    assert.deepEqual(deleteArtifactResultSchema.parse(await deleted.json()), { ok: true })
    assert.equal(existsSync(join(fixture.dataDir, 'blobs', stored.sha256)), false)
    const listed = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(listed.exemplars, [stored])
    const reread = await fixture.app.request(blobPath(stored.sha256))
    assert.equal(reread.status, 400)
    const mismatch = (await reread.json()) as { error: { code: string; message: string } }
    assert.equal(mismatch.error.code, errorCodes.checksumMismatch)
    assert.equal(mismatch.error.message, 'Checksum did not match.')
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('bytes that are not text or a png are not stored', async () => {
  const fixture = openBlobApp()
  try {
    const kept = Buffer.from('kept', 'utf8')
    const stored = (await (await postExemplar(fixture.app, kept)).json()) as ExemplarRef
    const cases = [Buffer.from([0xff, 0xfe, 0xfd]), Buffer.from('89504e470d0a1a', 'hex')]
    for (const bytes of cases) {
      const response = await postExemplar(fixture.app, bytes)
      assert.equal(response.status, 400)
      assert.deepEqual(await response.json(), { error: { code: 'invalid-blob', message: 'That cannot be stored.' } })
      assert.deepEqual(blobNames(fixture.dataDir), [stored.sha256])
      const rows = fixture.db.prepare('SELECT sha256 FROM exemplars').all() as { sha256: string }[]
      assert.deepEqual(rows, [{ sha256: stored.sha256 }])
    }
    const listed = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.deepEqual(listed.exemplars, [stored])
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('a missing blob or a bad hash says the checksum did not match', async () => {
  const fixture = openBlobApp()
  try {
    const text = Buffer.from('Hold the tone.', 'utf8')
    const stored = (await (await postExemplar(fixture.app, text)).json()) as ExemplarRef
    unlinkSync(join(fixture.dataDir, 'blobs', stored.sha256))
    const missing = await fixture.app.request(`/blobs/${stored.sha256}`)
    const missingBody = await missing.text()
    assert.equal(missing.status, 400)
    assert.equal(missingBody.includes('Hold the tone.'), false)
    assert.deepEqual(JSON.parse(missingBody), {
      error: { code: 'checksum-mismatch', message: 'Checksum did not match.' },
    })

    writeFileSync(join(fixture.dataDir, 'blobs', stored.sha256), Buffer.from('tampered'))
    const mismatch = await fixture.app.request(`/blobs/${stored.sha256}`)
    const mismatchBody = await mismatch.text()
    assert.equal(mismatch.status, 400)
    assert.equal(mismatchBody.includes('Hold the tone.'), false)
    assert.equal(mismatchBody.includes('tampered'), false)
    assert.deepEqual(JSON.parse(mismatchBody), {
      error: { code: 'checksum-mismatch', message: 'Checksum did not match.' },
    })

    for (const path of [`/blobs/${'a'.repeat(64)}`, `/blobs/${'g'.repeat(64)}`, '/blobs/short']) {
      const response = await fixture.app.request(path)
      const body = await response.text()
      assert.equal(response.status, 400, path)
      assert.equal(body.includes('Hold the tone.'), false)
      assert.deepEqual(JSON.parse(body), {
        error: { code: 'checksum-mismatch', message: 'Checksum did not match.' },
      })
    }
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('a saved graph has no pin and no exemplar list', async () => {
  const fixture = openBlobApp()
  try {
    const version = (await (await postBible(fixture.app, { label: 'Lore', text: 'Hello' })).json()) as BibleVersion
    const exemplar = (await (await postExemplar(fixture.app, Buffer.from('Hello', 'utf8'))).json()) as ExemplarRef
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, name: 'Letter', nodes: [], edges: [] })
    ).json()) as GraphDocument
    assert.deepEqual(Object.keys(saved).sort(), ['edges', 'id', 'name', 'nodes', 'schemaVersion'])
    assert.equal(JSON.stringify(saved).includes(version.id), false)
    assert.equal(JSON.stringify(saved).includes(exemplar.sha256), false)
    const opened = (await (await fixture.app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.deepEqual(opened, saved)
    const refused = await post(fixture.app, {
      ...saved,
      pinnedBible: version.id,
      exemplars: [exemplar.sha256],
    })
    assert.equal(refused.status, 400)
    const still = (await (await fixture.app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.deepEqual(still, saved)
  } finally {
    rmSync(fixture.dataDir, { recursive: true, force: true })
  }
})

test('a failed bible or exemplar list is not an empty list', async () => {
  const blobs: BlobStore = {
    storeBible() {
      throw new Error('no')
    },
    listBible() {
      throw new Error('disk')
    },
    deleteBible() {
      throw new Error('no')
    },
    storeExemplar() {
      throw new Error('no')
    },
    listExemplars() {
      throw new Error('disk')
    },
    read() {
      throw new Error('no')
    },
    delete() {
      throw new Error('no')
    },
    removeExemplar() {
      throw new Error('no')
    },
    bible() {
      throw new Error('no')
    },
    exemplar() {
      throw new Error('no')
    },
    writeText() {
      throw new Error('no')
    },
    writeBytes() {
      throw new Error('no')
    },
    storeImage() {
      throw new Error('no')
    },
  }
  const app = createApp({
    store: createGraphStore(new Database(':memory:')),
    origin,
    registry: createRegistry(),
    blobs,
  })
  for (const path of ['/bible-versions', '/exemplars']) {
    const response = await app.request(path)
    const payload = await response.json()
    assert.equal(response.status, 500, path)
    assert.equal(Array.isArray(payload), false)
    assert.deepEqual(payload, { error: { code: 'list-failed', message: "Couldn't read the list." } })
  }
})

test('a fresh directory stores one file per byte string and the saved graph has no pin', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-pin-'))
  const running = await start({ dataDir, port: 0 })
  try {
    assert.deepEqual(readdirSync(dataDir), ['runner.sqlite'])
    const base = `http://${running.bind}:${running.port}`
    const refused = await fetch(`${base}/bible-versions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: '   ', text: 'Hello' }),
    })
    assert.equal(refused.status, 400)
    assert.deepEqual(await refused.json(), { error: { code: 'invalid-blob', message: 'That cannot be stored.' } })
    assert.deepEqual(readdirSync(dataDir), ['runner.sqlite'])

    const bible = await fetch(`${base}/bible-versions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Lore', text: 'Hello', sha256: '0'.repeat(64) }),
    })
    assert.equal(bible.status, 200)
    const version = (await bible.json()) as BibleVersion
    assert.match(version.id, uuid)
    assert.equal(version.sha256, sha256(Buffer.from('Hello', 'utf8')))
    assert.notEqual(version.sha256, '0'.repeat(64))

    const same = await fetch(`${base}/exemplars`, { method: 'POST', body: Buffer.from('Hello', 'utf8') })
    assert.equal(same.status, 200)
    const letter = await fetch(`${base}/exemplars`, { method: 'POST', body: Buffer.from('letter', 'utf8') })
    assert.equal(letter.status, 200)
    const letterRef = (await letter.json()) as ExemplarRef
    assert.deepEqual(readdirSync(dataDir).sort(), ['blobs', 'runner.sqlite'])
    assert.deepEqual(readdirSync(join(dataDir, 'blobs')).sort(), [version.sha256, letterRef.sha256].sort())

    const saved = await fetch(`${base}/graphs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schemaVersion: 1, nodes: [], edges: [] }),
    })
    assert.equal(saved.status, 200)
    const document = (await saved.json()) as GraphDocument
    assert.deepEqual(Object.keys(document).sort(), ['edges', 'id', 'name', 'nodes', 'schemaVersion'])
    assert.equal(JSON.stringify(document).includes(version.id), false)
    assert.equal(JSON.stringify(document).includes(version.sha256), false)
    assert.equal(JSON.stringify(document).includes(letterRef.sha256), false)
  } finally {
    await running.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('pack code does not write blobs', () => {
  for (const file of sourceFiles(join(root, 'packages/pack-game/src'))) {
    const source = readFileSync(file, 'utf8')
    assert.equal(source.includes('blobs'), false, file)
    assert.equal(source.includes('node:fs'), false, file)
    assert.equal(source.includes('credential'), false, file)
    assert.equal(source.includes('openrouter'), false, file)
    assert.equal(source.includes('tier_routes'), false, file)
  }
})

function tierApp() {
  const db = new Database(':memory:')
  const registry = createRegistry()
  registry.register(definition('note'))
  const app = createApp({
    store: createGraphStore(db),
    origin,
    registry,
    tierRoutes: createTierRouteStore(db),
  })
  return { db, app }
}

function postCommand(app: ReturnType<typeof createApp>, path: string, body?: unknown) {
  return app.request(path, {
    method: 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

function routeRows(db: Database.Database): {
  tier: string
  mode: string
  target: string
  concurrency: number | null
  model: string | null
  imageEndpoint: string | null
}[] {
  return db
    .prepare('SELECT tier, mode, target, concurrency, model, imageEndpoint FROM tier_routes ORDER BY tier')
    .all() as {
    tier: string
    mode: string
    target: string
    concurrency: number | null
    model: string | null
    imageEndpoint: string | null
  }[]
}

function storedSecret(db: Database.Database): string | null {
  const row = db.prepare('SELECT id, secret FROM openrouter_credential').get() as { id: number; secret: string } | undefined
  if (!row) return null
  assert.equal(row.id, 1)
  return row.secret
}

test('a local route replaces that tier and an omitted limit is 1', async () => {
  const { app, db } = tierApp()
  const first = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'text',
    mode: 'local',
    target: 'http://127.0.0.1:11434/v1',
  })
  assert.equal(first.status, 200)
  assert.deepEqual(await first.json(), {
    tier: 'text',
    mode: 'local',
    target: 'http://127.0.0.1:11434/v1',
    concurrency: 1,
    model: 'local',
    imageEndpoint: null,
  })
  const replaced = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'text',
    mode: 'local',
    target: 'HTTP://LocalHost:11434/v1',
    concurrency: 2,
  })
  assert.equal(replaced.status, 200)
  assert.deepEqual(await replaced.json(), {
    tier: 'text',
    mode: 'local',
    target: 'HTTP://LocalHost:11434/v1',
    concurrency: 2,
    model: 'local',
    imageEndpoint: null,
  })
  const bareHost = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'image',
    mode: 'local',
    target: 'http://127.0.0.1',
  })
  assert.equal(bareHost.status, 200)
  const secure = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'vision',
    mode: 'local',
    target: 'https://127.0.0.1:11434/v1',
  })
  assert.equal(secure.status, 200)
  assert.deepEqual(await secure.json(), {
    tier: 'vision',
    mode: 'local',
    target: 'https://127.0.0.1:11434/v1',
    concurrency: 1,
    model: 'local',
    imageEndpoint: null,
  })
  assert.deepEqual(routeRows(db), [
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1', concurrency: 1, model: 'local', imageEndpoint: 'images' },
    { tier: 'text', mode: 'local', target: 'HTTP://LocalHost:11434/v1', concurrency: 2, model: 'local', imageEndpoint: null },
    { tier: 'vision', mode: 'local', target: 'https://127.0.0.1:11434/v1', concurrency: 1, model: 'local', imageEndpoint: null },
  ])
})

test('an openrouter route stores no concurrency', async () => {
  const { app, db } = tierApp()
  const absent = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'vision',
    mode: 'openrouter',
    target: '  author/model  ',
  })
  assert.equal(absent.status, 200)
  assert.deepEqual(await absent.json(), {
    tier: 'vision',
    mode: 'openrouter',
    target: 'author/model',
    concurrency: null,
    model: null,
    imageEndpoint: null,
  })
  const present = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'vision',
    mode: 'openrouter',
    target: 'author/model',
    concurrency: 4,
  })
  assert.equal(present.status, 200)
  assert.deepEqual(await present.json(), {
    tier: 'vision',
    mode: 'openrouter',
    target: 'author/model',
    concurrency: null,
    model: null,
    imageEndpoint: null,
  })
  assert.equal(
    (
      await postCommand(app, graphCommands.setTierRoute.path, {
        tier: 'text',
        mode: 'local',
        target: 'http://127.0.0.1:9/v1',
        concurrency: 2,
      })
    ).status,
    200,
  )
  const replaced = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'text',
    mode: 'openrouter',
    target: 'author/model',
  })
  assert.equal(replaced.status, 200)
  assert.deepEqual(await replaced.json(), {
    tier: 'text',
    mode: 'openrouter',
    target: 'author/model',
    concurrency: null,
    model: null,
    imageEndpoint: null,
  })
  assert.deepEqual(routeRows(db), [
    { tier: 'text', mode: 'openrouter', target: 'author/model', concurrency: null, model: null, imageEndpoint: null },
    { tier: 'vision', mode: 'openrouter', target: 'author/model', concurrency: null, model: null, imageEndpoint: null },
  ])
})

test('a bad route writes nothing', async () => {
  const { app, db } = tierApp()
  const kept = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'text',
    mode: 'local',
    target: 'http://127.0.0.1:11434/v1',
  })
  assert.equal(kept.status, 200)
  const before = routeRows(db)
  const bodies = [
    { tier: 'audio', mode: 'local', target: 'http://127.0.0.1:9/v1' },
    { tier: 'text', mode: 'local', target: '/v1' },
    { tier: 'text', mode: 'local', target: 'http://user:pass@127.0.0.1/v1' },
    { tier: 'text', mode: 'local', target: 'http://@127.0.0.1/' },
    { tier: 'vision', mode: 'openrouter', target: '   ' },
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: null },
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: 0 },
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: 1.5 },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:9/v1', budget: 3 },
  ]
  for (const body of bodies) {
    const response = await postCommand(app, graphCommands.setTierRoute.path, body)
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: { code: 'invalid-route', message: 'That route cannot be stored.' } })
  }
  assert.deepEqual(routeRows(db), before)
})

test('a route read never returns the secret, and clear leaves the routes', async () => {
  const { app, db } = tierApp()
  const lines: string[] = []
  const methods = ['log', 'info', 'debug', 'warn', 'error'] as const
  const originals = methods.map((method) => console[method])
  for (const method of methods) {
    console[method] = ((...args: unknown[]) => {
      lines.push(args.map((item) => String(item)).join(' '))
    }) as typeof console.log
  }
  try {
    assert.equal((await postCommand(app, graphCommands.setOpenRouterCredential.path, { secret: '   ' })).status, 400)
    assert.deepEqual(await (await postCommand(app, graphCommands.setOpenRouterCredential.path, { secret: '' })).json(), {
      error: { code: 'invalid-credential', message: 'That credential cannot be stored.' },
    })
    assert.equal(storedSecret(db), null)
    const route = await postCommand(app, graphCommands.setTierRoute.path, {
      tier: 'text',
      mode: 'local',
      target: 'http://127.0.0.1:11434/v1',
    })
    assert.equal(route.status, 200)
    const stored = await postCommand(app, graphCommands.setOpenRouterCredential.path, { secret: '  sk-route-secret  ' })
    const storedText = await stored.text()
    assert.equal(stored.status, 200)
    assert.equal(storedText.includes('sk-route-secret'), false)
    assert.deepEqual(JSON.parse(storedText), { credentialPresent: true })
    assert.equal(storedSecret(db), 'sk-route-secret')
    const empty = await postCommand(app, graphCommands.setOpenRouterCredential.path, { secret: '   ' })
    assert.equal(empty.status, 400)
    assert.equal(storedSecret(db), 'sk-route-secret')
    const listed = await app.request(graphCommands.listTierRoutes.path)
    const listedText = await listed.text()
    assert.equal(listed.status, 200)
    assert.equal(listedText.includes('sk-route-secret'), false)
    assert.equal(listedText.includes('"secret"'), false)
    assert.deepEqual(JSON.parse(listedText), {
      routes: [{ tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1', concurrency: 1, model: 'local', imageEndpoint: null }],
      credentialPresent: true,
    })
    const cleared = await postCommand(app, graphCommands.clearOpenRouterCredential.path)
    assert.equal(cleared.status, 200)
    assert.deepEqual(await cleared.json(), { credentialPresent: false })
    assert.equal(storedSecret(db), null)
    const again = await postCommand(app, graphCommands.clearOpenRouterCredential.path)
    assert.equal(again.status, 200)
    const after = await (await app.request(graphCommands.listTierRoutes.path)).json()
    assert.deepEqual(after, {
      routes: [{ tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1', concurrency: 1, model: 'local', imageEndpoint: null }],
      credentialPresent: false,
    })
    assert.equal(lines.some((line) => line.includes('sk-route-secret')), false)
  } finally {
    methods.forEach((method, index) => {
      console[method] = originals[index] as typeof console.log
    })
  }
})

test('saving a graph omits the route and does not call fetch', async () => {
  const { app, db } = tierApp()
  const calls: string[] = []
  const original = globalThis.fetch
  globalThis.fetch = ((input: unknown) => {
    calls.push(String(input))
    return Promise.reject(new Error('fetch should not run'))
  }) as typeof fetch
  try {
    assert.equal(
      (
        await postCommand(app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await postCommand(app, graphCommands.setTierRoute.path, {
          tier: 'vision',
          mode: 'openrouter',
          target: 'author/model',
        })
      ).status,
      200,
    )
    assert.equal((await postCommand(app, graphCommands.setOpenRouterCredential.path, { secret: 'sk-route-secret' })).status, 200)
    const saved = await post(app, { schemaVersion: 1, nodes: [], edges: [] })
    assert.equal(saved.status, 200)
    const document = (await saved.json()) as GraphDocument
    assert.deepEqual(Object.keys(document).sort(), ['edges', 'id', 'name', 'nodes', 'schemaVersion'])
    const raw = JSON.stringify(document)
    assert.equal(raw.includes('11434'), false)
    assert.equal(raw.includes('author/model'), false)
    assert.equal(raw.includes('sk-route-secret'), false)
    assert.equal(raw.includes('tier'), false)
    assert.equal(raw.includes('credential'), false)
    const stored = db.prepare('SELECT document FROM graphs').get() as { document: string }
    assert.equal(stored.document.includes('11434'), false)
    assert.equal(stored.document.includes('author/model'), false)
    assert.equal(stored.document.includes('sk-route-secret'), false)
    assert.deepEqual(calls, [])
  } finally {
    globalThis.fetch = original
  }
})

test('a fresh directory keeps the route and secret in runner.sqlite', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-routes-'))
  const running = await start({ dataDir, port: 0 })
  const calls: string[] = []
  const original = globalThis.fetch
  const base = `http://${running.bind}:${running.port}`
  let closed = false
  globalThis.fetch = (async (input: Parameters<typeof original>[0], init?: Parameters<typeof original>[1]) => {
    const url = String(input)
    if (url.startsWith(base)) return original(input, init)
    calls.push(url)
    throw new Error(`fetch should not run ${url}`)
  }) as typeof fetch
  try {
    assert.deepEqual(readdirSync(dataDir), ['runner.sqlite'])
    const local = await fetch(`${base}${graphCommands.setTierRoute.path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1' }),
    })
    assert.equal(local.status, 200)
    const secret = await fetch(`${base}${graphCommands.setOpenRouterCredential.path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: 'sk-route-secret' }),
    })
    const secretText = await secret.text()
    assert.equal(secret.status, 200)
    assert.equal(secretText.includes('sk-route-secret'), false)
    const listed = await fetch(`${base}${graphCommands.listTierRoutes.path}`)
    const listedText = await listed.text()
    assert.equal(listed.status, 200)
    assert.equal(listedText.includes('sk-route-secret'), false)
    assert.equal(listedText.includes('"secret"'), false)
    const saved = await fetch(`${base}/graphs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schemaVersion: 1, nodes: [], edges: [] }),
    })
    assert.equal(saved.status, 200)
    const document = (await saved.json()) as GraphDocument
    assert.deepEqual(Object.keys(document).sort(), ['edges', 'id', 'name', 'nodes', 'schemaVersion'])
    const raw = JSON.stringify(document)
    assert.equal(raw.includes('11434'), false)
    assert.equal(raw.includes('sk-route-secret'), false)
    assert.equal(raw.includes('tier'), false)
    assert.deepEqual(calls, [])
    assert.deepEqual(readdirSync(dataDir), ['runner.sqlite'])
    await running.close()
    closed = true
    const db = new Database(join(dataDir, 'runner.sqlite'), { readonly: true })
    try {
      assert.deepEqual(routeRows(db), [
        { tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1', concurrency: 1, model: 'local', imageEndpoint: null },
      ])
      assert.equal(storedSecret(db), 'sk-route-secret')
    } finally {
      db.close()
    }
  } finally {
    globalThis.fetch = original
    if (!closed) await running.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

const runNodeA = '00000000-0000-4000-8000-0000000000a1'
const runNodeB = '00000000-0000-4000-8000-0000000000a2'
const runNodeC = '00000000-0000-4000-8000-0000000000a3'
const runCritic = '00000000-0000-4000-8000-0000000000c1'
const runItem = '00000000-0000-4000-8000-0000000000c2'

function runFixture(fetchImpl: typeof fetch, extraPack?: (registry: Registry) => void, workerBaseUrl = '') {
  const db = new Database(':memory:')
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-run-'))
  const runs = createRunStore(db)
  const store = createGraphStore(db)
  const blobs = createBlobStore(db, dataDir)
  const cache = createCacheStore(db)
  const app = createApp({
    store,
    origin,
    registry: loadPacks(extraPack),
    blobs,
    tierRoutes: createTierRouteStore(db),
    runs,
    cache,
    fetchImpl,
    workerBaseUrl,
  })
  return {
    db,
    app,
    dataDir,
    runs,
    store,
    blobs,
    cache,
    close() {
      rmSync(dataDir, { recursive: true, force: true })
    },
  }
}

function runNode(id: string, instruction: string, kind = 'lore') {
  return {
    id,
    typeId: 'game.text',
    position: { x: 0, y: 0 },
    config: { kind, instruction },
  }
}

function chatResponse(content: unknown, usage: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }], usage }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

type StatusFrame = {
  runId: string
  executionId: string
  graphNodeId: string
  status: string
  delta: null
  artifacts: {
    sha256: string
    mediaType: string
    byteLength: number
    meta: { kind: string; canonChecked: string }
  }[]
  tokenIn: number | null
  tokenOut: number | null
}

function eventsFrom(text: string): StatusFrame[] {
  return text
    .split('\n\n')
    .map((block) => block.trim())
    .filter((block) => block.length > 0)
    .map((block) => {
      const lines = block.split('\n')
      const eventAt = lines.findIndex((line) => line.startsWith('event:'))
      const dataAt = lines.findIndex((line) => line.startsWith('data:'))
      assert.ok(eventAt >= 0, block)
      assert.ok(dataAt > eventAt, block)
      assert.equal(lines[eventAt], 'event: status')
      return JSON.parse((lines[dataAt] ?? '').slice('data:'.length).trim()) as StatusFrame
    })
}

async function readEvents(response: Response) {
  return eventsFrom(await response.text())
}

async function waitUntil(check: () => boolean) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (check()) return
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  assert.equal(check(), true)
}

test('a missing run store refuses start and creates no run table', async () => {
  const { db, app } = runnerApp()
  const response = await postCommand(app, graphCommands.startRun.path, {
    graphId: '00000000-0000-4000-8000-0000000000aa',
    bibleVersionId: null,
    exemplarSha256s: [],
  })
  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { error: { code: 'not-found', message: 'Not found.' } })
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all() as { name: string }[]
  assert.equal(
    tables.some((table) => table.name === 'runs' || table.name === 'executions' || table.name === 'record_entries'),
    false,
  )
})

test('unknown pins and a critic gate mint no run', async () => {
  const calls: string[] = []
  const fixture = runFixture(async (input) => {
    calls.push(String(input))
    return chatResponse('no')
  })
  try {
    const missing = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: '00000000-0000-4000-8000-000000000099',
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    assert.equal(missing.status, 404)
    assert.equal(((await missing.json()) as { error: { code: string } }).error.code, 'not-found')
    const saved = (await (await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write')], edges: [] })).json()) as GraphDocument
    const bible = (await (await postBible(fixture.app, { label: 'Lore', text: 'BIBLE-DO-NOT-STORE' })).json()) as BibleVersion
    const badBible = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: '00000000-0000-4000-8000-000000000098',
      exemplarSha256s: [],
    })
    assert.equal(badBible.status, 404)
    const badExemplar = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: bible.id,
      exemplarSha256s: ['ab'.repeat(32)],
    })
    assert.equal(badExemplar.status, 404)
    const emptyCritic = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: runCritic,
            typeId: 'core.critic-text',
            position: { x: 0, y: 0 },
            config: { checklist: [], targetNodeId: '', bound: 0 },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const checklist = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: emptyCritic.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    assert.equal(checklist.status, 400)
    assert.deepEqual(await checklist.json(), {
      error: { code: 'checklist-missing', message: 'Checklist needs an item.', nodeId: runCritic },
    })
    const missingBound = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: runCritic,
            typeId: 'core.critic-text',
            position: { x: 0, y: 0 },
            config: { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: '' },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const bound = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: missingBound.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    assert.equal(bound.status, 400)
    assert.deepEqual(await bound.json(), {
      error: { code: 'bound-missing', message: 'Retry bound is missing.', nodeId: runCritic },
    })
    assert.equal(fixture.runs.count(), 0)
    assert.deepEqual(calls, [])
    const both = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: runNodeA,
            typeId: 'core.critic-text',
            position: { x: 0, y: 0 },
            config: { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: '', bound: 1 },
          },
          {
            id: runCritic,
            typeId: 'core.critic-text',
            position: { x: 1, y: 0 },
            config: { checklist: [], targetNodeId: '' },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const firstOffender = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: both.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    assert.deepEqual(await firstOffender.json(), {
      error: { code: 'checklist-missing', message: 'Checklist needs an item.', nodeId: runCritic },
    })
    assert.equal(fixture.runs.count(), 0)
  } finally {
    fixture.close()
  }
})

test('a saved text node runs locally, keeps the snapshot, and omits secrets from the record', async () => {
  const calls: { url: string; body: string; headers: string }[] = []
  const lines: string[] = []
  const methods = ['log', 'info', 'debug', 'warn', 'error'] as const
  const originals = methods.map((method) => console[method])
  for (const method of methods) {
    console[method] = ((...args: unknown[]) => {
      lines.push(args.map((item) => String(item)).join(' '))
    }) as typeof console.log
  }
  const fixture = runFixture(async (input, init) => {
    calls.push({ url: String(input), body: String(init?.body), headers: JSON.stringify(init?.headers) })
    return chatResponse('Dear board', { prompt_tokens: 3, completion_tokens: 5, cost: 4 })
  })
  try {
    const bible = (await (await postBible(fixture.app, { label: 'Lore', text: 'BIBLE-DO-NOT-STORE' })).json()) as BibleVersion
    const png = (await (await postExemplar(fixture.app, pngBytes('shot'))).json()) as ExemplarRef
    const alpha = (await (await postExemplar(fixture.app, Buffer.from('alpha exemplar', 'utf8'))).json()) as ExemplarRef
    const hashes = [png.sha256, alpha.sha256]
    const sorted = [...hashes].sort()
    const order = hashes[0] === sorted[0] ? [hashes[1] ?? '', hashes[0] ?? ''] : hashes
    assert.notDeepEqual(order, sorted)
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          model: '  llama  ',
          concurrency: 2,
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:9/v1',
          concurrency: 1,
        })
      ).status,
      200,
    )
    assert.equal((await postCommand(fixture.app, graphCommands.setOpenRouterCredential.path, { secret: 'sk-DO-NOT-LOG' })).status, 200)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          runNode(runNodeA, 'PROMPT-DO-NOT-STORE', 'corporate-letter'),
          {
            id: runCritic,
            typeId: 'core.critic-text',
            position: { x: 4, y: 4 },
            config: { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: '', bound: 0 },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: bible.id,
      exemplarSha256s: order,
    })
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    assert.match(runId, uuid)
    await waitUntil(() => fixture.runs.settled(runId))
    const events = await readEvents(await fixture.app.request(`/runs/${runId}/events`))
    const textEvents = events.filter((event) => event.graphNodeId === runNodeA)
    assert.deepEqual(textEvents.map((event) => event.status), ['queued', 'running', 'completed'])
    assert.equal(textEvents[0]?.delta, null)
    assert.deepEqual(textEvents[0]?.artifacts, [])
    assert.equal(textEvents[1]?.tokenIn, null)
    assert.equal(textEvents[1]?.tokenOut, null)
    assert.equal(textEvents[2]?.tokenIn, 3)
    assert.equal(textEvents[2]?.tokenOut, 5)
    const artifact = textEvents[2]?.artifacts[0]
    assert.ok(artifact)
    assert.equal(artifact.mediaType, textMediaType)
    assert.equal(artifact.meta.kind, 'corporate-letter')
    assert.equal(artifact.meta.canonChecked, 'yes')
    assert.equal(await (await fixture.app.request(`/blobs/${artifact.sha256}`)).text(), 'Dear board')
    const listed = (await (await fixture.app.request('/exemplars')).json()) as { exemplars: ExemplarRef[] }
    assert.equal(listed.exemplars.some((item) => item.sha256 === artifact.sha256), false)
    assert.equal(calls.length, 1)
    assert.equal(calls[0]?.url, 'http://127.0.0.1:11434/v1/chat/completions')
    assert.equal(calls[0]?.url.includes('openrouter.ai'), false)
    assert.equal(calls[0]?.headers.includes('Authorization'), false)
    assert.equal(calls[0]?.headers.includes('sk-DO-NOT-LOG'), false)
    const payload = JSON.parse(calls[0]?.body ?? '{}') as { model: string; messages: { content: string }[] }
    assert.equal(payload.model, 'llama')
    assert.equal(payload.messages[0]?.content, 'PROMPT-DO-NOT-STORE\n\nBIBLE-DO-NOT-STORE\n\nalpha exemplar')
    assert.equal(payload.messages[0]?.content.includes('shot'), false)
    assert.equal(payload.messages[0]?.content.includes(png.sha256), false)
    const records = fixture.runs.records(runId)
    assert.deepEqual(records.map((entry) => entry.kind), ['pin', 'node-started', 'model-call', 'node-finished'])
    assert.deepEqual(records.map((entry) => entry.seq), [1, 2, 3, 4])
    assert.equal(records[0]?.bibleVersionId, bible.id)
    assert.deepEqual(records[0]?.exemplarSha256s, order)
    assert.equal(records[0]?.executionId, null)
    assert.deepEqual(records[1]?.sha256s, [])
    assert.deepEqual(records[2]?.sha256s, [artifact.sha256])
    assert.equal(records[2]?.amount, '0')
    assert.equal(records[2]?.currency, null)
    assert.equal(records[2]?.mode, 'local')
    assert.equal(records[2]?.tier, 'text')
    assert.deepEqual(records[3]?.sha256s, [artifact.sha256])
    for (const entry of records) assert.match(entry.at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    assert.deepEqual(fixture.runs.records(runId), records)
    const rawRecords = JSON.stringify(records)
    for (const secret of ['PROMPT-DO-NOT-STORE', 'BIBLE-DO-NOT-STORE', 'alpha exemplar', 'sk-DO-NOT-LOG']) {
      assert.equal(rawRecords.includes(secret), false, secret)
      assert.equal(lines.some((line) => line.includes(secret)), false, secret)
    }
    const storedSnapshot = fixture.runs.snapshot(runId) as {
      routes: { tier: string; model: string | null; concurrency: number | null }[]
      criticBounds: { nodeId: string; bound: number }[]
    }
    const textRoute = storedSnapshot.routes.find((route) => route.tier === 'text')
    assert.equal(textRoute?.model, 'llama')
    assert.equal(textRoute?.concurrency, 2)
    assert.deepEqual(storedSnapshot.criticBounds, [{ nodeId: runCritic, bound: 0 }])
    const snapshot = JSON.stringify(storedSnapshot)
    assert.equal(snapshot.includes('PROMPT-DO-NOT-STORE'), true)
    assert.equal(snapshot.includes('BIBLE-DO-NOT-STORE'), false)
    assert.equal(snapshot.includes('sk-DO-NOT-LOG'), false)
    assert.ok(snapshot.indexOf(order[0] ?? '') < snapshot.indexOf(order[1] ?? ''))
    const executions = fixture.runs.executions(runId)
    assert.equal(executions.length, 2)
    assert.equal(executions.find((item) => item.graphNodeId === runCritic)?.status, 'idle')
    assert.equal(executions.every((item) => uuid.test(item.id)), true)
    const changed = await post(fixture.app, {
      ...saved,
      nodes: [runNode(runNodeA, 'LATER-INSTRUCTION', 'corporate-letter'), saved.nodes[1]],
    })
    assert.equal(changed.status, 200)
    assert.equal(JSON.stringify(fixture.runs.snapshot(runId)), snapshot)
  } finally {
    methods.forEach((method, index) => {
      console[method] = originals[index] as typeof console.log
    })
    fixture.close()
  }
})

test('local text waits on its own limit, and a connected node waits on the upstream ref', async () => {
  const pending: (() => void)[] = []
  const bodies: string[] = []
  const fixture = runFixture(async (_input, init) => {
    bodies.push(String(init?.body))
    await new Promise<void>((resolve) => pending.push(resolve))
    const index = bodies.length - 1
    return chatResponse(index === 0 ? 'UPSTREAM' : 'NEXT', { prompt_tokens: 1, completion_tokens: 1 })
  })
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1/',
          model: '   ',
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:9/v1',
          concurrency: 1,
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'one'), runNode(runNodeB, 'two')],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000e1',
            source: runNodeA,
            sourcePort: 'text',
            target: runNodeB,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => bodies.length === 1)
    assert.equal(JSON.parse(bodies[0] ?? '{}').model, 'local')
    assert.equal(bodies[0]?.includes('UPSTREAM'), false)
    const response = await fixture.app.request(`/runs/${runId}/events`)
    const reading = response.text()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(
      fixture.runs.events(runId).some((event) => event.status === 'completed'),
      false,
    )
    pending[0]?.()
    await waitUntil(() => bodies.length === 2)
    assert.equal(JSON.parse(bodies[1] ?? '{}').messages[0].content.includes('UPSTREAM'), true)
    pending[1]?.()
    await waitUntil(() => fixture.runs.settled(runId))
    const events = eventsFrom(await reading)
    assert.ok(events.some((event) => event.status === 'completed'))
    assert.deepEqual(
      events.filter((event) => event.graphNodeId === runNodeB).map((event) => event.status),
      ['queued', 'running', 'completed'],
    )
    assert.equal(
      events.find((event) => event.graphNodeId === runNodeA && event.status === 'completed')?.artifacts[0]?.meta.canonChecked,
      'no',
    )
  } finally {
    fixture.close()
  }
})

test('a failed upstream leaves the downstream queued and the sibling completed', async () => {
  const calls: string[] = []
  const live = runFixture(async (input) => {
    calls.push(String(input))
    if (calls.length === 1) return new Response(JSON.stringify({ choices: [{ message: { content: { bad: true } } }] }), { status: 200 })
    return chatResponse('kept')
  })
  try {
    assert.equal(
      (
        await postCommand(live.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 2,
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await postCommand(live.app, graphCommands.setTierRoute.path, {
          tier: 'vision',
          mode: 'local',
          target: 'http://127.0.0.1:9/v1',
          concurrency: 1,
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(live.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'bad'), runNode(runNodeB, 'sibling'), runNode(runNodeC, 'down')],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000e2',
            source: runNodeA,
            sourcePort: 'text',
            target: runNodeC,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await postCommand(live.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => live.runs.settled(runId))
    assert.equal(calls.length, 2)
    const events = await readEvents(await live.app.request(`/runs/${runId}/events`))
    assert.deepEqual(
      events.filter((event) => event.graphNodeId === runNodeA).map((event) => event.status),
      ['queued', 'running', 'failed'],
    )
    assert.deepEqual(
      events.filter((event) => event.graphNodeId === runNodeB).map((event) => event.status),
      ['queued', 'running', 'completed'],
    )
    assert.deepEqual(
      events.filter((event) => event.graphNodeId === runNodeC).map((event) => event.status),
      ['queued'],
    )
    assert.equal(events.find((event) => event.graphNodeId === runNodeA && event.status === 'failed')?.artifacts.length, 0)
    assert.equal(live.runs.executions(runId).find((item) => item.graphNodeId === runNodeC)?.status, 'queued')
    assert.equal(live.runs.executions(runId).find((item) => item.graphNodeId === runNodeB)?.status, 'completed')
  } finally {
    live.close()
  }
})

test('an unset route and a missing credential open no socket', async () => {
  const calls: string[] = []
  const fixture = runFixture(async (input) => {
    calls.push(String(input))
    return chatResponse('no')
  })
  try {
    const unsetGraph = (await (await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write')], edges: [] })).json()) as GraphDocument
    const unset = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: unsetGraph.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    const unsetId = ((await unset.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(unsetId))
    const unsetEvents = await readEvents(await fixture.app.request(`/runs/${unsetId}/events`))
    assert.deepEqual(unsetEvents.map((event) => event.status), ['queued', 'running', 'failed'])
    assert.equal(unsetEvents.at(-1)?.artifacts.length, 0)
    assert.equal(fixture.runs.records(unsetId).some((entry) => entry.kind === 'model-call'), false)
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'openrouter',
          target: 'author/model',
        })
      ).status,
      200,
    )
    const hostedGraph = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'PROMPT-DO-NOT-STORE')], edges: [] })
    ).json()) as GraphDocument
    const hosted = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: hostedGraph.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    const hostedId = ((await hosted.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(hostedId))
    const hostedEvents = await readEvents(await fixture.app.request(`/runs/${hostedId}/events`))
    assert.equal(hostedEvents.at(-1)?.status, 'failed')
    assert.equal(hostedEvents.at(-1)?.artifacts.length, 0)
    assert.deepEqual(calls, [])
    assert.equal(JSON.stringify(fixture.runs.records(hostedId)).includes('PROMPT-DO-NOT-STORE'), false)
  } finally {
    fixture.close()
  }
})

test('OpenRouter does not take a local permit and records the hosted amount', async () => {
  const pending: (() => void)[] = []
  const seen: { url: string; authorization: string; model: string }[] = []
  const fixture = runFixture(async (input, init) => {
    const headers = init?.headers as Record<string, string>
    const body = JSON.parse(String(init?.body)) as { model: string }
    seen.push({ url: String(input), authorization: headers.Authorization ?? '', model: body.model })
    await new Promise<void>((resolve) => pending.push(resolve))
    return chatResponse('Noted', { prompt_tokens: 8, completion_tokens: 2, cost: 0.5 })
  })
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'openrouter',
          target: 'author/model',
          model: 'ignored',
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:9/v1',
          concurrency: 1,
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'vision',
          mode: 'local',
          target: 'http://127.0.0.1:8/v1',
          concurrency: 1,
        })
      ).status,
      200,
    )
    assert.equal((await postCommand(fixture.app, graphCommands.setOpenRouterCredential.path, { secret: 'sk-hosted' })).status, 200)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'one'), runNode(runNodeB, 'two')], edges: [] })
    ).json()) as GraphDocument
    const started = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => seen.length === 2)
    assert.equal(seen.every((call) => call.url === 'https://openrouter.ai/api/v1/chat/completions'), true)
    assert.equal(seen.every((call) => call.authorization === 'Bearer sk-hosted'), true)
    assert.equal(seen.every((call) => call.model === 'author/model'), true)
    pending[0]?.()
    pending[1]?.()
    await waitUntil(() => fixture.runs.settled(runId))
    const call = fixture.runs.records(runId).find((entry) => entry.kind === 'model-call')
    assert.equal(call?.amount, '0.5')
    assert.equal(call?.currency, null)
    assert.equal(call?.mode, 'openrouter')
    assert.equal(call?.tier, 'text')
    assert.equal(call?.tokenIn, 8)
    assert.equal(call?.tokenOut, 2)
    assert.equal(JSON.stringify(fixture.runs.records(runId)).includes('sk-hosted'), false)
  } finally {
    fixture.close()
  }
})

test('two local text calls start together when the text limit is 2 and the image limit is 1', async () => {
  const pending: (() => void)[] = []
  const fixture = runFixture(async () => {
    await new Promise<void>((resolve) => pending.push(resolve))
    return chatResponse('ok')
  })
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 2,
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:9/v1',
          concurrency: 1,
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'one'), runNode(runNodeB, 'two')], edges: [] })
    ).json()) as GraphDocument
    const started = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [],
    })
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => pending.length === 2)
    pending[0]?.()
    pending[1]?.()
    await waitUntil(() => fixture.runs.settled(runId))
  } finally {
    fixture.close()
  }
})

test('existing tier rows gain local or null in the model column', () => {
  const db = new Database(':memory:')
  db.exec(`CREATE TABLE tier_routes (
    tier TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    target TEXT NOT NULL,
    concurrency INTEGER
  )`)
  db.prepare('INSERT INTO tier_routes (tier, mode, target, concurrency) VALUES (?, ?, ?, ?)').run(
    'text',
    'local',
    'http://127.0.0.1:9/v1',
    1,
  )
  db.prepare('INSERT INTO tier_routes (tier, mode, target, concurrency) VALUES (?, ?, ?, ?)').run(
    'vision',
    'openrouter',
    'author/model',
    null,
  )
  db.prepare('INSERT INTO tier_routes (tier, mode, target, concurrency) VALUES (?, ?, ?, ?)').run(
    'image',
    'openrouter',
    'author/image',
    null,
  )
  createTierRouteStore(db)
  assert.deepEqual(routeRows(db), [
    { tier: 'image', mode: 'openrouter', target: 'author/image', concurrency: null, model: null, imageEndpoint: 'images' },
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: 1, model: 'local', imageEndpoint: null },
    { tier: 'vision', mode: 'openrouter', target: 'author/model', concurrency: null, model: null, imageEndpoint: null },
  ])
  db.prepare(`UPDATE tier_routes SET imageEndpoint = 'chat' WHERE tier = 'image'`).run()
  createTierRouteStore(db)
  const image = routeRows(db).find((row) => row.tier === 'image')
  assert.equal(image?.imageEndpoint, 'chat')
  assert.equal(image?.model, null)
})

test('an image endpoint is stored only on the image tier', async () => {
  const { app, db } = tierApp()
  const omitted = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'image',
    mode: 'openrouter',
    target: 'author/image',
  })
  assert.equal(omitted.status, 200)
  assert.deepEqual(await omitted.json(), {
    tier: 'image',
    mode: 'openrouter',
    target: 'author/image',
    concurrency: null,
    model: null,
    imageEndpoint: 'images',
  })
  const chat = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'image',
    mode: 'openrouter',
    target: 'author/image',
    imageEndpoint: 'chat',
  })
  assert.equal(chat.status, 200)
  assert.equal(((await chat.json()) as { imageEndpoint: string }).imageEndpoint, 'chat')
  const local = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'image',
    mode: 'local',
    target: 'http://127.0.0.1:9/v1',
    imageEndpoint: 'chat',
  })
  assert.equal(local.status, 200)
  assert.deepEqual(await local.json(), {
    tier: 'image',
    mode: 'local',
    target: 'http://127.0.0.1:9/v1',
    concurrency: 1,
    model: 'local',
    imageEndpoint: 'chat',
  })
  const restored = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'image',
    mode: 'openrouter',
    target: 'author/image',
    imageEndpoint: 'chat',
  })
  assert.equal(restored.status, 200)
  assert.equal(((await restored.json()) as { imageEndpoint: string }).imageEndpoint, 'chat')
  for (const tier of ['text', 'vision']) {
    const refused = await postCommand(app, graphCommands.setTierRoute.path, {
      tier,
      mode: 'openrouter',
      target: 'author/model',
      imageEndpoint: 'chat',
    })
    assert.equal(refused.status, 400)
    assert.equal(((await refused.json()) as { error: { code: string } }).error.code, 'invalid-route')
  }
  const text = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'text',
    mode: 'local',
    target: 'http://127.0.0.1:9/v1',
  })
  assert.equal(text.status, 200)
  assert.equal(((await text.json()) as { imageEndpoint: string | null }).imageEndpoint, null)
  assert.deepEqual(routeRows(db), [
    { tier: 'image', mode: 'openrouter', target: 'author/image', concurrency: null, model: null, imageEndpoint: 'chat' },
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:9/v1', concurrency: 1, model: 'local', imageEndpoint: null },
  ])
})


const splitTypeId = 'fixture.split'
const splitNodeId = '00000000-0000-4000-8000-0000000000b8'

function twoWaySplit(config: Record<string, unknown>) {
  return [0, 1].map((index) => ({
    config: { ...config, instruction: `${String(config.instruction)}:${index}` },
    meta: { emotion: index === 0 ? 'calm' : 'sharp', position: String(index) },
  }))
}

function splitDefinition(split: NodeTypeDefinition['split'] = twoWaySplit): NodeTypeDefinition {
  return {
    typeId: splitTypeId,
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'instruction', 'score', 'tags', 'mood'],
      properties: {
        kind: { $ref: '#/$defs/kind' },
        instruction: { type: 'string', minLength: 3 },
        score: { type: 'integer', maximum: 2 },
        tags: { type: 'array', minItems: 1, items: { type: 'string' } },
        extras: { type: 'array' },
        mood: { type: ['string', 'number'] },
      },
      $defs: { kind: { type: 'string', enum: ['lore', 'dialogue', 'corporate-letter'] } },
    },
    ports: [
      { id: 'text', direction: 'in', mediaType: 'text', required: false },
      { id: 'text', direction: 'out', mediaType: 'text', required: true },
    ],
    targetMediaType: null,
    split,
  }
}

function splitNode(id = splitNodeId, instruction = 'base') {
  return {
    id,
    typeId: splitTypeId,
    position: { x: 40, y: 0 },
    config: { kind: 'lore', instruction, score: 1, tags: ['kept'], mood: 'calm' },
  }
}

function withSplit(split?: NodeTypeDefinition['split']) {
  return (registry: Registry) => registry.register(splitDefinition(split))
}

async function localTextRoute(app: ReturnType<typeof createApp>, concurrency = 2) {
  const response = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'text',
    mode: 'local',
    target: 'http://127.0.0.1:11434/v1',
    concurrency,
  })
  assert.equal(response.status, 200)
}

async function startSaved(app: ReturnType<typeof createApp>, graphId: string) {
  return postCommand(app, graphCommands.startRun.path, {
    graphId,
    bibleVersionId: null,
    exemplarSha256s: [],
  })
}

function requestContent(init: Parameters<typeof fetch>[1]): string {
  const body = JSON.parse(String(init?.body)) as { messages: { content: string }[] }
  return body.messages[0]?.content ?? ''
}

function requestInstruction(init: Parameters<typeof fetch>[1]): string {
  return requestContent(init).split('\n\n')[0] ?? ''
}

test('a split fans out through indexed children and each critic clone judges its own child', async () => {
  const prompts: string[] = []
  const contents: string[] = []
  let splitCalls = 0
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    prompts.push(instruction)
    contents.push(requestContent(init))
    if (instruction.startsWith('OUT:')) {
      return chatResponse(JSON.stringify([{ itemId: runItem, result: 'met', reason: null }]))
    }
    return chatResponse(`OUT:${instruction}`, { prompt_tokens: 2, completion_tokens: 3 })
  }, withSplit((config) => {
    splitCalls += 1
    return twoWaySplit(config)
  }))
  const downstreamId = '00000000-0000-4000-8000-0000000000a4'
  try {
    await localTextRoute(fixture.app)
    const nodes = [
      runNode(runNodeA, 'upstream'),
      splitNode(),
      runNode(downstreamId, 'next'),
      {
        id: runCritic,
        typeId: 'core.critic-text',
        position: { x: 80, y: 0 },
        config: { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: splitNodeId, bound: 2 },
      },
    ]
    const edges = [
      {
        id: '00000000-0000-4000-8000-0000000000e1',
        source: runNodeA,
        sourcePort: 'text',
        target: splitNodeId,
        targetPort: 'text',
      },
      {
        id: '00000000-0000-4000-8000-0000000000e2',
        source: splitNodeId,
        sourcePort: 'text',
        target: downstreamId,
        targetPort: 'text',
      },
    ]
    const saved = (await (await post(fixture.app, { schemaVersion: 1, nodes, edges })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))

    const openedGraph = (await (await fixture.app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.deepEqual(openedGraph, saved)
    assert.equal(openedGraph.nodes.some((node) => node.id.includes('.')), false)
    assert.deepEqual(openedGraph.edges, edges)
    const events = fixture.runs.events(runId)
    const executions = fixture.runs.executions(runId)
    assert.deepEqual(
      executions.map((execution) => execution.id),
      [
        executions[0]?.id,
        `${splitNodeId}.0`,
        `${splitNodeId}.1`,
        `${downstreamId}.0`,
        `${downstreamId}.1`,
        `${runCritic}.0`,
        `${runCritic}.1`,
      ],
    )
    assert.match(executions[0]?.id ?? '', uuid)
    assert.equal(executions.some((execution) => execution.id === splitNodeId || execution.id === runCritic), false)
    for (const executionId of [`${runCritic}.0`, `${runCritic}.1`]) {
      assert.deepEqual(
        events.filter((event) => event.executionId === executionId).map((event) => event.status),
        ['idle', 'validating', 'waiting for approval'],
      )
      assert.equal(events.find((event) => event.executionId === executionId && event.status === 'waiting for approval')?.delta, null)
    }
    assert.equal(events.filter((event) => event.graphNodeId === splitNodeId && event.status === 'completed').length, 2)
    assert.equal(events.filter((event) => event.graphNodeId === downstreamId && event.status === 'completed').length, 2)
    assert.deepEqual(prompts.filter((prompt) => prompt.startsWith('base:')).sort(), ['base:0', 'base:1'])
    assert.equal(prompts.filter((prompt) => prompt === 'next').length, 2)
    assert.equal(contents.filter((content) => content.startsWith('base:') && content.includes('OUT:upstream')).length, 2)
    for (const index of [0, 1]) {
      const counterpart = contents.find((content) => content.startsWith('next\n') && content.includes(`OUT:base:${index}`))
      assert.ok(counterpart)
      assert.equal(counterpart.includes(`OUT:base:${1 - index}`), false)
    }

    const rawCalls = fixture.runs.records(runId)
    assert.deepEqual(rawCalls.map((entry) => entry.seq), rawCalls.map((_, index) => index + 1))
    for (const executionId of [
      `${splitNodeId}.0`,
      `${splitNodeId}.1`,
      `${downstreamId}.0`,
      `${downstreamId}.1`,
    ]) {
      assert.deepEqual(
        rawCalls.filter((entry) => entry.executionId === executionId).map((entry) => entry.kind),
        ['node-started', 'model-call', 'node-finished'],
      )
    }
    for (const executionId of [`${runCritic}.0`, `${runCritic}.1`]) {
      assert.deepEqual(
        rawCalls.filter((entry) => entry.executionId === executionId).map((entry) => entry.kind),
        ['model-call', 'checklist-result'],
      )
    }
    const artifacts = events.flatMap((event) =>
      event.graphNodeId === splitNodeId && event.status === 'completed'
        ? [{ executionId: event.executionId, artifact: event.artifacts[0] }]
        : [],
    )
    assert.deepEqual(
      artifacts.map((item) => [item.executionId, item.artifact?.meta]),
      [
        [`${splitNodeId}.0`, { emotion: 'calm', position: '0', kind: 'lore', canonChecked: 'no' }],
        [`${splitNodeId}.1`, { emotion: 'sharp', position: '1', kind: 'lore', canonChecked: 'no' }],
      ],
    )

    const openedResponse = await fixture.app.request(`/runs/${runId}`)
    assert.equal(openedResponse.status, 200)
    const opened = (await openedResponse.json()) as OpenRunResult
    const snapshot = opened.snapshot as { document: GraphDocument; plan: ExecutionPlan }
    assert.deepEqual(snapshot.document, saved)
    assert.deepEqual(snapshot.plan.edges.filter((edge) => edge.source.startsWith(splitNodeId)).map((edge) => [edge.source, edge.target]), [
      [`${splitNodeId}.0`, `${downstreamId}.0`],
      [`${splitNodeId}.1`, `${downstreamId}.1`],
    ])
    assert.deepEqual(snapshot.plan.executions.filter((execution) => execution.graphNodeId === runCritic).map((execution) => execution.config), [
      { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: `${splitNodeId}.0`, bound: 2 },
      { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: `${splitNodeId}.1`, bound: 2 },
    ])
    assert.equal(opened.graphNodeStatuses[splitNodeId], 'completed')
    assert.equal(opened.graphNodeStatuses[downstreamId], 'completed')
    assert.equal(opened.graphNodeStatuses[runCritic], 'waiting for approval')
    assert.deepEqual(opened.records, rawCalls)
    assert.equal((await fixture.app.request('/runs/00000000-0000-4000-8000-000000000099')).status, 404)
    assert.equal(splitCalls, 1)

    const changed = await post(fixture.app, {
      ...saved,
      nodes: nodes.map((node) => (node.id === splitNodeId ? splitNode(splitNodeId, 'changed') : node)),
    })
    assert.equal(changed.status, 200)
    assert.deepEqual((fixture.runs.snapshot(runId) as { document: GraphDocument }).document, saved)
    const repeated = await startSaved(fixture.app, saved.id)
    assert.equal(repeated.status, 200)
    const repeatedId = ((await repeated.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(repeatedId))
    assert.deepEqual(
      fixture.runs.executions(repeatedId).map((execution) => execution.id).slice(1),
      executions.map((execution) => execution.id).slice(1),
    )
    assert.equal(fixture.runs.count(), 2)
    assert.equal(splitCalls, 2)
  } finally {
    fixture.close()
  }
})


test('a mutating split cannot change the original graph or snapshot and still executes child configs', async () => {
  const prompts: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    prompts.push(instruction)
    return chatResponse(`OUT:${instruction}`)
  }, withSplit((config) => {
    config.instruction = 'derived'
    if (Array.isArray(config.tags)) config.tags[0] = 'mutated-tag'
    return [0, 1].map((index) => ({
      config: { ...config, instruction: `derived:${index}` },
      meta: {},
    }))
  }))
  try {
    await localTextRoute(fixture.app)
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes: [splitNode()],
      edges: [],
    })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))

    assert.deepEqual(prompts.sort(), ['derived:0', 'derived:1'])
    const openedGraph = (await (await fixture.app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.deepEqual(openedGraph, saved)
    const snapshot = fixture.runs.snapshot(runId) as { document: GraphDocument; plan: ExecutionPlan }
    assert.deepEqual(snapshot.document, saved)
    const children = snapshot.plan.executions.filter((execution) => execution.graphNodeId === splitNodeId)
    assert.deepEqual(children.map((execution) => execution.config.instruction), ['derived:0', 'derived:1'])
    assert.deepEqual(children.map((execution) => execution.config.tags), [['mutated-tag'], ['mutated-tag']])
  } finally {
    fixture.close()
  }
})

test('one failed split child blocks only its counterpart and open run aggregates both parents', async () => {
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'base:0') return chatResponse({ invalid: true })
    return chatResponse(`OUT:${instruction}`)
  }, withSplit())
  const downstreamId = '00000000-0000-4000-8000-0000000000a4'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes: [splitNode(), runNode(downstreamId, 'next')],
      edges: [{
        id: '00000000-0000-4000-8000-0000000000e2',
        source: splitNodeId,
        sourcePort: 'text',
        target: downstreamId,
        targetPort: 'text',
      }],
    })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const executions = fixture.runs.executions(runId)
    assert.deepEqual(
      Object.fromEntries(executions.map((execution) => [execution.id, execution.status])),
      {
        [`${splitNodeId}.0`]: 'failed',
        [`${splitNodeId}.1`]: 'completed',
        [`${downstreamId}.0`]: 'queued',
        [`${downstreamId}.1`]: 'completed',
      },
    )
    const opened = (await (await fixture.app.request(`/runs/${runId}`)).json()) as OpenRunResult
    assert.equal(opened.graphNodeStatuses[splitNodeId], 'failed')
    assert.equal(opened.graphNodeStatuses[downstreamId], 'queued')
    assert.deepEqual(opened.executions, executions)
  } finally {
    fixture.close()
  }
})

test('empty, malformed, non-JSON, and throwing split results mint no run', async () => {
  let result: unknown = []
  let calls = 0
  const fixture = runFixture(async () => {
    calls += 1
    return chatResponse('should not run')
  }, withSplit(() => {
    if (result === 'throw') throw new Error('split failed')
    return result as ReturnType<NonNullable<NodeTypeDefinition['split']>>
  }))
  try {
    await localTextRoute(fixture.app)
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes: [splitNode()],
      edges: [],
    })).json()) as GraphDocument
    const validChild = { config: splitNode().config, meta: { emotion: 'calm' } }
    const cycle = { config: splitNode().config, meta: {} } as { config: Record<string, unknown>; meta: Record<string, unknown>; self?: unknown }
    cycle.self = cycle
    class ClassResult {
      config = splitNode().config
      meta = {}
    }
    const cases: unknown[] = [
      [],
      null,
      {},
      [null],
      [{ config: splitNode().config }],
      [{ ...validChild, extra: true }],
      [{ config: splitNode().config, meta: { emotion: 1 } }],
      [new Date()],
      [new ClassResult()],
      [{ config: new Date(), meta: {} }],
      [{ config: { ...splitNode().config, instruction: undefined }, meta: {} }],
      [{ config: { ...splitNode().config, score: Number.NaN }, meta: {} }],
      [{ config: { ...splitNode().config, score: 1n }, meta: {} }],
      [{ config: { ...splitNode().config, extras: Array(1) }, meta: {} }],
      [cycle],
      'throw',
    ]
    for (const value of cases) {
      result = value
      const response = await startSaved(fixture.app, saved.id)
      assert.equal(response.status, 400)
      assert.deepEqual(await response.json(), {
        error: { code: 'invalid-graph', message: 'The graph document is invalid.' },
      })
      assert.equal(fixture.runs.count(), 0)
    }
    assert.equal(calls, 0)
  } finally {
    fixture.close()
  }
})

test('critic Start validation runs before split validation and mints no run', async () => {
  let splitCalls = 0
  let gatewayCalls = 0
  const fixture = runFixture(async () => {
    gatewayCalls += 1
    return chatResponse('should not run')
  }, withSplit(() => {
    splitCalls += 1
    return []
  }))
  try {
    await localTextRoute(fixture.app)
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes: [
        splitNode(),
        {
          id: runCritic,
          typeId: 'core.critic-text',
          position: { x: 80, y: 0 },
          config: { checklist: [], targetNodeId: splitNodeId, bound: 1 },
        },
      ],
      edges: [],
    })).json()) as GraphDocument
    const response = await startSaved(fixture.app, saved.id)
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), {
      error: { code: 'checklist-missing', message: 'Checklist needs an item.', nodeId: runCritic },
    })
    assert.equal(splitCalls, 0)
    assert.equal(gatewayCalls, 0)
    assert.equal(fixture.runs.count(), 0)
  } finally {
    fixture.close()
  }
})

test('split configs must satisfy the complete published draft 2020-12 schema', async () => {
  let patch: Record<string, unknown> = {}
  const fixture = runFixture(async () => chatResponse('ok'), withSplit((config) => [
    { config: { ...config, ...patch }, meta: {} },
    { config: { ...config, ...patch }, meta: {} },
  ]))
  try {
    await localTextRoute(fixture.app)
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes: [splitNode()],
      edges: [],
    })).json()) as GraphDocument
    for (const invalid of [
      { instruction: 'x' },
      { score: 3 },
      { tags: [] },
      { mood: true },
      { kind: 'outside' },
    ]) {
      patch = invalid
      const response = await startSaved(fixture.app, saved.id)
      assert.equal(response.status, 400, JSON.stringify(invalid))
      assert.equal(((await response.json()) as { error: { code: string } }).error.code, 'invalid-graph')
      assert.equal(fixture.runs.count(), 0)
    }
    patch = {}
    const valid = await startSaved(fixture.app, saved.id)
    assert.equal(valid.status, 200)
    const { runId } = (await valid.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(fixture.runs.count(), 1)
  } finally {
    fixture.close()
  }
})


test('indexed fan-out propagates through multiple downstream hops without mixing siblings', async () => {
  const contents: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const content = requestContent(init)
    contents.push(content)
    const instruction = requestInstruction(init)
    if (instruction.startsWith('base:')) return chatResponse(`OUT:${instruction}`)
    if (instruction === 'next') return chatResponse(`OUT:next:${content.includes('OUT:base:0') ? '0' : '1'}`)
    return chatResponse(`OUT:last:${content.includes('OUT:next:0') ? '0' : '1'}`)
  }, withSplit())
  const nextId = '00000000-0000-4000-8000-0000000000a4'
  const lastId = '00000000-0000-4000-8000-0000000000a5'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes: [splitNode(), runNode(nextId, 'next'), runNode(lastId, 'last')],
      edges: [
        { id: '00000000-0000-4000-8000-0000000000e1', source: splitNodeId, sourcePort: 'text', target: nextId, targetPort: 'text' },
        { id: '00000000-0000-4000-8000-0000000000e2', source: nextId, sourcePort: 'text', target: lastId, targetPort: 'text' },
      ],
    })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    for (const index of [0, 1]) {
      const last = contents.find((content) => content.startsWith('last\n') && content.includes(`OUT:next:${index}`))
      assert.ok(last)
      assert.equal(last.includes(`OUT:next:${1 - index}`), false)
      assert.equal(last.includes(`OUT:base:${1 - index}`), false)
    }
    const plan = (fixture.runs.snapshot(runId) as { plan: ExecutionPlan }).plan
    assert.deepEqual(plan.edges.map((edge) => [edge.source, edge.target]), [
      [`${splitNodeId}.0`, `${nextId}.0`],
      [`${splitNodeId}.1`, `${nextId}.1`],
      [`${nextId}.0`, `${lastId}.0`],
      [`${nextId}.1`, `${lastId}.1`],
    ])
    assert.equal(fixture.runs.executions(runId).every((execution) => execution.status === 'completed'), true)
  } finally {
    fixture.close()
  }
})

test('equal expanded inputs zip by index and unequal cardinalities refuse before creation', async () => {
  let gatewayCalls = 0
  const mergeType: NodeTypeDefinition = {
    typeId: 'fixture.merge',
    configSchema: { $schema: schemaDialect, type: 'object', additionalProperties: false, properties: {} },
    ports: [
      { id: 'left', direction: 'in', mediaType: 'text', required: true },
      { id: 'right', direction: 'in', mediaType: 'text', required: true },
      { id: 'text', direction: 'out', mediaType: 'text', required: true },
    ],
    targetMediaType: null,
  }
  const dynamicSplit: NodeTypeDefinition['split'] = (config) => {
    const count = config.instruction === 'three' ? 3 : 2
    return Array.from({ length: count }, (_, index) => ({
      config: { ...config, instruction: `${String(config.instruction)}:${index}` },
      meta: {},
    }))
  }
  const fixture = runFixture(async () => {
    gatewayCalls += 1
    return chatResponse('ok')
  }, (registry) => {
    registry.register(splitDefinition(dynamicSplit))
    registry.register(mergeType)
  })
  const otherSplitId = '00000000-0000-4000-8000-0000000000b9'
  const mergeId = '00000000-0000-4000-8000-0000000000ba'
  try {
    await localTextRoute(fixture.app)
    const nodes = [splitNode(splitNodeId, 'two'), splitNode(otherSplitId, 'two'), {
      id: mergeId,
      typeId: 'fixture.merge',
      position: { x: 80, y: 0 },
      config: {},
    }]
    const edges = [
      { id: '00000000-0000-4000-8000-0000000000e1', source: splitNodeId, sourcePort: 'text', target: mergeId, targetPort: 'left' },
      { id: '00000000-0000-4000-8000-0000000000e2', source: otherSplitId, sourcePort: 'text', target: mergeId, targetPort: 'right' },
    ]
    const saved = (await (await post(fixture.app, { schemaVersion: 1, nodes, edges })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const plan = (fixture.runs.snapshot(runId) as { plan: ExecutionPlan }).plan
    assert.deepEqual(plan.edges.map((edge) => [edge.source, edge.target, edge.targetPort]), [
      [`${splitNodeId}.0`, `${mergeId}.0`, 'left'],
      [`${splitNodeId}.1`, `${mergeId}.1`, 'left'],
      [`${otherSplitId}.0`, `${mergeId}.0`, 'right'],
      [`${otherSplitId}.1`, `${mergeId}.1`, 'right'],
    ])
    // Identical child configs share the cache key, so the second split hits.
    assert.equal(gatewayCalls, 2)
    assert.equal(fixture.runs.executions(runId).filter((execution) => execution.status === 'cached').length, 2)

    const incompatibleGraph = (await (await post(fixture.app, {
      ...saved,
      nodes: nodes.map((node) => (node.id === otherSplitId ? splitNode(otherSplitId, 'three') : node)),
    })).json()) as GraphDocument
    const refused = await startSaved(fixture.app, incompatibleGraph.id)
    assert.equal(refused.status, 400)
    assert.equal(((await refused.json()) as { error: { code: string } }).error.code, 'invalid-graph')
    assert.equal(fixture.runs.count(), 1)
    assert.equal(gatewayCalls, 2)
  } finally {
    fixture.close()
  }
})

test('split-to-split edges zip by index and incompatible second splits refuse Start', async () => {
  let gatewayCalls = 0
  const secondTypeId = 'fixture.split-second'
  const secondSplit: NodeTypeDefinition['split'] = (config) => {
    const count = config.instruction === 'three' ? 3 : 2
    return Array.from({ length: count }, (_, index) => ({
      config: { ...config, instruction: `second:${index}` },
      meta: {},
    }))
  }
  const fixture = runFixture(async () => {
    gatewayCalls += 1
    return chatResponse('ok')
  }, (registry) => {
    registry.register(splitDefinition())
    registry.register({ ...splitDefinition(secondSplit), typeId: secondTypeId })
  })
  const secondNodeId = '00000000-0000-4000-8000-0000000000b9'
  try {
    await localTextRoute(fixture.app)
    const nodes = [
      splitNode(),
      { ...splitNode(secondNodeId), typeId: secondTypeId },
    ]
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes,
      edges: [{
        id: '00000000-0000-4000-8000-0000000000e1',
        source: splitNodeId,
        sourcePort: 'text',
        target: secondNodeId,
        targetPort: 'text',
      }],
    })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const plan = (fixture.runs.snapshot(runId) as { plan: ExecutionPlan }).plan
    assert.deepEqual(plan.edges.map((edge) => [edge.source, edge.target]), [
      [`${splitNodeId}.0`, `${secondNodeId}.0`],
      [`${splitNodeId}.1`, `${secondNodeId}.1`],
    ])
    assert.equal(fixture.runs.executions(runId).every((execution) => execution.status === 'completed'), true)
    assert.equal(gatewayCalls, 4)

    const incompatible = (await (await post(fixture.app, {
      ...saved,
      nodes: nodes.map((node) => node.id === secondNodeId
        ? { ...node, config: { ...node.config, instruction: 'three' } }
        : node),
    })).json()) as GraphDocument
    const refused = await startSaved(fixture.app, incompatible.id)
    assert.equal(refused.status, 400)
    assert.equal(((await refused.json()) as { error: { code: string } }).error.code, 'invalid-graph')
    assert.equal(fixture.runs.count(), 1)
    assert.equal(gatewayCalls, 4)
  } finally {
    fixture.close()
  }
})

test('a mixed diamond broadcasts the singleton and zips the expanded branch', async () => {
  const mergeType: NodeTypeDefinition = {
    typeId: 'fixture.merge',
    configSchema: { $schema: schemaDialect, type: 'object', additionalProperties: false, properties: {} },
    ports: [
      { id: 'left', direction: 'in', mediaType: 'text', required: true },
      { id: 'right', direction: 'in', mediaType: 'text', required: true },
      { id: 'text', direction: 'out', mediaType: 'text', required: true },
    ],
    targetMediaType: null,
  }
  const fixture = runFixture(async (_input, init) => chatResponse(`OUT:${requestInstruction(init)}`), (registry) => {
    registry.register(splitDefinition())
    registry.register(mergeType)
  })
  const mergeId = '00000000-0000-4000-8000-0000000000ba'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes: [
        runNode(runNodeA, 'upstream'),
        splitNode(),
        { id: mergeId, typeId: 'fixture.merge', position: { x: 80, y: 0 }, config: {} },
      ],
      edges: [
        { id: '00000000-0000-4000-8000-0000000000e1', source: runNodeA, sourcePort: 'text', target: splitNodeId, targetPort: 'text' },
        { id: '00000000-0000-4000-8000-0000000000e2', source: splitNodeId, sourcePort: 'text', target: mergeId, targetPort: 'left' },
        { id: '00000000-0000-4000-8000-0000000000e3', source: runNodeA, sourcePort: 'text', target: mergeId, targetPort: 'right' },
      ],
    })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const plan = (fixture.runs.snapshot(runId) as { plan: ExecutionPlan }).plan
    const upstreamId = plan.executions.find((execution) => execution.graphNodeId === runNodeA)?.id ?? ''
    assert.match(upstreamId, uuid)
    assert.deepEqual(plan.edges.map((edge) => [edge.source, edge.target, edge.targetPort]), [
      [upstreamId, `${splitNodeId}.0`, 'text'],
      [upstreamId, `${splitNodeId}.1`, 'text'],
      [`${splitNodeId}.0`, `${mergeId}.0`, 'left'],
      [`${splitNodeId}.1`, `${mergeId}.1`, 'left'],
      [upstreamId, `${mergeId}.0`, 'right'],
      [upstreamId, `${mergeId}.1`, 'right'],
    ])
    assert.deepEqual(fixture.runs.executions(runId).map((execution) => execution.status), [
      'completed', 'completed', 'completed', 'idle', 'idle',
    ])
  } finally {
    fixture.close()
  }
})

test('a single split child keeps indexed downstream and critic execution ids', async () => {
  const prompts: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    prompts.push(instruction)
    if (instruction.startsWith('OUT:')) {
      return chatResponse(JSON.stringify([{ itemId: runItem, result: 'met', reason: null }]))
    }
    return chatResponse(`OUT:${instruction}`)
  }, withSplit((config) => [{
    config: { ...config, instruction: 'only' },
    meta: { emotion: 'calm' },
  }]))
  const downstreamId = '00000000-0000-4000-8000-0000000000a4'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (await post(fixture.app, {
      schemaVersion: 1,
      nodes: [
        splitNode(),
        runNode(downstreamId, 'next'),
        {
          id: runCritic,
          typeId: 'core.critic-text',
          position: { x: 80, y: 0 },
          config: { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: downstreamId, bound: 2 },
        },
      ],
      edges: [{
        id: '00000000-0000-4000-8000-0000000000e2',
        source: splitNodeId,
        sourcePort: 'text',
        target: downstreamId,
        targetPort: 'text',
      }],
    })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))

    assert.deepEqual(fixture.runs.executions(runId).map((execution) => [execution.id, execution.status]), [
      [`${splitNodeId}.0`, 'completed'],
      [`${downstreamId}.0`, 'completed'],
      [`${runCritic}.0`, 'waiting for approval'],
    ])
    assert.deepEqual(prompts.filter((prompt) => !prompt.startsWith('OUT:')).sort(), ['next', 'only'])
    const snapshot = fixture.runs.snapshot(runId) as { plan: ExecutionPlan }
    assert.equal(snapshot.plan.executions[2]?.config.targetNodeId, `${downstreamId}.0`)
    const opened = (await (await fixture.app.request(`/runs/${runId}`)).json()) as OpenRunResult
    assert.equal(opened.graphNodeStatuses[downstreamId], 'completed')
    assert.equal(opened.graphNodeStatuses[runCritic], 'waiting for approval')
  } finally {
    fixture.close()
  }
})

test('old execution rows migrate atomically to run-scoped ids and updates stay in their run', () => {
  const db = new Database(':memory:')
  db.exec(`CREATE TABLE runs (id TEXT PRIMARY KEY, graph_id TEXT NOT NULL, snapshot TEXT NOT NULL);
    CREATE TABLE executions (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      graph_node_id TEXT NOT NULL,
      status TEXT NOT NULL,
      UNIQUE (run_id, graph_node_id)
    )`)
  db.prepare('INSERT INTO runs (id, graph_id, snapshot) VALUES (?, ?, ?)').run('run-one', 'graph-one', '{}')
  db.prepare('INSERT INTO executions (id, run_id, graph_node_id, status) VALUES (?, ?, ?, ?)').run(
    'child.0',
    'run-one',
    'parent',
    'queued',
  )
  const runs = createRunStore(db)
  const columns = db.prepare('PRAGMA table_info(executions)').all() as { name: string; pk: number }[]
  assert.equal(columns.find((column) => column.name === 'run_id')?.pk, 1)
  assert.equal(columns.find((column) => column.name === 'id')?.pk, 2)
  assert.deepEqual(runs.executions('run-one'), [{ id: 'child.0', graphNodeId: 'parent', status: 'queued' }])
  runs.create({
    id: 'run-two',
    graphId: 'graph-one',
    snapshot: {},
    executions: [{ id: 'child.0', graphNodeId: 'parent', status: 'queued' }],
    bibleVersionId: null,
    exemplarSha256s: [],
    at: new Date().toISOString(),
  })
  runs.setStatus('run-two', 'child.0', 'completed')
  assert.equal(runs.executions('run-one')[0]?.status, 'queued')
  assert.equal(runs.executions('run-two')[0]?.status, 'completed')
  db.close()

  const interrupted = new Database(':memory:')
  interrupted.exec(`CREATE TABLE runs (id TEXT PRIMARY KEY, graph_id TEXT NOT NULL, snapshot TEXT NOT NULL);
    CREATE TABLE executions (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      graph_node_id TEXT NOT NULL,
      status TEXT NOT NULL,
      UNIQUE (run_id, graph_node_id)
    )`)
  interrupted.prepare('INSERT INTO executions (id, run_id, graph_node_id, status) VALUES (?, ?, ?, ?)').run(
    'kept-id',
    'run-one',
    'parent',
    'completed',
  )
  const exec = interrupted.exec.bind(interrupted)
  interrupted.exec = (sql: string) => {
    if (sql === 'DROP TABLE executions') throw new Error('interrupted after copy')
    return exec(sql)
  }
  assert.throws(() => createRunStore(interrupted), /interrupted after copy/)
  assert.deepEqual(
    interrupted.prepare('SELECT id, run_id AS runId, graph_node_id AS graphNodeId, status FROM executions').all(),
    [{ id: 'kept-id', runId: 'run-one', graphNodeId: 'parent', status: 'completed' }],
  )
  const oldColumns = interrupted.prepare('PRAGMA table_info(executions)').all() as { name: string; pk: number }[]
  assert.equal(oldColumns.find((column) => column.name === 'id')?.pk, 1)
  assert.equal(
    interrupted.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'executions_migrated'").get(),
    undefined,
  )
  interrupted.close()
})


test('file-backed migration preserves multi-run row order and permits repeated child ids after reopen', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-migration-'))
  const filename = join(dataDir, 'runner.sqlite')
  let db: Database.Database | null = new Database(filename)
  const close = () => {
    db?.close()
    db = null
  }
  try {
    db.exec(`CREATE TABLE runs (id TEXT PRIMARY KEY, graph_id TEXT NOT NULL, snapshot TEXT NOT NULL);
      CREATE TABLE executions (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        graph_node_id TEXT NOT NULL,
        status TEXT NOT NULL,
        UNIQUE (run_id, graph_node_id)
      )`)
    const insertRun = db.prepare('INSERT INTO runs (id, graph_id, snapshot) VALUES (?, ?, ?)')
    const insertExecution = db.prepare('INSERT INTO executions (id, run_id, graph_node_id, status) VALUES (?, ?, ?, ?)')
    insertRun.run('run-one', 'graph-one', '{}')
    insertRun.run('run-two', 'graph-one', '{}')
    const oldRows = [
      ['first.0', 'run-one', 'parent-a', 'queued'],
      ['shared.1', 'run-one', 'parent-b', 'completed'],
      ['second.0', 'run-two', 'parent-a', 'failed'],
      ['shared.2', 'run-two', 'parent-b', 'idle'],
    ]
    for (const row of oldRows) insertExecution.run(...row)
    close()

    db = new Database(filename)
    const migrated = createRunStore(db)
    assert.deepEqual(migrated.executions('run-one'), [
      { id: 'first.0', graphNodeId: 'parent-a', status: 'queued' },
      { id: 'shared.1', graphNodeId: 'parent-b', status: 'completed' },
    ])
    assert.deepEqual(migrated.executions('run-two'), [
      { id: 'second.0', graphNodeId: 'parent-a', status: 'failed' },
      { id: 'shared.2', graphNodeId: 'parent-b', status: 'idle' },
    ])
    migrated.create({
      id: 'run-three',
      graphId: 'graph-one',
      snapshot: {},
      executions: [
        { id: 'first.0', graphNodeId: 'parent-a', status: 'queued' },
        { id: 'second.0', graphNodeId: 'parent-a', status: 'queued' },
      ],
      bibleVersionId: null,
      exemplarSha256s: [],
      at: new Date().toISOString(),
    })
    migrated.setStatus('run-three', 'first.0', 'completed')
    close()

    db = new Database(filename)
    const reopened = createRunStore(db)
    assert.deepEqual(reopened.executions('run-one'), [
      { id: 'first.0', graphNodeId: 'parent-a', status: 'queued' },
      { id: 'shared.1', graphNodeId: 'parent-b', status: 'completed' },
    ])
    assert.deepEqual(reopened.executions('run-two'), [
      { id: 'second.0', graphNodeId: 'parent-a', status: 'failed' },
      { id: 'shared.2', graphNodeId: 'parent-b', status: 'idle' },
    ])
    assert.deepEqual(reopened.executions('run-three'), [
      { id: 'first.0', graphNodeId: 'parent-a', status: 'completed' },
      { id: 'second.0', graphNodeId: 'parent-a', status: 'queued' },
    ])
  } finally {
    close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

function retryExecution(app: ReturnType<typeof createApp>, runId: string, body: unknown) {
  return postCommand(app, retryRunPath(runId), body)
}

function executionFor(runs: ReturnType<typeof createRunStore>, runId: string, graphNodeId: string) {
  const found = runs.executions(runId).find((execution) => execution.graphNodeId === graphNodeId)
  assert.ok(found)
  return found
}

test('retry resumes the failed node, follows the queued chain, and replays the settled stream', async () => {
  let failedMiddle = false
  const calls: { url: string; instruction: string; content: string; model: string }[] = []
  const fixture = runFixture(async (input, init) => {
    const body = JSON.parse(String(init?.body)) as { model?: string; messages?: { content?: string }[] }
    const content = body.messages?.[0]?.content ?? ''
    const instruction = content.split('\n\n')[0] ?? ''
    calls.push({ url: String(input), instruction, content, model: body.model ?? '' })
    if (instruction === 'middle' && !failedMiddle) {
      failedMiddle = true
      return new Response('no', { status: 500 })
    }
    return chatResponse(`OUT:${instruction}`, { prompt_tokens: 1, completion_tokens: 1 })
  })
  const downstreamId = '00000000-0000-4000-8000-0000000000a4'
  const siblingId = '00000000-0000-4000-8000-0000000000a5'
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          model: 'llama',
          concurrency: 2,
        })
      ).status,
      200,
    )
    const nodes = [
      runNode(runNodeA, 'upstream'),
      runNode(runNodeB, 'middle'),
      runNode(downstreamId, 'tail'),
      runNode(siblingId, 'sibling'),
    ]
    const edges = [
      {
        id: '00000000-0000-4000-8000-0000000000e1',
        source: runNodeA,
        sourcePort: 'text',
        target: runNodeB,
        targetPort: 'text',
      },
      {
        id: '00000000-0000-4000-8000-0000000000e2',
        source: runNodeB,
        sourcePort: 'text',
        target: downstreamId,
        targetPort: 'text',
      },
    ]
    const saved = (await (await post(fixture.app, { schemaVersion: 1, nodes, edges })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    assert.equal(started.status, 200)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const middle = executionFor(fixture.runs, runId, runNodeB)
    const tail = executionFor(fixture.runs, runId, downstreamId)
    const sibling = executionFor(fixture.runs, runId, siblingId)
    const upstream = executionFor(fixture.runs, runId, runNodeA)
    assert.equal(middle.status, 'failed')
    assert.equal(tail.status, 'queued')
    assert.equal(sibling.status, 'completed')
    assert.equal(upstream.status, 'completed')
    const before = fixture.runs.records(runId)
    const beforeIds = fixture.runs.executions(runId).map((execution) => execution.id)
    const history = eventsFrom(await (await fixture.app.request(runEventsPath(runId))).text())
    assert.equal(history.some((event) => event.executionId === middle.id && event.status === 'failed'), true)

    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:9/v1',
          model: 'other',
          concurrency: 5,
        })
      ).status,
      200,
    )
    const callsBefore = calls.length
    const retried = await retryExecution(fixture.app, runId, { executionId: middle.id })
    assert.equal(retried.status, 200)
    assert.deepEqual(await retried.json(), { runId, executionId: middle.id })
    await waitUntil(() => fixture.runs.settled(runId))

    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === middle.id)?.status, 'completed')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === tail.id)?.status, 'completed')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === sibling.id)?.status, 'completed')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === upstream.id)?.status, 'completed')
    assert.deepEqual(fixture.runs.executions(runId).map((execution) => execution.id), beforeIds)
    const after = fixture.runs.records(runId)
    assert.deepEqual(after.slice(0, before.length), before)
    assert.deepEqual(after.map((entry) => entry.seq), after.map((_, index) => index + 1))
    assert.deepEqual(
      after.filter((entry) => entry.executionId === middle.id).map((entry) => entry.kind),
      ['node-started', 'node-finished', 'node-started', 'model-call', 'node-finished'],
    )
    assert.deepEqual(
      after.filter((entry) => entry.executionId === tail.id).map((entry) => entry.kind),
      ['node-started', 'model-call', 'node-finished'],
    )
    const retryCalls = calls.slice(callsBefore)
    assert.deepEqual(retryCalls.map((call) => call.instruction), ['middle', 'tail'])
    assert.equal(retryCalls.every((call) => call.url === 'http://127.0.0.1:11434/v1/chat/completions'), true)
    assert.equal(retryCalls.every((call) => call.model === 'llama'), true)
    assert.equal(retryCalls[0]?.content.includes('OUT:upstream'), true)
    const replay = eventsFrom(await (await fixture.app.request(runEventsPath(runId))).text())
    assert.equal(replay.some((event) => event.executionId === middle.id && event.status === 'failed'), true)
    assert.equal(replay.some((event) => event.executionId === middle.id && event.status === 'completed'), true)
    assert.equal(replay.some((event) => event.executionId === tail.id && event.status === 'completed'), true)
    assert.equal(replay.every((event) => event.runId === runId), true)
    const openedGraph = (await (await fixture.app.request(`/graphs/${saved.id}`)).json()) as GraphDocument
    assert.deepEqual(openedGraph, saved)
    assert.deepEqual((fixture.runs.snapshot(runId) as { document: GraphDocument }).document, saved)
  } finally {
    fixture.close()
  }
})

test('a failed retry appends one attempt and a duplicate request is refused', async () => {
  const calls: string[] = []
  const fixture = runFixture(async (_input, init) => {
    calls.push(requestInstruction(init))
    return new Response('no', { status: 500 })
  })
  const downstreamId = '00000000-0000-4000-8000-0000000000a4'
  try {
    await localTextRoute(fixture.app, 1)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'middle'), runNode(downstreamId, 'tail')],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000e1',
            source: runNodeA,
            sourcePort: 'text',
            target: downstreamId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const middle = executionFor(fixture.runs, runId, runNodeA)
    const tail = executionFor(fixture.runs, runId, downstreamId)
    assert.equal(middle.status, 'failed')
    assert.equal(tail.status, 'queued')
    const before = fixture.runs.records(runId)
    const beforeEvents = fixture.runs.events(runId).length
    const [first, second] = await Promise.all([
      retryExecution(fixture.app, runId, { executionId: middle.id }),
      retryExecution(fixture.app, runId, { executionId: middle.id }),
    ])
    const statuses = [first.status, second.status].sort()
    assert.deepEqual(statuses, [200, 400])
    const refused = first.status === 400 ? first : second
    assert.deepEqual(await refused.json(), { error: { code: 'invalid-state', message: 'That execution is not failed.' } })
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === middle.id)?.status, 'failed')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === tail.id)?.status, 'queued')
    assert.deepEqual(calls, ['middle', 'middle'])
    const after = fixture.runs.records(runId)
    assert.deepEqual(after.slice(0, before.length), before)
    assert.deepEqual(
      after.filter((entry) => entry.executionId === middle.id).slice(-2).map((entry) => [entry.kind, entry.sha256s]),
      [
        ['node-started', []],
        ['node-finished', []],
      ],
    )
    assert.equal(after.some((entry) => entry.kind === 'model-call' && entry.executionId === middle.id), false)
    assert.equal(fixture.runs.events(runId).length > beforeEvents, true)
    const again = await retryExecution(fixture.app, runId, { executionId: middle.id })
    assert.equal(again.status, 200)
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === middle.id)?.status, 'failed')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === tail.id)?.status, 'queued')
    assert.deepEqual(calls, ['middle', 'middle', 'middle'])
  } finally {
    fixture.close()
  }
})

test('retry refuses unknown, malformed, and non-failed executions without side effects', async () => {
  const calls: string[] = []
  const fixture = runFixture(async (_input, init) => {
    calls.push('called')
    if (requestInstruction(init) === 'upstream') return chatResponse('kept')
    return chatResponse(JSON.stringify([{ itemId: runItem, result: 'met', reason: null }]))
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          runNode(runNodeA, 'upstream'),
          {
            id: runCritic,
            typeId: 'core.critic-text',
            position: { x: 0, y: 0 },
            config: { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: runNodeA, bound: 1 },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const completed = executionFor(fixture.runs, runId, runNodeA)
    const critic = executionFor(fixture.runs, runId, runCritic)
    assert.equal(completed.status, 'completed')
    assert.equal(critic.status, 'waiting for approval')
    const beforeRecords = fixture.runs.records(runId)
    const beforeEvents = fixture.runs.events(runId)
    const beforeExecutions = fixture.runs.executions(runId)
    const callCount = calls.length
    const unknownRun = await retryExecution(fixture.app, '00000000-0000-4000-8000-000000000099', {
      executionId: completed.id,
    })
    assert.equal(unknownRun.status, 404)
    assert.deepEqual(await unknownRun.json(), { error: { code: 'not-found', message: 'No run with that id.' } })
    const unknownExecution = await retryExecution(fixture.app, runId, {
      executionId: '00000000-0000-4000-8000-000000000098',
    })
    assert.equal(unknownExecution.status, 404)
    assert.deepEqual(await unknownExecution.json(), {
      error: { code: 'not-found', message: 'No execution with that id.' },
    })
    const malformed = [
      retryExecution(fixture.app, runId, { executionId: 'not-an-id' }),
      retryExecution(fixture.app, runId, {}),
      retryExecution(fixture.app, runId, { executionId: completed.id, extra: true }),
      fixture.app.request(retryRunPath(runId), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'not-json',
      }),
    ]
    for (const pending of malformed) {
      const response = await pending
      assert.equal(response.status, 400)
      assert.deepEqual(await response.json(), {
        error: { code: 'invalid-graph', message: 'The graph document is invalid.' },
      })
    }
    const completedRetry = await retryExecution(fixture.app, runId, { executionId: completed.id })
    assert.equal(completedRetry.status, 400)
    assert.deepEqual(await completedRetry.json(), {
      error: { code: 'invalid-state', message: 'That execution is not failed.' },
    })
    const criticRetry = await retryExecution(fixture.app, runId, { executionId: critic.id })
    assert.equal(criticRetry.status, 400)
    assert.deepEqual(await criticRetry.json(), {
      error: { code: 'invalid-state', message: 'That execution is not failed.' },
    })
    assert.equal(calls.length, callCount)
    assert.deepEqual(fixture.runs.records(runId), beforeRecords)
    assert.deepEqual(fixture.runs.events(runId), beforeEvents)
    assert.deepEqual(fixture.runs.executions(runId), beforeExecutions)
    assert.equal(fixture.runs.settled(runId), true)
  } finally {
    fixture.close()
  }
})

test('an unverifiable upstream blob fails the admitted retry without a provider call', async () => {
  let failDownstream = true
  const calls: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    calls.push(instruction)
    if (instruction === 'middle' && failDownstream) return new Response('no', { status: 500 })
    return chatResponse(`OUT:${instruction}`)
  })
  const downstreamId = '00000000-0000-4000-8000-0000000000a4'
  const tailId = '00000000-0000-4000-8000-0000000000a5'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'upstream'), runNode(downstreamId, 'middle'), runNode(tailId, 'tail')],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000e1',
            source: runNodeA,
            sourcePort: 'text',
            target: downstreamId,
            targetPort: 'text',
          },
          {
            id: '00000000-0000-4000-8000-0000000000e2',
            source: downstreamId,
            sourcePort: 'text',
            target: tailId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const upstream = executionFor(fixture.runs, runId, runNodeA)
    const middle = executionFor(fixture.runs, runId, downstreamId)
    const tail = executionFor(fixture.runs, runId, tailId)
    assert.equal(upstream.status, 'completed')
    assert.equal(middle.status, 'failed')
    assert.equal(tail.status, 'queued')
    const hash = fixture.runs
      .records(runId)
      .filter((entry) => entry.executionId === upstream.id && entry.kind === 'node-finished')
      .at(-1)?.sha256s[0]
    assert.ok(hash)
    const blobFile = join(fixture.dataDir, 'blobs', hash)
    writeFileSync(blobFile, Buffer.from('corrupt', 'utf8'))
    const callsBefore = calls.length
    const before = fixture.runs.records(runId)
    const retried = await retryExecution(fixture.app, runId, { executionId: middle.id })
    assert.equal(retried.status, 200)
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(calls.length, callsBefore)
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === middle.id)?.status, 'failed')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === tail.id)?.status, 'queued')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === upstream.id)?.status, 'completed')
    const appended = fixture.runs.records(runId).slice(before.length)
    assert.deepEqual(appended.map((entry) => [entry.kind, entry.executionId, entry.sha256s]), [
      ['node-finished', middle.id, []],
    ])
    unlinkSync(blobFile)
    const missing = await retryExecution(fixture.app, runId, { executionId: middle.id })
    assert.equal(missing.status, 200)
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(calls.length, callsBefore)
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === middle.id)?.status, 'failed')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === tail.id)?.status, 'queued')
    assert.deepEqual(fixture.runs.records(runId).slice(-1).map((entry) => [entry.kind, entry.sha256s]), [
      ['node-finished', []],
    ])
  } finally {
    fixture.close()
  }
})

test('retrying one split child leaves the other branch and critic clones', async () => {
  let failFirst = true
  let splitCalls = 0
  const prompts: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    prompts.push(instruction)
    if (instruction === 'base:0' && failFirst) {
      failFirst = false
      return new Response('no', { status: 500 })
    }
    return chatResponse(`OUT:${instruction}`, { prompt_tokens: 2, completion_tokens: 3 })
  }, withSplit((config) => {
    splitCalls += 1
    return twoWaySplit(config)
  }))
  const downstreamId = '00000000-0000-4000-8000-0000000000a4'
  try {
    await localTextRoute(fixture.app)
    const nodes = [
      runNode(runNodeA, 'upstream'),
      splitNode(),
      runNode(downstreamId, 'next'),
      {
        id: runCritic,
        typeId: 'core.critic-text',
        position: { x: 80, y: 0 },
        config: { checklist: [{ itemId: runItem, text: 'voice' }], targetNodeId: splitNodeId, bound: 0 },
      },
    ]
    const edges = [
      {
        id: '00000000-0000-4000-8000-0000000000e1',
        source: runNodeA,
        sourcePort: 'text',
        target: splitNodeId,
        targetPort: 'text',
      },
      {
        id: '00000000-0000-4000-8000-0000000000e2',
        source: splitNodeId,
        sourcePort: 'text',
        target: downstreamId,
        targetPort: 'text',
      },
    ]
    const saved = (await (await post(fixture.app, { schemaVersion: 1, nodes, edges })).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const child0 = `${splitNodeId}.0`
    const child1 = `${splitNodeId}.1`
    const down0 = `${downstreamId}.0`
    const down1 = `${downstreamId}.1`
    const executions = fixture.runs.executions(runId)
    assert.equal(executions.find((execution) => execution.id === child0)?.status, 'failed')
    assert.equal(executions.find((execution) => execution.id === child1)?.status, 'completed')
    assert.equal(executions.find((execution) => execution.id === down0)?.status, 'queued')
    assert.equal(executions.find((execution) => execution.id === down1)?.status, 'completed')
    assert.equal(executions.find((execution) => execution.id === `${runCritic}.0`)?.status, 'needs decision')
    assert.equal(executions.find((execution) => execution.id === `${runCritic}.1`)?.status, 'needs decision')
    const kept = fixture.runs.records(runId).filter((entry) => entry.executionId === child1 || entry.executionId === down1)
    const criticRecords = fixture.runs.records(runId).filter((entry) => entry.executionId?.startsWith(runCritic))
    assert.equal(splitCalls, 1)
    const openedBefore = (await (await fixture.app.request(`/runs/${runId}`)).json()) as OpenRunResult
    assert.equal(openedBefore.graphNodeStatuses[splitNodeId], 'failed')

    const retried = await retryExecution(fixture.app, runId, { executionId: child0 })
    assert.equal(retried.status, 200)
    await waitUntil(() => fixture.runs.settled(runId))
    const after = fixture.runs.executions(runId)
    assert.deepEqual(after.map((execution) => execution.id), executions.map((execution) => execution.id))
    assert.equal(after.find((execution) => execution.id === child0)?.status, 'completed')
    assert.equal(after.find((execution) => execution.id === down0)?.status, 'completed')
    assert.equal(after.find((execution) => execution.id === child1)?.status, 'completed')
    assert.equal(after.find((execution) => execution.id === down1)?.status, 'completed')
    assert.equal(after.find((execution) => execution.id === `${runCritic}.0`)?.status, 'needs decision')
    assert.equal(after.find((execution) => execution.id === `${runCritic}.1`)?.status, 'needs decision')
    assert.deepEqual(
      fixture.runs.records(runId).filter((entry) => entry.executionId === child1 || entry.executionId === down1),
      kept,
    )
    assert.deepEqual(
      fixture.runs.records(runId).filter((entry) => entry.executionId?.startsWith(runCritic)),
      criticRecords,
    )
    assert.equal(splitCalls, 1)
    assert.equal(prompts.filter((prompt) => prompt === 'base:0').length, 2)
    assert.equal(prompts.filter((prompt) => prompt === 'base:1').length, 1)
    assert.equal(prompts.filter((prompt) => prompt === 'next').length, 2)
    const opened = (await (await fixture.app.request(`/runs/${runId}`)).json()) as OpenRunResult
    assert.equal(opened.graphNodeStatuses[splitNodeId], 'completed')
    assert.equal(opened.graphNodeStatuses[downstreamId], 'completed')
    assert.equal(opened.graphNodeStatuses[runCritic], 'needs decision')
    const snapshot = opened.snapshot as { document: GraphDocument; plan: ExecutionPlan }
    assert.deepEqual(snapshot.document, saved)
    assert.deepEqual(
      snapshot.plan.edges.filter((edge) => edge.source.startsWith(splitNodeId)).map((edge) => [edge.source, edge.target]),
      [
        [child0, down0],
        [child1, down1],
      ],
    )
  } finally {
    fixture.close()
  }
})

test('a retry during a local launch waits for the snapshot permit and the open stream stays unsettled', async () => {
  let releaseB = () => {}
  let releaseRetry = () => {}
  const gateB = new Promise<void>((resolve) => {
    releaseB = resolve
  })
  const gateRetry = new Promise<void>((resolve) => {
    releaseRetry = resolve
  })
  let calls = 0
  let active = 0
  let maxActive = 0
  const fixture = runFixture(async () => {
    calls += 1
    active += 1
    maxActive = Math.max(maxActive, active)
    const current = calls
    try {
      if (current === 1) return new Response('no', { status: 500 })
      if (current === 2) {
        await gateB
        return chatResponse('second')
      }
      await gateRetry
      return chatResponse('retried')
    } finally {
      active -= 1
    }
  })
  let streamed: Promise<string> | null = null
  try {
    await localTextRoute(fixture.app, 1)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'first'), runNode(runNodeB, 'second')],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(
      () => calls === 2 && fixture.runs.executions(runId).some((execution) => execution.graphNodeId === runNodeA && execution.status === 'failed'),
    )
    const failed = executionFor(fixture.runs, runId, runNodeA)
    const running = executionFor(fixture.runs, runId, runNodeB)
    assert.equal(running.status, 'running')
    const stream = await fixture.app.request(runEventsPath(runId))
    streamed = stream.text()
    const recordsBefore = fixture.runs.records(runId)
    const refused = await retryExecution(fixture.app, runId, { executionId: running.id })
    assert.equal(refused.status, 400)
    assert.deepEqual(await refused.json(), { error: { code: 'invalid-state', message: 'That execution is not failed.' } })
    assert.deepEqual(fixture.runs.records(runId), recordsBefore)
    const admitted = await retryExecution(fixture.app, runId, { executionId: failed.id })
    assert.equal(admitted.status, 200)
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(calls, 2)
    assert.equal(fixture.runs.settled(runId), false)
    assert.equal(maxActive, 1)
    releaseB()
    await waitUntil(() => calls === 3)
    assert.equal(fixture.runs.settled(runId), false)
    assert.equal(active, 1)
    assert.equal(maxActive, 1)
    releaseRetry()
    await waitUntil(() => fixture.runs.settled(runId))
    const events = eventsFrom(await streamed)
    const statuses = events.filter((event) => event.executionId === failed.id).map((event) => event.status)
    assert.equal(statuses.includes('failed'), true)
    assert.equal(statuses.includes('running'), true)
    assert.equal(statuses.at(-1), 'completed')
    assert.equal(events.every((event) => event.runId === runId), true)
  } finally {
    releaseB()
    releaseRetry()
    await streamed?.catch(() => undefined)
    fixture.close()
  }
})

test('a restarted runner recovers completed inputs from the frozen snapshot', async () => {
  const calls: { url: string; model: string; content: string; instruction: string }[] = []
  const fetchImpl: typeof fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body)) as { model?: string; messages?: { content?: string }[] }
    const content = body.messages?.[0]?.content ?? ''
    const instruction = content.split('\n\n')[0] ?? ''
    calls.push({ url: String(input), model: body.model ?? '', content, instruction })
    if (instruction === 'middle') return new Response('no', { status: 500 })
    return chatResponse(`OUT:${instruction}`)
  }
  const dataDir = mkdtempSync(join(tmpdir(), 'orchestrator-retry-'))
  const filename = join(dataDir, 'runner.sqlite')
  const open = () => {
    const db = new Database(filename)
    const runs = createRunStore(db)
    const app = createApp({
      store: createGraphStore(db),
      origin,
      registry: loadPacks(),
      blobs: createBlobStore(db, dataDir),
      tierRoutes: createTierRouteStore(db),
      runs,
      cache: createCacheStore(db),
      fetchImpl,
    })
    return { db, app, runs }
  }
  let first = open()
  try {
    const bible = (await (await postBible(first.app, { label: 'Lore', text: 'BIBLE-TEXT' })).json()) as BibleVersion
    const exemplar = (await (await postExemplar(first.app, Buffer.from('EXEMPLAR-TEXT', 'utf8'))).json()) as ExemplarRef
    assert.equal(
      (
        await postCommand(first.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          model: 'llama',
          concurrency: 1,
        })
      ).status,
      200,
    )
    const downstreamId = '00000000-0000-4000-8000-0000000000a4'
    const saved = (await (
      await post(first.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'upstream'), runNode(downstreamId, 'middle')],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000e1',
            source: runNodeA,
            sourcePort: 'text',
            target: downstreamId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await postCommand(first.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: bible.id,
      exemplarSha256s: [exemplar.sha256],
    })
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => first.runs.settled(runId))
    const middle = executionFor(first.runs, runId, downstreamId)
    assert.equal(middle.status, 'failed')
    const priorRecords = first.runs.records(runId)
    first.db.close()
    first = open()
    assert.equal(first.runs.events(runId).length, 0)
    assert.equal(
      (
        await postCommand(first.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:9/v1',
          model: 'other',
          concurrency: 5,
        })
      ).status,
      200,
    )
    const callsBefore = calls.length
    const retried = await retryExecution(first.app, runId, { executionId: middle.id })
    assert.equal(retried.status, 200)
    await waitUntil(() => first.runs.settled(runId))
    const retryCalls = calls.slice(callsBefore)
    assert.deepEqual(retryCalls.map((call) => call.instruction), ['middle'])
    assert.equal(retryCalls[0]?.url, 'http://127.0.0.1:11434/v1/chat/completions')
    assert.equal(retryCalls[0]?.model, 'llama')
    assert.equal(retryCalls[0]?.content.includes('OUT:upstream'), true)
    assert.equal(retryCalls[0]?.content.includes('BIBLE-TEXT'), true)
    assert.equal(retryCalls[0]?.content.includes('EXEMPLAR-TEXT'), true)
    assert.deepEqual(first.runs.records(runId).slice(0, priorRecords.length), priorRecords)
    assert.equal(first.runs.executions(runId).find((execution) => execution.graphNodeId === runNodeA)?.status, 'completed')
    assert.equal(first.runs.executions(runId).find((execution) => execution.id === middle.id)?.status, 'failed')
  } finally {
    first.db.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('a stream opened after retry admission receives that attempt before the provider returns', async () => {
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let calls = 0
  const fixture = runFixture(async () => {
    calls += 1
    if (calls === 1) return new Response('no', { status: 500 })
    await gate
    return chatResponse('again')
  })
  let body: Promise<string> | null = null
  try {
    await localTextRoute(fixture.app, 1)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'again')], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const failed = executionFor(fixture.runs, runId, runNodeA)
    const admitted = await retryExecution(fixture.app, runId, { executionId: failed.id })
    assert.equal(admitted.status, 200)
    await waitUntil(() => calls === 2)
    assert.equal(fixture.runs.settled(runId), false)
    const stream = await fixture.app.request(runEventsPath(runId))
    body = stream.text()
    release()
    await waitUntil(() => fixture.runs.settled(runId))
    const statuses = eventsFrom(await body)
      .filter((event) => event.executionId === failed.id)
      .map((event) => event.status)
    assert.equal(statuses.includes('running'), true)
    assert.equal(statuses.at(-1), 'completed')
  } finally {
    release()
    await body?.catch(() => undefined)
    fixture.close()
  }
})

test('two downstream calls stay inside the snapshot concurrency after the live limit is raised', async () => {
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let sourceCalls = 0
  let downCalls = 0
  let downActive = 0
  let maxDown = 0
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'source') {
      sourceCalls += 1
      if (sourceCalls === 1) return new Response('no', { status: 500 })
      return chatResponse('OUT:source')
    }
    downCalls += 1
    downActive += 1
    maxDown = Math.max(maxDown, downActive)
    try {
      if (downCalls === 1) await gate
      return chatResponse(`OUT:${instruction}`)
    } finally {
      downActive -= 1
    }
  })
  const left = '00000000-0000-4000-8000-0000000000a4'
  const right = '00000000-0000-4000-8000-0000000000a5'
  try {
    await localTextRoute(fixture.app, 1)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'source'), runNode(left, 'left'), runNode(right, 'right')],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000e1',
            source: runNodeA,
            sourcePort: 'text',
            target: left,
            targetPort: 'text',
          },
          {
            id: '00000000-0000-4000-8000-0000000000e2',
            source: runNodeA,
            sourcePort: 'text',
            target: right,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const source = executionFor(fixture.runs, runId, runNodeA)
    assert.equal(source.status, 'failed')
    assert.equal(executionFor(fixture.runs, runId, left).status, 'queued')
    assert.equal(executionFor(fixture.runs, runId, right).status, 'queued')
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 2,
        })
      ).status,
      200,
    )
    const admitted = await retryExecution(fixture.app, runId, { executionId: source.id })
    assert.equal(admitted.status, 200)
    await waitUntil(() => downCalls === 1)
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(downCalls, 1)
    assert.equal(downActive, 1)
    assert.equal(maxDown, 1)
    release()
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(downCalls, 2)
    assert.equal(maxDown, 1)
    assert.equal(executionFor(fixture.runs, runId, left).status, 'completed')
    assert.equal(executionFor(fixture.runs, runId, right).status, 'completed')
  } finally {
    release()
    fixture.close()
  }
})

function metJudgment() {
  return JSON.stringify([
    { itemId: runItem, result: 'met', reason: null },
    { itemId: runNodeC, result: 'met', reason: null },
  ])
}

function criticNode(targetNodeId: string, bound: number, typeId = 'core.critic-text') {
  return {
    id: runCritic,
    typeId,
    position: { x: 8, y: 8 },
    config: { checklist: [{ itemId: runItem, text: 'voice' }, { itemId: runNodeC, text: 'tone' }], targetNodeId, bound },
  }
}

test('a passed checklist waits for approval and stops', async () => {
  const calls: { url: string; content: string }[] = []
  const fixture = runFixture(async (input, init) => {
    const body = JSON.parse(String(init?.body)) as { messages: { content: string }[] }
    calls.push({ url: String(input), content: body.messages[0]?.content ?? '' })
    if (calls.length === 1) return chatResponse('Draft', { prompt_tokens: 3, completion_tokens: 5, cost: 1 })
    return chatResponse(metJudgment(), { prompt_tokens: 2, completion_tokens: 4, cost: 0 })
  })
  try {
    await localTextRoute(fixture.app)
    const exemplar = (await (await postExemplar(fixture.app, Buffer.from('alpha exemplar', 'utf8'))).json()) as ExemplarRef
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 0)], edges: [] })
    ).json()) as GraphDocument
    const started = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [exemplar.sha256],
    })
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const target = executionFor(fixture.runs, runId, runNodeA)
    const critic = executionFor(fixture.runs, runId, runCritic)
    assert.equal(target.status, 'completed')
    assert.equal(critic.status, 'waiting for approval')
    assert.equal(calls.length, 2)
    assert.equal(calls[1]?.content.includes('alpha exemplar'), true)
    const events = fixture.runs.events(runId)
    assert.deepEqual(
      events.filter((event) => event.executionId === critic.id).map((event) => event.status),
      ['idle', 'validating', 'waiting for approval'],
    )
    assert.equal(events.find((event) => event.status === 'waiting for approval')?.delta, null)
    const records = fixture.runs.records(runId)
    const results = records.filter((entry) => entry.kind === 'checklist-result')
    assert.equal(results.length, 1)
    assert.deepEqual(results[0]?.rows, [
      { itemId: runItem, result: 'met', reason: null },
      { itemId: runNodeC, result: 'met', reason: null },
    ])
    const call = records.find((entry) => entry.kind === 'model-call' && entry.executionId === critic.id)
    assert.equal(call?.tier, 'text')
    assert.equal(call?.mode, 'local')
    assert.equal(call?.amount, '0')
    assert.equal(call?.tokenIn, 2)
    assert.equal(call?.tokenOut, 4)
    assert.equal(JSON.stringify(call).includes('Draft'), false)
    assert.equal(JSON.stringify(call).includes('Write'), false)
    assert.equal(JSON.stringify(fixture.runs.snapshot(runId)).includes('"spent"'), false)
    assert.equal(events.some((event) => JSON.stringify(event).includes('checklist passed')), false)
  } finally {
    fixture.close()
  }
})

test('a miss below the bound retries the same counter and the next pass stops', async () => {
  const contents: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const content = requestContent(init)
    contents.push(content)
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse(contents.filter((item) => requestStarts(item)).length === 1 ? 'Draft one' : 'Draft two')
    if (contents.filter((item) => !item.startsWith('Write')).length === 1) {
      return chatResponse(JSON.stringify([
        { itemId: 'unknown-item', result: 'other', reason: 'ignore' },
        { itemId: runItem, result: 'missed', reason: 'too sharp' },
        { itemId: runNodeC, result: 'missed', reason: '   ' },
      ]))
    }
    return chatResponse(JSON.stringify([
      { itemId: runItem, result: 'met', reason: 'kept' },
      { itemId: runNodeC, result: 'met', reason: null },
    ]))
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(runNodeB, 'next'), criticNode(runNodeA, 1)],
        edges: [{
          id: '00000000-0000-4000-8000-0000000000e1',
          source: runNodeA,
          sourcePort: 'text',
          target: runNodeB,
          targetPort: 'text',
        }],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const critic = executionFor(fixture.runs, runId, runCritic)
    const events = fixture.runs.events(runId)
    assert.deepEqual(
      events.filter((event) => event.executionId === critic.id).map((event) => [event.status, event.delta]),
      [
        ['idle', null],
        ['validating', null],
        ['retrying', 'too sharp'],
        ['validating', null],
        ['waiting for approval', null],
      ],
    )
    assert.deepEqual(
      events.filter((event) => event.graphNodeId === runNodeA).map((event) => event.status),
      ['queued', 'running', 'completed', 'retrying', 'running', 'completed'],
    )
    const results = fixture.runs.records(runId).filter((entry) => entry.kind === 'checklist-result')
    assert.equal(results.length, 2)
    assert.deepEqual(results[0]?.rows, [
      { itemId: runItem, result: 'missed', reason: 'too sharp' },
      { itemId: runNodeC, result: 'missed', reason: 'no judgment recorded' },
    ])
    assert.deepEqual(results[1]?.rows?.[0], { itemId: runItem, result: 'met', reason: null })
    assert.equal(results[0]?.sha256s[0] !== results[1]?.sha256s[0], true)
    const generators = contents.filter((content) => content.startsWith('Write'))
    assert.equal(generators.length, 2)
    assert.equal(generators[0]?.includes('too sharp'), false)
    assert.equal(generators[1]?.includes(`${runItem}\ntoo sharp`), true)
    assert.equal(generators[1]?.includes('no judgment recorded'), true)
    const spent = (fixture.runs.snapshot(runId) as { spent?: Record<string, number> }).spent
    assert.equal(spent?.[critic.id], 1)
    assert.equal(executionFor(fixture.runs, runId, runNodeB).status, 'completed')
    assert.equal(contents.filter((content) => content.startsWith('next')).length, 1)
    assert.equal(contents.filter((content) => content.startsWith('next'))[0]?.includes('Draft two'), true)
  } finally {
    fixture.close()
  }
})

function requestStarts(content: string) {
  return content.startsWith('Write')
}

test('a miss or counted failure at the bound needs a decision and does not call again', async () => {
  const contents: string[] = []
  const fixture = runFixture(async (_input, init) => {
    contents.push(requestContent(init))
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'too sharp' }]))
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 0)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(executionFor(fixture.runs, runId, runNodeA).status, 'completed')
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'needs decision')
    assert.equal(contents.length, 2)
    assert.equal(fixture.runs.events(runId).find((event) => event.status === 'needs decision')?.delta, 'too sharp')
    assert.equal(JSON.stringify(fixture.runs.snapshot(runId)).includes('"spent"'), false)
    const stored = fixture.runs.records(runId).find((entry) => entry.kind === 'checklist-result')
    assert.deepEqual(stored?.rows, [
      { itemId: runItem, result: 'missed', reason: 'too sharp' },
      { itemId: runNodeC, result: 'missed', reason: 'no judgment recorded' },
    ])
  } finally {
    fixture.close()
  }
})

test('a counted failure below the bound reruns with an empty miss list and writes no row', async () => {
  const contents: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const content = requestContent(init)
    contents.push(content)
    if (content.startsWith('Write')) {
      return chatResponse(contents.filter((item) => item.startsWith('Write')).length === 1 ? 'Draft' : 'Draft two')
    }
    if (contents.filter((item) => !item.startsWith('Write')).length === 1) return chatResponse('not-json')
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 1)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const generators = contents.filter((content) => content.startsWith('Write'))
    assert.equal(generators.length, 2)
    assert.equal(generators[1]?.includes(runItem), false)
    const results = fixture.runs.records(runId).filter((entry) => entry.kind === 'checklist-result')
    assert.equal(results.length, 1)
    assert.equal(results[0]?.rows?.every((row) => row.result === 'met' || row.reason === 'no judgment recorded'), true)
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'waiting for approval')
    const critic = executionFor(fixture.runs, runId, runCritic)
    assert.equal((fixture.runs.snapshot(runId) as { spent?: Record<string, number> }).spent?.[critic.id], 1)
  } finally {
    fixture.close()
  }
})

test('a provider failure with room records an empty finish and does not invent a row', async () => {
  const calls: string[] = []
  const fixture = runFixture(async (_input, init) => {
    calls.push(requestInstruction(init))
    if (calls.length === 1) return new Response('no', { status: 500 })
    if (calls.length === 2) return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 1)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const target = executionFor(fixture.runs, runId, runNodeA)
    const finishes = fixture.runs.records(runId).filter((entry) => entry.executionId === target.id && entry.kind === 'node-finished')
    assert.deepEqual(finishes.map((entry) => entry.sha256s.length), [0, 1])
    assert.equal(fixture.runs.records(runId).filter((entry) => entry.kind === 'checklist-result').length, 1)
    assert.equal(calls.filter((call) => call === 'Write').length, 2)
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'waiting for approval')
  } finally {
    fixture.close()
  }
})

test('a missing blob, an unset route, or a missing credential fails without a rerun or a row', async () => {
  const calls: string[] = []
  const missing = runFixture(async (input) => {
    calls.push(String(input))
    return chatResponse('no')
  })
  try {
    await localTextRoute(missing.app)
    const bible = (await (await postBible(missing.app, { label: 'Lore', text: 'BIBLE' })).json()) as BibleVersion
    const saved = (await (
      await post(missing.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 2)], edges: [] })
    ).json()) as GraphDocument
    const blob = join(missing.dataDir, 'blobs', bible.sha256)
    unlinkSync(blob)
    const started = await postCommand(missing.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: bible.id,
      exemplarSha256s: [],
    })
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => missing.runs.settled(runId))
    assert.equal(calls.length, 0)
    assert.equal(executionFor(missing.runs, runId, runNodeA).status, 'failed')
    assert.equal(executionFor(missing.runs, runId, runCritic).status, 'idle')
    assert.equal(missing.runs.records(runId).some((entry) => entry.kind === 'checklist-result'), false)
    assert.equal(JSON.stringify(missing.runs.snapshot(runId)).includes('"spent"'), false)
  } finally {
    missing.close()
  }

  const unset = runFixture(async (input) => {
    calls.push(String(input))
    return chatResponse('no')
  })
  try {
    const saved = (await (
      await post(unset.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 1)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(unset.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => unset.runs.settled(runId))
    assert.equal(executionFor(unset.runs, runId, runNodeA).status, 'failed')
    assert.equal(executionFor(unset.runs, runId, runCritic).status, 'idle')
    assert.equal(unset.runs.records(runId).some((entry) => entry.kind === 'checklist-result'), false)
  } finally {
    unset.close()
  }

  const hosted = runFixture(async (input) => {
    calls.push(String(input))
    return chatResponse('no')
  })
  try {
    assert.equal(
      (
        await postCommand(hosted.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'openrouter',
          target: 'author/model',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(hosted.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 1)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(hosted.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => hosted.runs.settled(runId))
    assert.equal(calls.filter((call) => call.includes('openrouter.ai')).length, 0)
    assert.equal(executionFor(hosted.runs, runId, runNodeA).status, 'failed')
    assert.equal(executionFor(hosted.runs, runId, runCritic).status, 'idle')
    assert.equal(JSON.stringify(hosted.runs.snapshot(runId)).includes('"spent"'), false)
  } finally {
    hosted.close()
  }
})

test('a queued downstream starts once on the latest ref and a sibling chain is not held', async () => {
  let releaseCritic = () => {}
  const gate = new Promise<void>((resolve) => {
    releaseCritic = resolve
  })
  const seen: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    seen.push(instruction)
    if (instruction === 'Write') return chatResponse('Draft one')
    if (instruction === 'sibling' || instruction === 'tail') return chatResponse('SIDE')
    if (instruction === 'next') return chatResponse('AFTER')
    await gate
    return chatResponse(metJudgment())
  })
  const sibling = '00000000-0000-4000-8000-0000000000a6'
  const tail = '00000000-0000-4000-8000-0000000000a7'
  try {
    await localTextRoute(fixture.app, 4)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          runNode(runNodeA, 'Write'),
          runNode(runNodeB, 'next'),
          runNode(sibling, 'sibling'),
          runNode(tail, 'tail'),
          criticNode(runNodeA, 0),
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000e1',
            source: runNodeA,
            sourcePort: 'text',
            target: runNodeB,
            targetPort: 'text',
          },
          {
            id: '00000000-0000-4000-8000-0000000000e2',
            source: sibling,
            sourcePort: 'text',
            target: tail,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => seen.includes('tail'))
    assert.equal(seen.includes('next'), false)
    assert.equal(executionFor(fixture.runs, runId, sibling).status, 'completed')
    releaseCritic()
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(seen.filter((item) => item === 'next').length, 1)
    assert.equal(fixture.runs.events(runId).find((event) => event.graphNodeId === runNodeB && event.status === 'running') !== undefined, true)
    const nextCall = seen.findIndex((item) => item === 'next')
    const approval = fixture.runs.events(runId).find((event) => event.status === 'waiting for approval')
    assert.ok(approval)
    assert.equal(executionFor(fixture.runs, runId, runNodeB).status, 'completed')
    assert.ok(nextCall >= 0)
  } finally {
    releaseCritic()
    fixture.close()
  }
})

test('a failed target leaves its downstream unstarted', async () => {
  const fixture = runFixture(async () => new Response('no', { status: 500 }))
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(runNodeB, 'next'), criticNode(runNodeA, 0)],
        edges: [{
          id: '00000000-0000-4000-8000-0000000000e1',
          source: runNodeA,
          sourcePort: 'text',
          target: runNodeB,
          targetPort: 'text',
        }],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(executionFor(fixture.runs, runId, runNodeA).status, 'failed')
    assert.equal(executionFor(fixture.runs, runId, runNodeB).status, 'queued')
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'needs decision')
    assert.equal(fixture.runs.records(runId).some((entry) => entry.kind === 'checklist-result'), false)
  } finally {
    fixture.close()
  }
})

test('an unset vision route fails the critic and leaves downstream queued', async () => {
  const fixture = runFixture(async () => chatResponse('unused'), (registry) => {
    registry.register({
      typeId: 'fixture.image',
      configSchema: { $schema: schemaDialect, type: 'object', additionalProperties: false, properties: {} },
      ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
      targetMediaType: null,
    })
    registry.register({
      typeId: 'fixture.sink',
      configSchema: { $schema: schemaDialect, type: 'object', additionalProperties: false, properties: {} },
      ports: [
        { id: 'image', direction: 'in', mediaType: 'image', required: true },
        { id: 'image', direction: 'out', mediaType: 'image', required: true },
      ],
      targetMediaType: null,
    })
  })
  try {
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: runNodeA, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          { id: runNodeB, typeId: 'fixture.sink', position: { x: 40, y: 0 }, config: {} },
          criticNode(runNodeA, 1, 'core.critic-vision'),
        ],
        edges: [{
          id: '00000000-0000-4000-8000-0000000000e1',
          source: runNodeA,
          sourcePort: 'image',
          target: runNodeB,
          targetPort: 'image',
        }],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(executionFor(fixture.runs, runId, runNodeA).status, 'completed')
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'failed')
    assert.equal(executionFor(fixture.runs, runId, runNodeB).status, 'queued')
    assert.equal(fixture.runs.records(runId).some((entry) => entry.kind === 'checklist-result'), false)
    assert.equal(JSON.stringify(fixture.runs.snapshot(runId)).includes('"spent"'), false)
  } finally {
    fixture.close()
  }
})

test('a critic HTTP failure below the bound reruns with an empty miss list', async () => {
  const contents: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const content = requestContent(init)
    contents.push(content)
    if (content.startsWith('Write')) {
      return chatResponse(contents.filter((item) => item.startsWith('Write')).length === 1 ? 'Draft' : 'Draft two')
    }
    if (contents.filter((item) => !item.startsWith('Write')).length === 1) return new Response('no', { status: 500 })
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 1)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const generators = contents.filter((content) => content.startsWith('Write'))
    assert.equal(generators.length, 2)
    assert.equal(generators[1]?.includes(runItem), false)
    const results = fixture.runs.records(runId).filter((entry) => entry.kind === 'checklist-result')
    assert.equal(results.length, 1)
    assert.equal(results[0]?.rows?.every((row) => row.result === 'met'), true)
    const critic = executionFor(fixture.runs, runId, runCritic)
    assert.equal((fixture.runs.snapshot(runId) as { spent?: Record<string, number> }).spent?.[critic.id], 1)
  } finally {
    fixture.close()
  }
})

test('unparseable critic text at the bound needs a decision and stores no row', async () => {
  const contents: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const content = requestContent(init)
    contents.push(content)
    if (content.startsWith('Write')) return chatResponse('Draft')
    return chatResponse('not-json')
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 0)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(contents.filter((content) => !content.startsWith('Write')).length, 1)
    assert.equal(executionFor(fixture.runs, runId, runNodeA).status, 'completed')
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'needs decision')
    assert.equal(fixture.runs.records(runId).some((entry) => entry.kind === 'checklist-result'), false)
    assert.equal(JSON.stringify(fixture.runs.snapshot(runId)).includes('"spent"'), false)
  } finally {
    fixture.close()
  }
})

test('a known item with another result reruns with an empty miss list and stores no row', async () => {
  const contents: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const content = requestContent(init)
    contents.push(content)
    if (content.startsWith('Write')) {
      return chatResponse(contents.filter((item) => item.startsWith('Write')).length === 1 ? 'Draft' : 'Draft two')
    }
    if (contents.filter((item) => !item.startsWith('Write')).length === 1) {
      return chatResponse(JSON.stringify([
        { itemId: runItem, result: 'partial', reason: 'close' },
        { itemId: runNodeC, result: 'met', reason: null },
      ]))
    }
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 1)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const generators = contents.filter((content) => content.startsWith('Write'))
    assert.equal(generators.length, 2)
    assert.equal(generators[1]?.includes(runItem), false)
    const results = fixture.runs.records(runId).filter((entry) => entry.kind === 'checklist-result')
    assert.equal(results.length, 1)
    assert.equal(results[0]?.rows?.every((row) => row.result === 'met'), true)
    const critic = executionFor(fixture.runs, runId, runCritic)
    assert.equal((fixture.runs.snapshot(runId) as { spent?: Record<string, number> }).spent?.[critic.id], 1)
  } finally {
    fixture.close()
  }
})

test('a split clone judges only its child, vision uses the vision tier, and retry leaves the critic', async () => {
  const calls: { url: string; content: unknown }[] = []
  const fixture = runFixture(async (input, init) => {
    const body = JSON.parse(String(init?.body)) as { messages: { content: unknown }[] }
    calls.push({ url: String(input), content: body.messages[0]?.content })
    const content = typeof body.messages[0]?.content === 'string' ? body.messages[0].content : ''
    if (content.startsWith('OUT:base:0')) {
      return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'left only' }]))
    }
    if (content.startsWith('OUT:')) return chatResponse(metJudgment())
    return chatResponse(`OUT:${requestInstruction(init)}`)
  }, withSplit((config) => twoWaySplit(config)))
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [splitNode(), criticNode(splitNodeId, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const results = fixture.runs.records(runId).filter((entry) => entry.kind === 'checklist-result')
    const child0 = `${splitNodeId}.0`
    const child1 = `${splitNodeId}.1`
    const hash0 = fixture.runs.records(runId).find((entry) => entry.executionId === child0 && entry.kind === 'node-finished')?.sha256s[0]
    const hash1 = fixture.runs.records(runId).find((entry) => entry.executionId === child1 && entry.kind === 'node-finished')?.sha256s[0]
    assert.equal(results.find((entry) => entry.executionId === `${runCritic}.0`)?.sha256s[0], hash0)
    assert.equal(results.find((entry) => entry.executionId === `${runCritic}.1`)?.sha256s[0], hash1)
    assert.notEqual(hash0, hash1)
    assert.equal(results.find((entry) => entry.executionId === `${runCritic}.0`)?.rows?.[0]?.reason, 'left only')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === `${runCritic}.0`)?.status, 'needs decision')
    assert.equal(fixture.runs.executions(runId).find((execution) => execution.id === `${runCritic}.1`)?.status, 'waiting for approval')
  } finally {
    fixture.close()
  }

  const visionCalls: { url: string; content: unknown }[] = []
  const vision = runFixture(async (input, init) => {
    const body = JSON.parse(String(init?.body)) as { messages: { content: unknown }[] }
    visionCalls.push({ url: String(input), content: body.messages[0]?.content })
    return chatResponse(metJudgment())
  }, (registry) => {
    registry.register({
      typeId: 'fixture.image',
      configSchema: { $schema: schemaDialect, type: 'object', additionalProperties: false, properties: {} },
      ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
      targetMediaType: null,
    })
  })
  try {
    assert.equal(
      (
        await postCommand(vision.app, graphCommands.setTierRoute.path, {
          tier: 'vision',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          model: 'vision-model',
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await postCommand(vision.app, graphCommands.setTierRoute.path, {
          tier: 'text',
          mode: 'local',
          target: 'http://127.0.0.1:9/v1',
          model: 'text-model',
        })
      ).status,
      200,
    )
    const png = (await (await postExemplar(vision.app, pngBytes('shot'))).json()) as ExemplarRef
    const types = (await (await vision.app.request('/node-types')).json()) as { nodeTypes: { typeId: string }[] }
    assert.equal(types.nodeTypes.some((entry) => entry.typeId === 'game.pixel'), true)
    assert.equal(types.nodeTypes.some((entry) => entry.typeId === 'game.portrait'), true)
    const saved = (await (
      await post(vision.app, {
        schemaVersion: 1,
        nodes: [
          { id: runNodeA, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          criticNode(runNodeA, 0, 'core.critic-vision'),
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await postCommand(vision.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [png.sha256],
    })
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => vision.runs.settled(runId))
    assert.equal(visionCalls.length, 1)
    assert.equal(visionCalls[0]?.url, 'http://127.0.0.1:11434/v1/chat/completions')
    const content = visionCalls[0]?.content as { type?: string; text?: string; image_url?: { url: string } }[]
    assert.ok(Array.isArray(content))
    const images = content.filter((part) => typeof part.image_url?.url === 'string')
    const prompt = content.find((part) => part.type === 'text')
    assert.equal(images.length, 2)
    assert.ok(prompt?.text)
    assert.equal(prompt.text.includes(runItem), true)
    assert.equal(prompt.text.includes('voice'), true)
    const targetHash = vision.runs
      .records(runId)
      .find((entry) => entry.kind === 'node-finished' && entry.sha256s.length === 1)?.sha256s[0]
    assert.ok(targetHash)
    const targetBytes = Buffer.from(await (await vision.app.request(`/blobs/${targetHash}`)).arrayBuffer())
    const decoded = images.map((part) => Buffer.from((part.image_url?.url ?? '').slice('data:image/png;base64,'.length), 'base64'))
    assert.deepEqual(decoded[0], targetBytes)
    assert.deepEqual(decoded[1], pngBytes('shot'))
    const call = vision.runs.records(runId).find((entry) => entry.kind === 'model-call')
    assert.equal(call?.tier, 'vision')
    assert.equal(call?.mode, 'local')
    assert.equal(JSON.stringify(call).includes('vision-model'), false)
    assert.equal(executionFor(vision.runs, runId, runCritic).status, 'waiting for approval')
  } finally {
    vision.close()
  }

  const retryCalls: string[] = []
  const retry = runFixture(async (_input, init) => {
    retryCalls.push(requestInstruction(init))
    if (retryCalls.length === 1) return new Response('no', { status: 500 })
    return chatResponse('Draft')
  })
  try {
    await localTextRoute(retry.app)
    const saved = (await (
      await post(retry.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 0)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(retry.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => retry.runs.settled(runId))
    const critic = executionFor(retry.runs, runId, runCritic)
    const before = retry.runs.records(runId).filter((entry) => entry.executionId === critic.id)
    assert.equal(critic.status, 'needs decision')
    const retried = await retryExecution(retry.app, runId, { executionId: executionFor(retry.runs, runId, runNodeA).id })
    assert.equal(retried.status, 200)
    await waitUntil(() => retry.runs.settled(runId))
    assert.equal(executionFor(retry.runs, runId, runNodeA).status, 'completed')
    assert.equal(executionFor(retry.runs, runId, runCritic).status, 'needs decision')
    assert.deepEqual(retry.runs.records(runId).filter((entry) => entry.executionId === critic.id), before)
  } finally {
    retry.close()
  }
})

test('core.critic-vision sends the checklist prompt and parses fenced JSON', async () => {
  const calls: { type?: string; text?: string; image_url?: { url: string } }[][] = []
  const fixture = runFixture(async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as {
      messages: { content: { type?: string; text?: string; image_url?: { url: string } }[] }[]
    }
    const content = body.messages[0]?.content ?? []
    calls.push(content)
    const rows = [
      { itemId: runItem, result: 'met', reason: null },
      { itemId: runNodeC, result: 'met', reason: null },
    ]
    return chatResponse(`<think>\nlooking at the portrait\n</think>\n\`\`\`json\n${JSON.stringify(rows)}\n\`\`\``)
  }, (registry) => {
    registry.register({
      typeId: 'fixture.image',
      configSchema: { $schema: schemaDialect, type: 'object', additionalProperties: false, properties: {} },
      ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
      targetMediaType: null,
    })
  })
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'vision',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          model: 'vision-model',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: runNodeA, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          criticNode(runNodeA, 0, 'core.critic-vision'),
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(calls.length, 1)
    const content = calls[0] ?? []
    const image = content.find((part) => part.type === 'image_url')
    const prompt = content.find((part) => part.type === 'text')
    assert.equal(image?.image_url?.url.startsWith('data:image/png;base64,'), true)
    assert.ok(prompt?.text)
    assert.equal(prompt.text.includes('Evaluate the candidate output against every checklist item below.'), true)
    assert.equal(prompt.text.includes(`${runItem}: voice`), true)
    assert.equal(prompt.text.includes(`${runNodeC}: tone`), true)
    assert.equal(prompt.text.includes('Respond with a JSON array only'), true)
    const results = fixture.runs.records(runId).filter((entry) => entry.kind === 'checklist-result')
    assert.equal(results.length, 1)
    assert.deepEqual(results[0]?.rows, [
      { itemId: runItem, result: 'met', reason: null },
      { itemId: runNodeC, result: 'met', reason: null },
    ])
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'waiting for approval')
    assert.equal(
      fixture.runs.records(runId).some((entry) => JSON.stringify(entry).includes('not valid checklist JSON')),
      false,
    )
  } finally {
    fixture.close()
  }
})

function decideExecution(app: ReturnType<typeof createApp>, runId: string, body: unknown) {
  return postCommand(app, decideRunPath(runId), body)
}

function exportRun(app: ReturnType<typeof createApp>, runId: string, body: unknown) {
  return postCommand(app, exportRunPath(runId), body)
}

function editAndRerun(app: ReturnType<typeof createApp>, runId: string, body: unknown) {
  return postCommand(app, editAndRerunPath(runId), body)
}

function raiseTheBound(app: ReturnType<typeof createApp>, runId: string, body: unknown) {
  return postCommand(app, raiseTheBoundPath(runId), body)
}

async function needsDecisionRun(
  fixture: ReturnType<typeof runFixture>,
  bound = 0,
): Promise<{ runId: string; target: { id: string; status: string }; critic: { id: string; status: string }; sha256: string }> {
  await localTextRoute(fixture.app)
  const saved = (await (
    await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, bound)], edges: [] })
  ).json()) as GraphDocument
  const started = await startSaved(fixture.app, saved.id)
  const { runId } = (await started.json()) as { runId: string }
  await waitUntil(() => fixture.runs.settled(runId))
  const target = executionFor(fixture.runs, runId, runNodeA)
  const critic = executionFor(fixture.runs, runId, runCritic)
  assert.equal(critic.status, 'needs decision')
  const finished = fixture.runs.records(runId).filter((entry) => entry.kind === 'node-finished' && entry.executionId === target.id).at(-1)
  const sha256 = finished?.sha256s[0]
  assert.ok(sha256)
  return { runId, target, critic, sha256 }
}

test('reject appends a gate-decision, idles the pair, and leaves a sibling untouched', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'too sharp' }]))
  })
  try {
    const siblingId = '00000000-0000-4000-8000-0000000000b2'
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(siblingId, 'Sibling'), criticNode(runNodeA, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const target = executionFor(fixture.runs, runId, runNodeA)
    const critic = executionFor(fixture.runs, runId, runCritic)
    const sibling = executionFor(fixture.runs, runId, siblingId)
    assert.equal(critic.status, 'needs decision')
    assert.equal(sibling.status, 'completed')
    const sha256 = fixture.runs.records(runId).filter((entry) => entry.kind === 'node-finished' && entry.executionId === target.id).at(-1)?.sha256s[0]
    assert.ok(sha256)
    const before = fixture.runs.records(runId)
    const graphBefore = JSON.stringify(fixture.store.open(saved.id))
    const decided = await decideExecution(fixture.app, runId, {
      executionId: target.id,
      sha256,
      action: 'reject',
    })
    assert.equal(decided.status, 200)
    assert.equal(executionFor(fixture.runs, runId, runNodeA).status, 'idle')
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'idle')
    assert.equal(executionFor(fixture.runs, runId, siblingId).status, 'completed')
    const appended = fixture.runs.records(runId).slice(before.length)
    assert.equal(appended.length, 1)
    assert.equal(appended[0]?.kind, 'gate-decision')
    assert.equal(appended[0]?.action, 'reject')
    assert.deepEqual(appended[0]?.sha256s, [sha256])
    assert.equal(appended[0]?.executionId, target.id)
    assert.equal(fixture.blobs.read(sha256).bytes.length > 0, true)
    assert.equal(JSON.stringify(fixture.store.open(saved.id)), graphBefore)
    assert.deepEqual(
      before.map((entry) => ({ kind: entry.kind, seq: entry.seq, sha256s: entry.sha256s })),
      fixture.runs.records(runId).slice(0, before.length).map((entry) => ({ kind: entry.kind, seq: entry.seq, sha256s: entry.sha256s })),
    )
    assert.equal(fixture.runs.events(runId).filter((event) => event.status === 'idle' && event.executionId === target.id).length >= 1, true)
    const opened = await fixture.app.request(`/runs/${runId}`)
    assert.equal(opened.status, 200)
    const parsed = openRunResultSchema.safeParse(await opened.json())
    assert.equal(parsed.success, true)
    const gate = parsed.success
      ? parsed.data.records.filter((entry) => entry.kind === 'gate-decision').at(-1)
      : undefined
    assert.equal(gate?.action, 'reject')
    assert.deepEqual(gate?.sha256s, [sha256])
    assert.equal(gate?.executionId, target.id)
  } finally {
    fixture.close()
  }
})

test('accept and a bad checksum are refused without append or status change', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'too sharp' }]))
  })
  try {
    const ready = await needsDecisionRun(fixture)
    const before = fixture.runs.records(ready.runId)
    const statuses = fixture.runs.executions(ready.runId).map((execution) => [execution.id, execution.status])
    const accept = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'accept',
    })
    assert.equal(accept.status, 400)
    assert.equal((await accept.json() as { error: { code: string } }).error.code, 'invalid-state')
    const bad = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: 'ef'.repeat(32),
      action: 'reject',
    })
    assert.equal(bad.status, 400)
    assert.equal((await bad.json() as { error: { code: string } }).error.code, 'checksum-mismatch')
    assert.deepEqual(
      fixture.runs.executions(ready.runId).map((execution) => [execution.id, execution.status]),
      statuses,
    )
    assert.equal(fixture.runs.records(ready.runId).length, before.length)
  } finally {
    fixture.close()
  }
})

test('edit and rerun updates the snapshot, keeps spent, and restarts the critic', async () => {
  let writes = 0
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write' || instruction === 'Rewrite') {
      writes += 1
      return chatResponse(writes === 1 ? 'Draft one' : 'Draft two')
    }
    if (writes === 1) return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'too sharp' }]))
    return chatResponse(metJudgment())
  })
  try {
    const ready = await needsDecisionRun(fixture, 0)
    const spentBefore = (fixture.runs.snapshot(ready.runId) as { spent?: Record<string, number> }).spent
    const graphBefore = JSON.stringify(fixture.store.open((fixture.runs.snapshot(ready.runId) as { document: GraphDocument }).document.id))
    const snapshotBefore = JSON.stringify(fixture.runs.snapshot(ready.runId))
    const invalid = await editAndRerun(fixture.app, ready.runId, {
      executionId: ready.target.id,
      config: { instruction: 'missing-kind' },
    })
    assert.equal(invalid.status, 400)
    assert.equal(JSON.stringify(fixture.runs.snapshot(ready.runId)), snapshotBefore)
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, 'needs decision')
    const edited = await editAndRerun(fixture.app, ready.runId, {
      executionId: ready.target.id,
      config: { kind: 'lore', instruction: 'Rewrite' },
      checklist: [
        { itemId: runItem, text: 'voice revised' },
        { itemId: runNodeC, text: 'tone revised' },
      ],
    })
    assert.equal(edited.status, 200)
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, 'retrying')
    await waitUntil(() => fixture.runs.settled(ready.runId))
    const snapshot = fixture.runs.snapshot(ready.runId) as {
      plan: ExecutionPlan
      spent?: Record<string, number>
      document: GraphDocument
    }
    const targetConfig = snapshot.plan.executions.find((execution) => execution.id === ready.target.id)?.config
    const criticConfig = snapshot.plan.executions.find((execution) => execution.id === ready.critic.id)?.config
    assert.deepEqual(targetConfig, { kind: 'lore', instruction: 'Rewrite' })
    assert.deepEqual(criticConfig?.checklist, [
      { itemId: runItem, text: 'voice revised' },
      { itemId: runNodeC, text: 'tone revised' },
    ])
    assert.deepEqual(snapshot.spent, spentBefore)
    assert.equal(JSON.stringify(fixture.store.open(snapshot.document.id)), graphBefore)
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, 'waiting for approval')
    assert.equal(writes, 2)
    const criticId = await editAndRerun(fixture.app, ready.runId, {
      executionId: ready.critic.id,
      config: { kind: 'lore', instruction: 'no' },
    })
    assert.equal(criticId.status, 400)
  } finally {
    fixture.close()
  }
})

test('raise the bound updates the critic snapshot, keeps spent, and reruns the pair', async () => {
  let writes = 0
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') {
      writes += 1
      return chatResponse(writes === 1 ? 'Draft one' : 'Draft two')
    }
    if (writes === 1) return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'too sharp' }]))
    return chatResponse(metJudgment())
  })
  try {
    const ready = await needsDecisionRun(fixture, 0)
    const spentBefore = (fixture.runs.snapshot(ready.runId) as { spent?: Record<string, number> }).spent?.[ready.critic.id] ?? 0
    const graphBefore = JSON.stringify(fixture.store.open((fixture.runs.snapshot(ready.runId) as { document: GraphDocument }).document.id))
    const raised = await raiseTheBound(fixture.app, ready.runId, {
      executionId: ready.critic.id,
      bound: 1,
    })
    assert.equal(raised.status, 200)
    await waitUntil(() => fixture.runs.settled(ready.runId))
    const snapshot = fixture.runs.snapshot(ready.runId) as {
      plan: ExecutionPlan
      spent?: Record<string, number>
      document: GraphDocument
    }
    const bound = snapshot.plan.executions.find((execution) => execution.id === ready.critic.id)?.config.bound
    assert.equal(bound, 1)
    assert.equal(snapshot.spent?.[ready.critic.id] ?? 0, spentBefore)
    assert.equal(JSON.stringify(fixture.store.open(snapshot.document.id)), graphBefore)
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, 'waiting for approval')
    assert.equal(writes, 2)
    const refused = await raiseTheBound(fixture.app, ready.runId, {
      executionId: ready.target.id,
      bound: 2,
    })
    assert.equal(refused.status, 400)
    const negative = await raiseTheBound(fixture.app, ready.runId, {
      executionId: ready.critic.id,
      bound: -1,
    })
    assert.equal(negative.status, 400)
    assert.equal(
      (fixture.runs.snapshot(ready.runId) as { plan: ExecutionPlan }).plan.executions.find(
        (execution) => execution.id === ready.critic.id,
      )?.config.bound,
      1,
    )
  } finally {
    fixture.close()
  }
})

async function waitingForApprovalRun(
  fixture: ReturnType<typeof runFixture>,
): Promise<{ runId: string; target: { id: string; status: string }; critic: { id: string; status: string }; sha256: string; graphId: string }> {
  await localTextRoute(fixture.app)
  const saved = (await (
    await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 0)], edges: [] })
  ).json()) as GraphDocument
  const started = await startSaved(fixture.app, saved.id)
  const { runId } = (await started.json()) as { runId: string }
  await waitUntil(() => fixture.runs.settled(runId))
  const target = executionFor(fixture.runs, runId, runNodeA)
  const critic = executionFor(fixture.runs, runId, runCritic)
  assert.equal(critic.status, 'waiting for approval')
  const sha256 = fixture.runs.records(runId).filter((entry) => entry.kind === 'node-finished' && entry.executionId === target.id).at(-1)?.sha256s[0]
  assert.ok(sha256)
  return { runId, target, critic, sha256, graphId: saved.id }
}

test('accept appends a gate-decision and leaves statuses and the graph unchanged', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    const before = fixture.runs.records(ready.runId)
    const graphBefore = JSON.stringify(fixture.store.open(ready.graphId))
    const statuses = fixture.runs.executions(ready.runId).map((execution) => [execution.id, execution.status])
    const accepted = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'accept',
    })
    assert.equal(accepted.status, 200)
    assert.deepEqual(
      fixture.runs.executions(ready.runId).map((execution) => [execution.id, execution.status]),
      statuses,
    )
    assert.equal(executionFor(fixture.runs, ready.runId, runNodeA).status, 'completed')
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, 'waiting for approval')
    const appended = fixture.runs.records(ready.runId).slice(before.length)
    assert.equal(appended.length, 1)
    assert.equal(appended[0]?.kind, 'gate-decision')
    assert.equal(appended[0]?.action, 'accept')
    assert.deepEqual(appended[0]?.sha256s, [ready.sha256])
    assert.equal(appended[0]?.executionId, ready.target.id)
    assert.equal(fixture.blobs.read(ready.sha256).bytes.length > 0, true)
    assert.equal(JSON.stringify(fixture.store.open(ready.graphId)), graphBefore)
    const duplicate = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'accept',
    })
    assert.equal(duplicate.status, 200)
    assert.equal(fixture.runs.records(ready.runId).length, before.length + 1)
    assert.deepEqual(
      fixture.runs.executions(ready.runId).map((execution) => [execution.id, execution.status]),
      statuses,
    )
  } finally {
    fixture.close()
  }
})

test('accept without an all-met pass is refused at waiting for approval', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'too sharp' }]))
  })
  try {
    const ready = await needsDecisionRun(fixture)
    fixture.runs.setStatus(ready.runId, ready.target.id, 'completed')
    fixture.runs.setStatus(ready.runId, ready.critic.id, 'waiting for approval')
    const before = fixture.runs.records(ready.runId)
    const statuses = fixture.runs.executions(ready.runId).map((execution) => [execution.id, execution.status])
    const accept = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'accept',
    })
    assert.equal(accept.status, 400)
    assert.equal((await accept.json() as { error: { code: string } }).error.code, 'invalid-state')
    assert.equal(fixture.runs.records(ready.runId).length, before.length)
    assert.equal(
      fixture.runs.records(ready.runId).some((entry) => entry.kind === 'gate-decision'),
      false,
    )
    assert.deepEqual(
      fixture.runs.executions(ready.runId).map((execution) => [execution.id, execution.status]),
      statuses,
    )
  } finally {
    fixture.close()
  }
})

test('reject at waiting for approval idles the pair, and reject after accept wins', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const siblingId = '00000000-0000-4000-8000-0000000000b2'
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(siblingId, 'Sibling'), criticNode(runNodeA, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const target = executionFor(fixture.runs, runId, runNodeA)
    const critic = executionFor(fixture.runs, runId, runCritic)
    const sibling = executionFor(fixture.runs, runId, siblingId)
    assert.equal(critic.status, 'waiting for approval')
    assert.equal(sibling.status, 'completed')
    const sha256 = fixture.runs.records(runId).filter((entry) => entry.kind === 'node-finished' && entry.executionId === target.id).at(-1)?.sha256s[0]
    assert.ok(sha256)
    const accepted = await decideExecution(fixture.app, runId, {
      executionId: target.id,
      sha256,
      action: 'accept',
    })
    assert.equal(accepted.status, 200)
    const before = fixture.runs.records(runId)
    const rejected = await decideExecution(fixture.app, runId, {
      executionId: target.id,
      sha256,
      action: 'reject',
    })
    assert.equal(rejected.status, 200)
    assert.equal(executionFor(fixture.runs, runId, runNodeA).status, 'idle')
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'idle')
    assert.equal(executionFor(fixture.runs, runId, siblingId).status, 'completed')
    const appended = fixture.runs.records(runId).slice(before.length)
    assert.equal(appended.length, 1)
    assert.equal(appended[0]?.kind, 'gate-decision')
    assert.equal(appended[0]?.action, 'reject')
    assert.equal(fixture.blobs.read(sha256).bytes.length > 0, true)
    const refused = await decideExecution(fixture.app, runId, {
      executionId: target.id,
      sha256,
      action: 'accept',
    })
    assert.equal(refused.status, 400)
    assert.equal((await refused.json() as { error: { code: string } }).error.code, 'invalid-state')
    assert.equal(executionFor(fixture.runs, runId, runNodeA).status, 'idle')
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'idle')
  } finally {
    fixture.close()
  }
})

test('edit and rerun from idle after gate reject keeps spent and the rejected checksum ineligible', async () => {
  let writes = 0
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write' || instruction === 'Rewrite') {
      writes += 1
      return chatResponse('Draft one')
    }
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    const rejectedHash = ready.sha256
    const spentBefore = (fixture.runs.snapshot(ready.runId) as { spent?: Record<string, number> }).spent
    const rejected = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'reject',
    })
    assert.equal(rejected.status, 200)
    assert.equal(executionFor(fixture.runs, ready.runId, runNodeA).status, 'idle')
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, 'idle')
    const edited = await editAndRerun(fixture.app, ready.runId, {
      executionId: ready.target.id,
      config: { kind: 'lore', instruction: 'Rewrite' },
      checklist: [
        { itemId: runItem, text: 'voice revised' },
        { itemId: runNodeC, text: 'tone revised' },
      ],
    })
    assert.equal(edited.status, 200)
    await waitUntil(() => fixture.runs.settled(ready.runId))
    const snapshot = fixture.runs.snapshot(ready.runId) as {
      plan: ExecutionPlan
      spent?: Record<string, number>
    }
    assert.deepEqual(snapshot.plan.executions.find((execution) => execution.id === ready.target.id)?.config, {
      kind: 'lore',
      instruction: 'Rewrite',
    })
    assert.deepEqual(snapshot.spent, spentBefore)
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, 'waiting for approval')
    assert.equal(writes, 2)
    const republished = fixture.runs
      .records(ready.runId)
      .filter((entry) => entry.kind === 'node-finished' && entry.executionId === ready.target.id)
      .at(-1)?.sha256s[0]
    assert.equal(republished, rejectedHash)
    assert.equal(
      fixture.runs
        .records(ready.runId)
        .filter(
          (entry) =>
            entry.kind === 'checklist-result' &&
            entry.sha256s.includes(rejectedHash) &&
            entry.rows?.every((row) => row.result === 'met'),
        ).length >= 1,
      true,
    )
    const beforeAccept = fixture.runs.records(ready.runId)
    const acceptSame = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: rejectedHash,
      action: 'accept',
    })
    assert.equal(acceptSame.status, 400)
    assert.equal((await acceptSame.json() as { error: { code: string } }).error.code, 'invalid-state')
    assert.equal(fixture.runs.records(ready.runId).length, beforeAccept.length)
    assert.equal(
      fixture.runs.records(ready.runId).filter((entry) => entry.kind === 'gate-decision' && entry.action === 'accept').length,
      0,
    )
    const criticId = await editAndRerun(fixture.app, ready.runId, {
      executionId: ready.critic.id,
      config: { kind: 'lore', instruction: 'no' },
    })
    assert.equal(criticId.status, 400)
  } finally {
    fixture.close()
  }
})

test('decide refuses unknown ids and idle accept without a prior approval gate', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    const missing = await decideExecution(fixture.app, ready.runId, {
      executionId: '00000000-0000-4000-8000-000000000099',
      sha256: ready.sha256,
      action: 'reject',
    })
    assert.equal(missing.status, 404)
    const unknownRun = await decideExecution(fixture.app, '00000000-0000-4000-8000-000000000098', {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'reject',
    })
    assert.equal(unknownRun.status, 404)
    await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'reject',
    })
    const idleAccept = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'accept',
    })
    assert.equal(idleAccept.status, 400)
    assert.equal((await idleAccept.json() as { error: { code: string } }).error.code, 'invalid-state')
  } finally {
    fixture.close()
  }
})

test("cache table is the only new sqlite table beside existing stores", () => {
  const fixture = runFixture(async () => chatResponse("Draft"))
  try {
    const tables = fixture.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as { name: string }[]
    assert.equal(tables.some((table) => table.name === "cache"), true)
    assert.deepEqual(
      tables.filter((table) => table.name === "cache"),
      [{ name: "cache" }],
    )
  } finally {
    fixture.close()
  }
})

test("generator first complete writes cache and a later Start hits without a model call", async () => {
  let calls = 0
  const fixture = runFixture(async (_input, init) => {
    calls += 1
    return chatResponse(`OUT:${requestInstruction(init)}`)
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, "Write")], edges: [] })
    ).json()) as GraphDocument
    const first = await startSaved(fixture.app, saved.id)
    const firstId = ((await first.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(firstId))
    assert.equal(executionFor(fixture.runs, firstId, runNodeA).status, "completed")
    assert.equal(calls, 1)
    const finished = fixture.runs.records(firstId).find((entry) => entry.kind === "node-finished")
    assert.ok(finished?.sha256s[0])

    const second = await startSaved(fixture.app, saved.id)
    const secondId = ((await second.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(secondId))
    assert.equal(calls, 1)
    assert.equal(executionFor(fixture.runs, secondId, runNodeA).status, "cached")
    const records = fixture.runs.records(secondId).filter((entry) => entry.executionId === executionFor(fixture.runs, secondId, runNodeA).id)
    assert.deepEqual(
      records.map((entry) => entry.kind),
      ["node-started", "cache-hit"],
    )
    const hit = records.find((entry) => entry.kind === "cache-hit")
    assert.equal(hit?.amount, "0")
    assert.equal(hit?.currency, null)
    assert.deepEqual(hit?.sha256s, finished?.sha256s)
    assert.equal(records.some((entry) => entry.kind === "model-call"), false)
    const event = fixture.runs.events(secondId).find((item) => item.status === "cached")
    assert.equal(event?.delta, "Cached. No model call.")
    const opened = await fixture.app.request(`/runs/${secondId}`)
    assert.equal(opened.status, 200)
    const parsed = openRunResultSchema.safeParse(await opened.json())
    assert.equal(parsed.success, true)
    assert.equal(parsed.success && parsed.data.records.some((entry) => entry.kind === "cache-hit"), true)
  } finally {
    fixture.close()
  }
})

test('bypassCache reruns the graph and the next Start reads the rewritten cache entry', async () => {
  let calls = 0
  const fixture = runFixture(async () => {
    calls += 1
    return chatResponse(calls === 1 ? 'one' : 'two')
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write')], edges: [] })
    ).json()) as GraphDocument
    const first = await startSaved(fixture.app, saved.id)
    const firstId = ((await first.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(firstId))
    const firstSha = fixture.runs.records(firstId).find((entry) => entry.kind === 'node-finished')?.sha256s[0]
    assert.equal(calls, 1)

    const forced = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [],
      bypassCache: true,
    })
    assert.equal(forced.status, 200)
    const forcedId = ((await forced.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(forcedId))
    assert.equal(calls, 2)
    assert.equal(executionFor(fixture.runs, forcedId, runNodeA).status, 'completed')
    const forcedSha = fixture.runs.records(forcedId).find((entry) => entry.kind === 'node-finished')?.sha256s[0]
    assert.notEqual(forcedSha, firstSha)
    assert.equal(fixture.runs.records(forcedId).find((entry) => entry.kind === 'pin')?.cacheBypassed, true)
    const listed = runListSchema.parse(await (await fixture.app.request(listRunsPath(saved.id))).json())
    assert.equal(listed.runs.find((run) => run.id === forcedId)?.cacheBypassed, true)
    assert.equal(listed.runs.find((run) => run.id === firstId)?.cacheBypassed, undefined)

    const third = await startSaved(fixture.app, saved.id)
    const thirdId = ((await third.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(thirdId))
    assert.equal(calls, 2)
    assert.equal(executionFor(fixture.runs, thirdId, runNodeA).status, 'cached')
    assert.deepEqual(
      fixture.runs.records(thirdId).find((entry) => entry.kind === 'cache-hit')?.sha256s,
      [forcedSha],
    )
    assert.equal(openRunResultSchema.safeParse(await (await fixture.app.request(`/runs/${forcedId}`)).json()).success, true)
  } finally {
    fixture.close()
  }
})

test('bypassNodeIds reruns that node and a downstream node when its output hash changes', async () => {
  const calls: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    calls.push(instruction)
    const n = calls.filter((item) => item === instruction).length
    return chatResponse(`${instruction}-${n}`)
  })
  const side = '00000000-0000-4000-8000-0000000000a6'
  const down = '00000000-0000-4000-8000-0000000000a7'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(runNodeB, 'Next'), runNode(down, 'After'), runNode(side, 'Side')],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000b1',
            source: runNodeA,
            sourcePort: 'text',
            target: runNodeB,
            targetPort: 'text',
          },
          {
            id: '00000000-0000-4000-8000-0000000000b2',
            source: runNodeB,
            sourcePort: 'text',
            target: down,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const first = await startSaved(fixture.app, saved.id)
    const firstId = ((await first.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(firstId))
    assert.equal(calls.length, 4)

    const forced = await postCommand(fixture.app, graphCommands.startRun.path, {
      graphId: saved.id,
      bibleVersionId: null,
      exemplarSha256s: [],
      bypassNodeIds: [runNodeB],
    })
    assert.equal(forced.status, 200)
    const forcedId = ((await forced.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(forcedId))
    assert.deepEqual(
      calls.filter((item) => item === 'Write'),
      ['Write'],
    )
    assert.deepEqual(
      calls.filter((item) => item === 'Side'),
      ['Side'],
    )
    assert.deepEqual(
      calls.filter((item) => item === 'Next'),
      ['Next', 'Next'],
    )
    assert.deepEqual(
      calls.filter((item) => item === 'After'),
      ['After', 'After'],
    )
    assert.equal(executionFor(fixture.runs, forcedId, runNodeA).status, 'cached')
    assert.equal(executionFor(fixture.runs, forcedId, side).status, 'cached')
    assert.equal(executionFor(fixture.runs, forcedId, runNodeB).status, 'completed')
    assert.equal(executionFor(fixture.runs, forcedId, down).status, 'completed')
    assert.deepEqual(fixture.runs.records(forcedId).find((entry) => entry.kind === 'pin')?.bypassedNodeIds, [runNodeB])
    const listed = runListSchema.parse(await (await fixture.app.request(listRunsPath(saved.id))).json())
    assert.deepEqual(listed.runs.find((run) => run.id === forcedId)?.bypassedNodeIds, [runNodeB])
  } finally {
    fixture.close()
  }
})

test("critic pass is cached and a later Start replays checklist then cache-hit into waiting for approval", async () => {
  let calls = 0
  const fixture = runFixture(async (_input, init) => {
    calls += 1
    if (requestInstruction(init) === "Write") return chatResponse("Draft")
    return chatResponse(metJudgment())
  })
  try {
    const first = await waitingForApprovalRun(fixture)
    assert.equal(calls, 2)
    const pass = fixture.runs.records(first.runId).find((entry) => entry.kind === "checklist-result")
    assert.ok(pass?.rows?.every((row) => row.result === "met"))

    const second = await startSaved(fixture.app, first.graphId)
    const secondId = ((await second.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(secondId))
    assert.equal(calls, 2)
    assert.equal(executionFor(fixture.runs, secondId, runNodeA).status, "cached")
    assert.equal(executionFor(fixture.runs, secondId, runCritic).status, "waiting for approval")
    const criticRecords = fixture.runs
      .records(secondId)
      .filter((entry) => entry.executionId === executionFor(fixture.runs, secondId, runCritic).id)
    assert.deepEqual(
      criticRecords.map((entry) => entry.kind),
      ["checklist-result", "cache-hit"],
    )
    assert.deepEqual(criticRecords[0]?.rows, pass?.rows)
    assert.equal(criticRecords[1]?.amount, "0")
    assert.equal(criticRecords[1]?.currency, null)
    assert.equal(criticRecords.some((entry) => entry.kind === "model-call"), false)

    const accepted = await decideExecution(fixture.app, secondId, {
      executionId: executionFor(fixture.runs, secondId, runNodeA).id,
      sha256: latestFinishedHashFor(fixture.runs.records(secondId), executionFor(fixture.runs, secondId, runNodeA).id),
      action: "accept",
    })
    assert.equal(accepted.status, 200)
  } finally {
    fixture.close()
  }
})

test("reject does not delete a critic pass entry so a new Start still hits", async () => {
  let calls = 0
  const fixture = runFixture(async (_input, init) => {
    calls += 1
    if (requestInstruction(init) === "Write") return chatResponse("Draft")
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    assert.equal(calls, 2)
    const rejected = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: "reject",
    })
    assert.equal(rejected.status, 200)

    const again = await startSaved(fixture.app, ready.graphId)
    const againId = ((await again.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(againId))
    assert.equal(calls, 2)
    assert.equal(executionFor(fixture.runs, againId, runNodeA).status, "cached")
    assert.equal(executionFor(fixture.runs, againId, runCritic).status, "waiting for approval")
  } finally {
    fixture.close()
  }
})

test("retry node skips lookup for that execution only and still writes on success", async () => {
  let calls = 0
  let failAttempts = 0
  const fixture = runFixture(async (_input, init) => {
    calls += 1
    const instruction = requestInstruction(init)
    if (instruction === "Fail") {
      failAttempts += 1
      if (failAttempts < 3) return new Response("no", { status: 500 })
      return chatResponse("Recovered")
    }
    return chatResponse(`OUT:${instruction}`)
  })
  const siblingId = "00000000-0000-4000-8000-0000000000b9"
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, "Fail"), runNode(siblingId, "Sibling")],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const runId = ((await started.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(executionFor(fixture.runs, runId, runNodeA).status, "failed")
    assert.equal(executionFor(fixture.runs, runId, siblingId).status, "completed")
    const callsAfterFirst = calls

    const second = await startSaved(fixture.app, saved.id)
    const secondId = ((await second.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(secondId))
    assert.equal(executionFor(fixture.runs, secondId, siblingId).status, "cached")
    assert.equal(executionFor(fixture.runs, secondId, runNodeA).status, "failed")
    assert.equal(calls, callsAfterFirst + 1)

    const failed = executionFor(fixture.runs, secondId, runNodeA)
    const beforeRetry = calls
    const retried = await retryExecution(fixture.app, secondId, { executionId: failed.id })
    assert.equal(retried.status, 200)
    await waitUntil(() => fixture.runs.settled(secondId))
    assert.equal(calls, beforeRetry + 1)
    assert.equal(executionFor(fixture.runs, secondId, runNodeA).status, "completed")
    assert.equal(executionFor(fixture.runs, secondId, siblingId).status, "cached")

    const third = await startSaved(fixture.app, saved.id)
    const thirdId = ((await third.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(thirdId))
    assert.equal(calls, beforeRetry + 1)
    assert.equal(executionFor(fixture.runs, thirdId, runNodeA).status, "cached")
    assert.equal(executionFor(fixture.runs, thirdId, siblingId).status, "cached")
  } finally {
    fixture.close()
  }
})

test("edit and rerun skips cache lookup and writes the new sample", async () => {
  let writes = 0
  let calls = 0
  const fixture = runFixture(async (_input, init) => {
    calls += 1
    const instruction = requestInstruction(init)
    if (instruction === "Write" || instruction === "Rewrite") {
      writes += 1
      return chatResponse(writes === 1 ? "Draft one" : "Draft two")
    }
    if (writes === 1) {
      return chatResponse(
        JSON.stringify([{ itemId: runItem, result: "missed", reason: "too sharp" }, { itemId: runNodeC, result: "missed", reason: "flat" }]),
      )
    }
    return chatResponse(metJudgment())
  })
  try {
    const ready = await needsDecisionRun(fixture, 0)
    const graphId = (fixture.runs.snapshot(ready.runId) as { document: GraphDocument }).document.id
    const before = calls
    const edited = await editAndRerun(fixture.app, ready.runId, {
      executionId: ready.target.id,
      config: { kind: "lore", instruction: "Rewrite" },
    })
    assert.equal(edited.status, 200)
    await waitUntil(() => fixture.runs.settled(ready.runId))
    assert.equal(calls, before + 2)
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, "waiting for approval")
    assert.equal(writes, 2)
    assert.equal(
      fixture.runs.records(ready.runId).filter((entry) => entry.kind === "model-call").length >= 2,
      true,
    )
    const rewritten = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        id: graphId,
        name: "Untitled",
        nodes: [runNode(runNodeA, "Rewrite"), criticNode(runNodeA, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const again = await startSaved(fixture.app, rewritten.id)
    const againId = ((await again.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(againId))
    assert.equal(calls, before + 2)
    assert.equal(executionFor(fixture.runs, againId, runNodeA).status, "cached")
    assert.equal(executionFor(fixture.runs, againId, runCritic).status, "waiting for approval")
  } finally {
    fixture.close()
  }
})

test("raise the bound skips cache lookup for the pair", async () => {
  let writes = 0
  let calls = 0
  const fixture = runFixture(async (_input, init) => {
    calls += 1
    const instruction = requestInstruction(init)
    if (instruction === "Write") {
      writes += 1
      return chatResponse(writes === 1 ? "Draft one" : "Draft two")
    }
    if (writes === 1) {
      return chatResponse(
        JSON.stringify([{ itemId: runItem, result: "missed", reason: "too sharp" }, { itemId: runNodeC, result: "missed", reason: "flat" }]),
      )
    }
    return chatResponse(metJudgment())
  })
  try {
    const ready = await needsDecisionRun(fixture, 0)
    const graphId = (fixture.runs.snapshot(ready.runId) as { document: GraphDocument }).document.id
    const before = calls
    const raised = await raiseTheBound(fixture.app, ready.runId, {
      executionId: ready.critic.id,
      bound: 1,
    })
    assert.equal(raised.status, 200)
    await waitUntil(() => fixture.runs.settled(ready.runId))
    assert.equal(calls, before + 2)
    assert.equal(executionFor(fixture.runs, ready.runId, runCritic).status, "waiting for approval")
    assert.equal(writes, 2)
    const withBound = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        id: graphId,
        name: "Untitled",
        nodes: [runNode(runNodeA, "Write"), criticNode(runNodeA, 1)],
        edges: [],
      })
    ).json()) as GraphDocument
    const again = await startSaved(fixture.app, withBound.id)
    const againId = ((await again.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(againId))
    assert.equal(calls, before + 2)
    assert.equal(executionFor(fixture.runs, againId, runNodeA).status, "cached")
    assert.equal(executionFor(fixture.runs, againId, runCritic).status, "waiting for approval")
  } finally {
    fixture.close()
  }
})

test("in-bound critic retry skips lookup and still writes on a later pass", async () => {
  let writes = 0
  let calls = 0
  const fixture = runFixture(async (_input, init) => {
    calls += 1
    const instruction = requestInstruction(init)
    if (instruction === "Write") {
      writes += 1
      return chatResponse(`Draft-${writes}`)
    }
    if (writes === 1) {
      return chatResponse(
        JSON.stringify([{ itemId: runItem, result: "missed", reason: "too sharp" }, { itemId: runNodeC, result: "met", reason: null }]),
      )
    }
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, "Write"), criticNode(runNodeA, 1)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const runId = ((await started.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, "waiting for approval")
    assert.equal(calls, 4)
    assert.equal(writes, 2)
    const results = fixture.runs.records(runId).filter((entry) => entry.kind === "checklist-result")
    assert.equal(results.length, 2)
    assert.equal(results[1]?.rows?.every((row) => row.result === "met"), true)

    const again = await startSaved(fixture.app, saved.id)
    const againId = ((await again.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(againId))
    assert.equal(calls, 4)
    assert.equal(executionFor(fixture.runs, againId, runNodeA).status, "cached")
    assert.equal(executionFor(fixture.runs, againId, runCritic).status, "waiting for approval")
  } finally {
    fixture.close()
  }
})

test("a cached upstream unblocks an edged downstream on relaunch", async () => {
  const contents: string[] = []
  let calls = 0
  const fixture = runFixture(async (_input, init) => {
    calls += 1
    const content = requestContent(init)
    contents.push(content)
    return chatResponse(`OUT:${requestInstruction(init)}`)
  })
  const downstreamId = "00000000-0000-4000-8000-0000000000d1"
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, "Upstream"), runNode(downstreamId, "First")],
        edges: [
          {
            id: "00000000-0000-4000-8000-0000000000e9",
            source: runNodeA,
            sourcePort: "text",
            target: downstreamId,
            targetPort: "text",
          },
        ],
      })
    ).json()) as GraphDocument
    const first = await startSaved(fixture.app, saved.id)
    const firstId = ((await first.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(firstId))
    assert.equal(calls, 2)
    const upstreamHash = latestFinishedHashFor(
      fixture.runs.records(firstId),
      executionFor(fixture.runs, firstId, runNodeA).id,
    )
    const changed = (await (
      await post(fixture.app, {
        ...saved,
        nodes: [runNode(runNodeA, "Upstream"), runNode(downstreamId, "Second")],
        edges: saved.edges,
      })
    ).json()) as GraphDocument
    const second = await startSaved(fixture.app, changed.id)
    const secondId = ((await second.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(secondId))
    assert.equal(calls, 3)
    assert.equal(executionFor(fixture.runs, secondId, runNodeA).status, "cached")
    assert.equal(executionFor(fixture.runs, secondId, downstreamId).status, "completed")
    const live = contents.at(-1) ?? ""
    assert.equal(live.startsWith("Second"), true)
    assert.equal(live.includes("OUT:Upstream"), true)
    assert.equal(
      fixture.runs.records(secondId).some(
        (entry) =>
          entry.kind === "cache-hit" &&
          entry.executionId === executionFor(fixture.runs, secondId, runNodeA).id &&
          entry.sha256s[0] === upstreamHash,
      ),
      true,
    )
  } finally {
    fixture.close()
  }
})

function latestFinishedHashFor(records: { kind: string; executionId: string | null; sha256s: string[] }[], executionId: string) {
  let hash = ""
  for (const record of records) {
    if ((record.kind !== "node-finished" && record.kind !== "cache-hit") || record.executionId !== executionId) continue
    if (record.sha256s.length === 1) hash = record.sha256s[0] ?? ""
  }
  return hash
}

test('export registers command and error code', () => {
  assert.equal(graphCommands.export.method, 'POST')
  assert.equal(graphCommands.export.path, '/runs/:runId/export')
  assert.equal(errorCodes.exportFailed, 'export-failed')
})

test('export copies accept-latest text artifacts with manifest in decision order', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    const accepted = await decideExecution(fixture.app, ready.runId, {
      executionId: ready.target.id,
      sha256: ready.sha256,
      action: 'accept',
    })
    assert.equal(accepted.status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      const exported = await exportRun(fixture.app, ready.runId, {
        runId: ready.runId,
        directory: exportDir,
      })
      assert.equal(exported.status, 200)
      const manifestPath = join(exportDir, 'manifest.json')
      const hashPath = join(exportDir, `${ready.sha256}.txt`)
      assert.equal(existsSync(hashPath), true)
      assert.equal(existsSync(manifestPath), true)
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        sha256: string
        mediaType: string
        nodeType: string
        meta: { kind: string; canonChecked: string }
      }[]
      assert.equal(manifest.length, 1)
      assert.equal(manifest[0]?.sha256, ready.sha256)
      assert.equal(manifest[0]?.mediaType, textMediaType)
      assert.equal(manifest[0]?.nodeType, 'game.text')
      assert.equal(manifest[0]?.meta.kind, 'lore')
      assert.equal(manifest[0]?.meta.canonChecked, 'no')
      assert.equal(readFileSync(hashPath, 'utf8'), 'Draft')
      assert.equal(existsSync(join(fixture.dataDir, 'blobs', ready.sha256)), true)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export omits reject and undecided checksums', async () => {
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft one')
    if (instruction === 'Sibling') return chatResponse('Draft two')
    return chatResponse(metJudgment())
  })
  const siblingId = '00000000-0000-4000-8000-0000000000b2'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(siblingId, 'Sibling'), criticNode(runNodeA, 0), criticNode(siblingId, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const runId = ((await started.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(runId))
    const target = executionFor(fixture.runs, runId, runNodeA)
    const sibling = executionFor(fixture.runs, runId, siblingId)
    const acceptedHash = latestFinishedHashFor(fixture.runs.records(runId), target.id)
    const rejectedHash = latestFinishedHashFor(fixture.runs.records(runId), sibling.id)
    assert.ok(acceptedHash)
    assert.ok(rejectedHash)
    assert.notEqual(acceptedHash, rejectedHash)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: target.id, sha256: acceptedHash, action: 'accept' })).status, 200)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: sibling.id, sha256: rejectedHash, action: 'reject' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [acceptedHash])
      assert.equal(existsSync(join(exportDir, `${acceptedHash}.txt`)), true)
      assert.equal(existsSync(join(exportDir, `${rejectedHash}.txt`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export writes one hash file and two manifest objects when two accepts share a checksum', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  const siblingId = '00000000-0000-4000-8000-0000000000b2'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(siblingId, 'Write'), criticNode(runNodeA, 0), criticNode(siblingId, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const runId = ((await started.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(runId))
    const target = executionFor(fixture.runs, runId, runNodeA)
    const sibling = executionFor(fixture.runs, runId, siblingId)
    const firstHash = latestFinishedHashFor(fixture.runs.records(runId), target.id)
    const secondHash = latestFinishedHashFor(fixture.runs.records(runId), sibling.id)
    assert.equal(firstHash, secondHash)
    assert.ok(firstHash)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: target.id, sha256: firstHash, action: 'accept' })).status, 200)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: sibling.id, sha256: secondHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.equal(manifest.length, 2)
      assert.deepEqual(manifest.map((entry) => entry.sha256), [firstHash, firstHash])
      assert.deepEqual(readdirSync(exportDir).filter((name) => name.endsWith('.txt')), [`${firstHash}.txt`])
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export merges into an existing directory and skips an existing hash file', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    assert.equal((await decideExecution(fixture.app, ready.runId, { executionId: ready.target.id, sha256: ready.sha256, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      writeFileSync(join(exportDir, 'keeper.txt'), 'stay', 'utf8')
      assert.equal((await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })).status, 200)
      writeFileSync(join(exportDir, `${ready.sha256}.txt`), 'stale', 'utf8')
      unlinkSync(join(exportDir, 'manifest.json'))
      assert.equal((await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })).status, 200)
      assert.equal(readFileSync(join(exportDir, `${ready.sha256}.txt`), 'utf8'), 'stale')
      assert.equal(existsSync(join(exportDir, 'manifest.json')), true)
      assert.equal(readFileSync(join(exportDir, 'keeper.txt'), 'utf8'), 'stay')
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export returns export-failed when a blob cannot be read', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    assert.equal((await decideExecution(fixture.app, ready.runId, { executionId: ready.target.id, sha256: ready.sha256, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      unlinkSync(join(fixture.dataDir, 'blobs', ready.sha256))
      const failed = await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })
      assert.equal(failed.status, 500)
      assert.equal(((await failed.json()) as { error: { code: string } }).error.code, errorCodes.exportFailed)
      assert.equal(existsSync(join(exportDir, 'manifest.json')), false)
      assert.equal(readdirSync(exportDir).length, 0)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export copies accepted png bytes as a sha256.png file', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    assert.equal((await decideExecution(fixture.app, ready.runId, { executionId: ready.target.id, sha256: ready.sha256, action: 'accept' })).status, 200)
    const stored = fixture.blobs.writeBytes(pngBytes('export'))
    fixture.runs.append(ready.runId, {
      kind: 'node-finished',
      at: new Date().toISOString(),
      executionId: ready.target.id,
      sha256s: [stored.sha256],
    })
    fixture.runs.append(ready.runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: ready.target.id,
      sha256s: [stored.sha256],
      action: 'accept',
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })).status, 200)
      assert.equal(existsSync(join(exportDir, `${stored.sha256}.png`)), true)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as {
        sha256: string
        mediaType: string
      }[]
      assert.equal(manifest.some((entry) => entry.sha256 === stored.sha256 && entry.mediaType === pngMediaType), true)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export keeps a prior hash file and manifest when a later hash fails mid-merge', async () => {
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft one')
    if (instruction === 'Sibling') return chatResponse('Draft two')
    return chatResponse(metJudgment())
  })
  const siblingId = '00000000-0000-4000-8000-0000000000b2'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(siblingId, 'Sibling'), criticNode(runNodeA, 0), criticNode(siblingId, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const runId = ((await started.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(runId))
    const target = executionFor(fixture.runs, runId, runNodeA)
    const sibling = executionFor(fixture.runs, runId, siblingId)
    const firstHash = latestFinishedHashFor(fixture.runs.records(runId), target.id)
    const secondHash = latestFinishedHashFor(fixture.runs.records(runId), sibling.id)
    assert.ok(firstHash)
    assert.ok(secondHash)
    assert.notEqual(firstHash, secondHash)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: target.id, sha256: firstHash, action: 'accept' })).status, 200)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: sibling.id, sha256: secondHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      const manifestBefore = '[{"sha256":"0000000000000000000000000000000000000000000000000000000000000001","mediaType":"text/plain; charset=utf-8","nodeType":"game.text","meta":{"kind":"lore","canonChecked":"no"}}]\n'
      writeFileSync(join(exportDir, 'manifest.json'), manifestBefore, 'utf8')
      writeFileSync(join(exportDir, `${firstHash}.txt`), readFileSync(join(fixture.dataDir, 'blobs', firstHash)), 'utf8')
      unlinkSync(join(fixture.dataDir, 'blobs', secondHash))
      const failed = await exportRun(fixture.app, runId, { runId, directory: exportDir })
      assert.equal(failed.status, 500)
      assert.equal(((await failed.json()) as { error: { code: string } }).error.code, errorCodes.exportFailed)
      assert.equal(existsSync(join(exportDir, `${firstHash}.txt`)), true)
      assert.equal(readFileSync(join(exportDir, 'manifest.json'), 'utf8'), manifestBefore)
      assert.equal(existsSync(join(exportDir, `${secondHash}.txt`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export lists manifest entries in accept decision order for distinct hashes', async () => {
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft one')
    if (instruction === 'Sibling') return chatResponse('Draft two')
    return chatResponse(metJudgment())
  })
  const siblingId = '00000000-0000-4000-8000-0000000000b2'
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(siblingId, 'Sibling'), criticNode(runNodeA, 0), criticNode(siblingId, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const runId = ((await started.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(runId))
    const target = executionFor(fixture.runs, runId, runNodeA)
    const sibling = executionFor(fixture.runs, runId, siblingId)
    const firstHash = latestFinishedHashFor(fixture.runs.records(runId), target.id)
    const secondHash = latestFinishedHashFor(fixture.runs.records(runId), sibling.id)
    assert.notEqual(firstHash, secondHash)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: sibling.id, sha256: secondHash, action: 'accept' })).status, 200)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: target.id, sha256: firstHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [secondHash, firstHash])
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export refuses when nothing is accepted', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      const refused = await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })
      assert.equal(refused.status, 400)
      assert.equal(((await refused.json()) as { error: { code: string } }).error.code, 'invalid-state')
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export returns export-failed for an unwritable directory path', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    assert.equal((await decideExecution(fixture.app, ready.runId, { executionId: ready.target.id, sha256: ready.sha256, action: 'accept' })).status, 200)
    const blocked = join(fixture.dataDir, 'blobs', ready.sha256)
    const failed = await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: blocked })
    assert.equal(failed.status, 500)
    assert.equal(((await failed.json()) as { error: { code: string } }).error.code, errorCodes.exportFailed)
  } finally {
    fixture.close()
  }
})

test('list runs is empty for a saved graph with no runs and notFound without a graph', async () => {
  const fixture = runFixture(async () => chatResponse('Draft'))
  try {
    const saved = (await (await post(fixture.app, { schemaVersion: 1, nodes: [], edges: [] })).json()) as GraphDocument
    const empty = await fixture.app.request(listRunsPath(saved.id))
    assert.equal(empty.status, 200)
    assert.deepEqual(runListSchema.parse(await empty.json()), { runs: [] })
    const missing = await fixture.app.request(listRunsPath('00000000-0000-4000-8000-000000000099'))
    assert.equal(missing.status, 404)
    assert.equal(((await missing.json()) as { error: { code: string } }).error.code, errorCodes.notFound)
  } finally {
    fixture.close()
  }
})

test('list runs is newest first with route display and hosted cost sum', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') {
      return chatResponse('Draft', { prompt_tokens: 1, completion_tokens: 1, cost: 1.25 })
    }
    return chatResponse(metJudgment(), { prompt_tokens: 1, completion_tokens: 1, cost: 0.5 })
  })
  try {
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'text',
      mode: 'openrouter',
      target: 'openai/gpt-test',
    })
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:9/v1',
    })
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'vision',
      mode: 'openrouter',
      target: 'openai/vision-test',
    })
    await postCommand(fixture.app, graphCommands.setOpenRouterCredential.path, { secret: 'sk-list' })
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 0)],
        edges: [],
      })
    ).json()) as GraphDocument
    const first = await startSaved(fixture.app, saved.id)
    const { runId: olderId } = (await first.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(olderId))
    const second = await startSaved(fixture.app, saved.id)
    const { runId: newerId } = (await second.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(newerId))
    const listed = await fixture.app.request(listRunsPath(saved.id))
    assert.equal(listed.status, 200)
    const body = runListSchema.parse(await listed.json())
    assert.deepEqual(
      body.runs.map((run) => run.id),
      [newerId, olderId],
    )
    assert.equal(body.runs[0]?.routes, 'text openrouter · image local · vision openrouter')
    const older = body.runs.find((run) => run.id === olderId)
    assert.equal(older?.hostedCost, '1.75')
    assert.match(older?.at ?? '', /^\d{4}-\d{2}-\d{2}T/)
  } finally {
    fixture.close()
  }
})

test('list runs fails distinctly when the run store is missing', async () => {
  const db = new Database(':memory:')
  const store = createGraphStore(db)
  const app = createApp({ store, origin, registry: loadPacks() })
  const saved = (await (await post(app, { schemaVersion: 1, nodes: [], edges: [] })).json()) as GraphDocument
  const failed = await app.request(listRunsPath(saved.id))
  assert.equal(failed.status, 500)
  assert.deepEqual(await failed.json(), {
    error: { code: errorCodes.listFailed, message: "Couldn't read the list." },
  })
})

test('delete artifact unlinks the blob, drops cache rows, and keeps records bible exemplar and export copies', async () => {
  const fixture = runFixture(async (_input, init) => {
    if (requestInstruction(init) === 'Write') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await waitingForApprovalRun(fixture)
    assert.equal(
      (await decideExecution(fixture.app, ready.runId, {
        executionId: ready.target.id,
        sha256: ready.sha256,
        action: 'accept',
      })).status,
      200,
    )
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-keep-'))
    assert.equal((await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })).status, 200)
    const exportFiles = readdirSync(exportDir)
    assert.equal(exportFiles.includes(`${ready.sha256}.txt`), true)
    const bible = fixture.blobs.storeBible({ label: 'Keep', text: 'still here' })
    const exemplar = fixture.blobs.storeExemplar(Buffer.from('style keep', 'utf8'))
    fixture.cache.put('hit-key', {
      kind: 'generator',
      refs: [
        {
          sha256: ready.sha256,
          mediaType: textMediaType,
          byteLength: 5,
          meta: { kind: 'lore', canonChecked: 'no' },
        },
      ],
    })
    fixture.cache.put('other-key', {
      kind: 'generator',
      refs: [
        {
          sha256: exemplar.sha256,
          mediaType: textMediaType,
          byteLength: 10,
          meta: { kind: 'lore', canonChecked: 'no' },
        },
      ],
    })
    const recordsBefore = fixture.runs.records(ready.runId)
    const deleted = await fixture.app.request(blobPath(ready.sha256), { method: graphCommands.deleteArtifact.method })
    assert.equal(deleted.status, 200)
    assert.deepEqual(deleteArtifactResultSchema.parse(await deleted.json()), { ok: true })
    assert.equal(existsSync(join(fixture.dataDir, 'blobs', ready.sha256)), false)
    assert.equal(fixture.cache.get('hit-key'), null)
    assert.ok(fixture.cache.get('other-key'))
    assert.deepEqual(fixture.runs.records(ready.runId), recordsBefore)
    assert.equal(fixture.blobs.bible(bible.id)?.label, 'Keep')
    assert.equal(fixture.blobs.exemplar(exemplar.sha256)?.sha256, exemplar.sha256)
    assert.equal(existsSync(join(exportDir, `${ready.sha256}.txt`)), true)
    const reread = await fixture.app.request(blobPath(ready.sha256))
    assert.equal(reread.status, 400)
    const mismatch = (await reread.json()) as { error: { code: string; message: string } }
    assert.equal(mismatch.error.code, errorCodes.checksumMismatch)
    assert.equal(mismatch.error.message, 'Checksum did not match.')
    fixture.cache.put('again-key', {
      kind: 'generator',
      refs: [
        {
          sha256: ready.sha256,
          mediaType: textMediaType,
          byteLength: 5,
          meta: { kind: 'lore', canonChecked: 'no' },
        },
      ],
    })
    const again = await fixture.app.request(blobPath(ready.sha256), { method: graphCommands.deleteArtifact.method })
    assert.equal(again.status, 200)
    assert.deepEqual(deleteArtifactResultSchema.parse(await again.json()), { ok: true })
    assert.equal(fixture.cache.get('again-key'), null)
    rmSync(exportDir, { recursive: true, force: true })
  } finally {
    fixture.close()
  }
})

test('blobs.read detects pngMediaType for generated PNGs and game.icon executes, caches, and respects image concurrency', async () => {
  const iconPng = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex',
  )
  let activeCalls = 0
  let maxConcurrent = 0
  let totalCalls = 0
  const fixture = runFixture(async () => {
    totalCalls += 1
    activeCalls += 1
    maxConcurrent = Math.max(maxConcurrent, activeCalls)
    await new Promise((resolve) => setTimeout(resolve, 20))
    activeCalls -= 1
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              images: [{ image_url: { url: `data:image/png;base64,${iconPng.toString('base64')}` } }],
            },
          },
        ],
        usage: { prompt_tokens: 2, completion_tokens: 1, cost: 0 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  })
  try {
    const written = fixture.blobs.writeBytes(iconPng)
    assert.equal(fixture.blobs.read(written.sha256).mediaType, pngMediaType)

    await fixture.app.request(graphCommands.setTierRoute.path, {
      method: graphCommands.setTierRoute.method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tier: 'image',
        mode: 'local',
        target: 'http://127.0.0.1:11434/v1',
        concurrency: 1,
        model: 'flux',
      }),
    })

    const nodeA = '00000000-0000-4000-8000-0000000000e1'
    const nodeB = '00000000-0000-4000-8000-0000000000e2'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: nodeA, typeId: 'game.icon', position: { x: 0, y: 0 }, config: { instruction: 'Ruby' } },
          { id: nodeB, typeId: 'game.icon', position: { x: 40, y: 0 }, config: { instruction: 'Sapphire' } },
        ],
        edges: [],
      })
    ).json()) as GraphDocument

    const started = (await (
      await fixture.app.request(graphCommands.startRun.path, {
        method: graphCommands.startRun.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ graphId: saved.id, bibleVersionId: null, exemplarSha256s: [] }),
      })
    ).json()) as { runId: string }

    for (let attempt = 0; attempt < 50; attempt += 1) {
      const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
      if (opened.executions.every((item) => item.status === 'completed')) break
      await new Promise((resolve) => setTimeout(resolve, 15))
    }

    const firstRun = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      firstRun.executions.map((item) => item.status),
      ['completed', 'completed'],
    )
    assert.equal(maxConcurrent, 1)
    assert.equal(totalCalls, 2)
    const modelCalls = firstRun.records.filter((record) => record.kind === 'model-call')
    assert.equal(modelCalls.length, 2)
    assert.equal(modelCalls[0]?.tier, 'image')
    assert.equal(modelCalls[0]?.mode, 'local')
    assert.equal(modelCalls[0]?.amount, '0')

    const second = (await (
      await fixture.app.request(graphCommands.startRun.path, {
        method: graphCommands.startRun.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ graphId: saved.id, bibleVersionId: null, exemplarSha256s: [] }),
      })
    ).json()) as { runId: string }

    for (let attempt = 0; attempt < 50; attempt += 1) {
      const opened = (await (await fixture.app.request(`/runs/${second.runId}`)).json()) as OpenRunResult
      if (opened.executions.every((item) => item.status === 'cached')) break
      await new Promise((resolve) => setTimeout(resolve, 15))
    }

    const secondRun = (await (await fixture.app.request(`/runs/${second.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      secondRun.executions.map((item) => item.status),
      ['cached', 'cached'],
    )
    assert.equal(totalCalls, 2)
  } finally {
    fixture.close()
  }
})

test('game.icon retry with core.critic-vision forwards misses to the second image call', async () => {
  const iconPng = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex',
  )
  const imageRequests: { model: string; content: { type: string; text?: string }[] }[] = []
  let visionCalls = 0
  const fixture = runFixture(async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      model: string
      messages: { content: { type: string; text?: string }[] }[]
    }
    if (body.model === 'flux') {
      imageRequests.push({ model: body.model, content: body.messages[0]?.content ?? [] })
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                images: [{ image_url: { url: `data:image/png;base64,${iconPng.toString('base64')}` } }],
              },
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    visionCalls += 1
    const judgment =
      visionCalls === 1
        ? [{ itemId: 'item-1', result: 'missed', reason: 'too dark' }]
        : [{ itemId: 'item-1', result: 'met', reason: null }]
    return chatResponse(JSON.stringify(judgment))
  })
  try {
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:11434/v1',
      concurrency: 1,
      model: 'flux',
    })
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'vision',
      mode: 'local',
      target: 'http://127.0.0.1:11434/v1',
      concurrency: 1,
      model: 'vision-model',
    })
    const iconId = '00000000-0000-4000-8000-0000000000f5'
    const criticId = '00000000-0000-4000-8000-0000000000f6'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: iconId, typeId: 'game.icon', position: { x: 0, y: 0 }, config: { instruction: 'Lantern' } },
          {
            id: criticId,
            typeId: 'core.critic-vision',
            position: { x: 40, y: 0 },
            config: { checklist: [{ itemId: 'item-1', text: 'Bright' }], bound: 1, targetNodeId: iconId },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(started.runId))
    assert.equal(imageRequests.length, 2)
    assert.equal(visionCalls, 2)
    assert.deepEqual(imageRequests[1]?.content, [
      { type: 'text', text: 'Lantern' },
      { type: 'text', text: 'item-1\ntoo dark' },
    ])
    const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    assert.equal(opened.executions.find((item) => item.graphNodeId === criticId)?.status, 'waiting for approval')
  } finally {
    fixture.close()
  }
})

test('game.portrait splits in authored order, publishes refs with meta, isolates sibling failures, and caches per child', async () => {
  const portraitPng = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex',
  )
  const imageRequests: { type: string; text?: string }[][] = []
  let failAngry = false
  const fixture = runFixture(async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      messages: { content: { type: string; text?: string }[] }[]
    }
    const content = body.messages[0]?.content ?? []
    imageRequests.push(content)
    const emotion = content[1]?.text
    if (failAngry && emotion === 'angry') {
      return new Response(JSON.stringify({ choices: [{ message: { content: 'not-an-image' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              images: [{ image_url: { url: `data:image/png;base64,${portraitPng.toString('base64')}` } }],
            },
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  })
  try {
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:11434/v1',
      concurrency: 1,
      model: 'flux',
    })
    const portraitId = '00000000-0000-4000-8000-0000000000f7'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Kai', emotions: ['calm', 'angry', 'calm'] },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument

    // First run: 3 children in authored order (including duplicate 'calm')
    const first = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(first.runId))
    const firstEvents = fixture.runs.events(first.runId).filter((event) => event.graphNodeId === portraitId && event.status === 'completed')
    assert.equal(firstEvents.length, 3)
    assert.deepEqual(
      firstEvents.map((event) => event.artifacts[0]?.meta),
      [
        { character: 'Kai', emotion: 'calm', canonChecked: 'no' },
        { character: 'Kai', emotion: 'angry', canonChecked: 'no' },
        { character: 'Kai', emotion: 'calm', canonChecked: 'no' },
      ],
    )
    assert.equal(firstEvents.every((event) => event.artifacts[0]?.mediaType === pngMediaType), true)

    // Rerun with same config: 'calm' and 'angry' hit cache
    const callsBeforeRerun = imageRequests.length
    const second = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(second.runId))
    const secondRun = (await (await fixture.app.request(`/runs/${second.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      secondRun.executions.map((item) => item.status),
      ['cached', 'cached', 'cached'],
    )
    assert.equal(imageRequests.length, callsBeforeRerun)
    assert.equal(
      secondRun.records.filter((record) => record.kind === 'cache-hit').every((record) => record.amount === '0'),
      true,
    )

    // Sibling isolation: new character where 'angry' fails and 'calm' succeeds
    failAngry = true
    const isolated = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Mira', emotions: ['calm', 'angry'] },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const third = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: isolated.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(third.runId))
    const thirdRun = (await (await fixture.app.request(`/runs/${third.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      thirdRun.executions.map((item) => item.status),
      ['completed', 'failed'],
    )
  } finally {
    fixture.close()
  }
})

test('core.critic-vision clones per child for game.portrait without critic code changes', async () => {
  const portraitPng = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex',
  )
  let imageCalls = 0
  let visionCalls = 0
  const fixture = runFixture(async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { model: string }
    if (body.model === 'flux') {
      imageCalls += 1
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                images: [{ image_url: { url: `data:image/png;base64,${portraitPng.toString('base64')}` } }],
              },
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    visionCalls += 1
    return chatResponse(JSON.stringify([{ itemId: 'item-1', result: 'met', reason: null }]))
  })
  try {
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:11434/v1',
      concurrency: 1,
      model: 'flux',
    })
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'vision',
      mode: 'local',
      target: 'http://127.0.0.1:11434/v1',
      concurrency: 1,
      model: 'vision-model',
    })
    const portraitId = '00000000-0000-4000-8000-0000000000f8'
    const criticId = '00000000-0000-4000-8000-0000000000f9'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Kai', emotions: ['calm', 'angry'] },
          },
          {
            id: criticId,
            typeId: 'core.critic-vision',
            position: { x: 40, y: 0 },
            config: { checklist: [{ itemId: 'item-1', text: 'Clear face' }], bound: 1, targetNodeId: portraitId },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(started.runId))
    assert.equal(imageCalls, 2)
    assert.equal(visionCalls, 2)
    const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    const critics = opened.executions.filter((item) => item.graphNodeId === criticId)
    assert.equal(critics.length, 2)
    assert.deepEqual(
      critics.map((item) => item.status),
      ['waiting for approval', 'waiting for approval'],
    )
  } finally {
    fixture.close()
  }
})

test('recoveredOutput forwards completed game.portrait ref with canonChecked yes on downstream retry', async () => {
  const portraitPng = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex',
  )
  const requests: { type: string; text?: string; image_url?: { url: string } }[][] = []
  let failIcon = true
  const fixture = runFixture(async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      messages: { content: { type: string; text?: string; image_url?: { url: string } }[] }[]
    }
    const content = body.messages[0]?.content ?? []
    requests.push(content)
    if (failIcon && content[0]?.text === 'Frame') {
      return new Response(JSON.stringify({ choices: [{ message: { content: 'not-an-image' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              images: [{ image_url: { url: `data:image/png;base64,${portraitPng.toString('base64')}` } }],
            },
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  })
  try {
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:11434/v1',
      concurrency: 1,
      model: 'flux',
    })
    const bible = (await (await postBible(fixture.app, { label: 'v1', text: 'Kai has silver hair.' })).json()) as {
      id: string
    }
    const portraitId = '00000000-0000-4000-8000-0000000000fa'
    const iconId = '00000000-0000-4000-8000-0000000000fb'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Kai', emotions: ['calm'] },
          },
          {
            id: iconId,
            typeId: 'game.icon',
            position: { x: 40, y: 0 },
            config: { instruction: 'Frame' },
          },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000000fc',
            source: portraitId,
            sourcePort: 'image',
            target: iconId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: bible.id,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(started.runId))
    const completedPortrait = fixture.runs
      .events(started.runId)
      .find((event) => event.graphNodeId === portraitId && event.status === 'completed')
    assert.deepEqual(completedPortrait?.artifacts[0]?.meta, {
      character: 'Kai',
      emotion: 'calm',
      canonChecked: 'yes',
    })

    failIcon = false
    const retried = await postCommand(fixture.app, retryRunPath(started.runId), {
      executionId: `${iconId}.0`,
    })
    assert.equal(retried.status, 200)
    await waitUntil(() => fixture.runs.settled(started.runId))
    const retryIconRequest = requests.at(-1)
    assert.ok(retryIconRequest)
    assert.equal(retryIconRequest[0]?.text, 'Frame')
    assert.equal(retryIconRequest.some((part) => part.type === 'image_url'), true)
    const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    assert.equal(opened.executions.find((item) => item.graphNodeId === iconId)?.status, 'completed')
  } finally {
    fixture.close()
  }
})

const workerUrl = 'http://127.0.0.1:9090'

function registerImageSource(registry: Registry) {
  registry.register({
    typeId: 'fixture.image',
    configSchema: { $schema: schemaDialect, type: 'object', additionalProperties: false, properties: {} },
    ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
    targetMediaType: null,
  })
}

async function settledRun(fixture: ReturnType<typeof runFixture>, runId: string) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (fixture.runs.settled(runId)) return
    await new Promise((resolve) => setTimeout(resolve, 15))
  }
  assert.equal(fixture.runs.settled(runId), true)
}

test('game.pixel passes an empty config through and stays queued without an input', async () => {
  let posts = 0
  const fixture = runFixture(async () => {
    posts += 1
    throw new Error('the worker should not be called')
  }, registerImageSource, workerUrl)
  try {
    const sourceId = '00000000-0000-4000-8000-000000000191'
    const pixelId = '00000000-0000-4000-8000-000000000192'
    const aloneId = '00000000-0000-4000-8000-000000000193'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: sourceId, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          { id: pixelId, typeId: 'game.pixel', position: { x: 40, y: 0 }, config: {} },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-000000000194',
            source: sourceId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, started.runId)
    const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      opened.executions.map((item) => item.status),
      ['completed', 'completed'],
    )
    const hashes = opened.records
      .filter((record) => record.kind === 'node-finished')
      .map((record) => record.sha256s[0])
    assert.equal(hashes[0], hashes[1])
    assert.equal(posts, 0)
    assert.equal(opened.records.some((record) => record.kind === 'model-call'), false)
    const pixelEvent = fixture.runs
      .events(started.runId)
      .find((event) => event.graphNodeId === pixelId && event.status === 'completed')
    assert.equal(Object.hasOwn(pixelEvent?.artifacts[0]?.meta ?? {}, 'canonChecked'), false)

    const queued = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [{ id: aloneId, typeId: 'game.pixel', position: { x: 0, y: 0 }, config: {} }],
        edges: [],
      })
    ).json()) as GraphDocument
    const waiting = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: queued.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, waiting.runId)
    const alone = (await (await fixture.app.request(`/runs/${waiting.runId}`)).json()) as OpenRunResult
    assert.equal(alone.executions[0]?.status, 'queued')
    assert.equal(posts, 0)
  } finally {
    fixture.close()
  }
})

test('game.image publishes the stored PNG into pixel and fails closed without a file', async () => {
  let posts = 0
  const fixture = runFixture(async () => {
    posts += 1
    throw new Error('the worker should not be called')
  }, undefined, workerUrl)
  try {
    const png = pngBytes('source')
    const stored = fixture.blobs.writeBytes(png)
    const sourceId = '00000000-0000-4000-8000-0000000001b1'
    const pixelId = '00000000-0000-4000-8000-0000000001b2'
    const missingId = '00000000-0000-4000-8000-0000000001b3'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: sourceId, typeId: 'game.image', position: { x: 0, y: 0 }, config: { sha256: stored.sha256 } },
          { id: pixelId, typeId: 'game.pixel', position: { x: 40, y: 0 }, config: {} },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001b4',
            source: sourceId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, started.runId)
    const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      opened.executions.map((item) => item.status),
      ['completed', 'completed'],
    )
    const hashes = opened.records
      .filter((record) => record.kind === 'node-finished')
      .map((record) => record.sha256s[0])
    assert.deepEqual(hashes, [stored.sha256, stored.sha256])
    assert.equal(posts, 0)
    assert.equal(opened.records.some((record) => record.kind === 'model-call'), false)

    const again = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, again.runId)
    const cached = (await (await fixture.app.request(`/runs/${again.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      cached.executions.map((item) => item.status),
      ['cached', 'cached'],
    )
    assert.equal(posts, 0)

    const empty = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [{ id: missingId, typeId: 'game.image', position: { x: 0, y: 0 }, config: {} }],
        edges: [],
      })
    ).json()) as GraphDocument
    const failedRun = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: empty.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, failedRun.runId)
    const failed = (await (await fixture.app.request(`/runs/${failedRun.runId}`)).json()) as OpenRunResult
    assert.equal(failed.executions[0]?.status, 'failed')
    assert.equal(posts, 0)
  } finally {
    fixture.close()
  }
})

test('game.pixel atlas packs every upstream image into one sheet', async () => {
  const calls: { sources: number; ops: unknown }[] = []
  const fixture = runFixture(
    async (_input, init) => {
      const body = init?.body
      assert.ok(body instanceof FormData)
      calls.push({
        sources: body.getAll('source').length,
        ops: JSON.parse(String(body.get('ops'))),
      })
      const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('atlas')])
      return new Response(png, { status: 200, headers: { 'content-type': pngMediaType } })
    },
    (registry) => {
      registry.register({
        typeId: 'fixture.image',
        configSchema: { $schema: schemaDialect, type: 'object', additionalProperties: false, properties: {} },
        ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
        targetMediaType: null,
        split: () => [
          { config: {}, meta: { emotion: 'calm' } },
          { config: {}, meta: { emotion: 'angry' } },
        ],
      })
    },
    workerUrl,
  )
  const sourceId = '00000000-0000-4000-8000-0000000001b1'
  const pixelId = '00000000-0000-4000-8000-0000000001b2'
  const edgeId = '00000000-0000-4000-8000-0000000001b3'
  try {
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: sourceId, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          {
            id: pixelId,
            typeId: 'game.pixel',
            position: { x: 40, y: 0 },
            config: { atlas: { columns: 2, cellWidth: 8, cellHeight: 8 } },
          },
        ],
        edges: [
          { id: edgeId, source: sourceId, sourcePort: 'image', target: pixelId, targetPort: 'image' },
        ],
      })
    ).json()) as GraphDocument
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, started.runId)
    const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    const pixelExecutions = opened.executions.filter((item) => item.graphNodeId === pixelId)
    assert.equal(pixelExecutions.length, 1)
    assert.equal(pixelExecutions[0]?.status, 'completed')
    const plan = (fixture.runs.snapshot(started.runId) as { plan: ExecutionPlan }).plan
    const pixelExecutionId = pixelExecutions[0]?.id ?? ''
    assert.deepEqual(
      plan.edges.filter((edge) => edge.target === pixelExecutionId).map((edge) => edge.source),
      [`${sourceId}.0`, `${sourceId}.1`],
    )
    assert.equal(calls.length, 1)
    assert.equal(calls[0]?.sources, 2)
    assert.deepEqual(calls[0]?.ops, [{ op: 'atlas', columns: 2, cellWidth: 8, cellHeight: 8 }])

    calls.length = 0
    const separate = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: sourceId, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          {
            id: pixelId,
            typeId: 'game.pixel',
            position: { x: 40, y: 0 },
            config: { resize: { width: 8, height: 8 } },
          },
        ],
        edges: [
          { id: edgeId, source: sourceId, sourcePort: 'image', target: pixelId, targetPort: 'image' },
        ],
      })
    ).json()) as GraphDocument
    const zipped = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: separate.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, zipped.runId)
    const zippedRun = (await (await fixture.app.request(`/runs/${zipped.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      zippedRun.executions.filter((item) => item.graphNodeId === pixelId).map((item) => item.id),
      [`${pixelId}.0`, `${pixelId}.1`],
    )
    assert.equal(calls.length, 2)
    assert.equal(calls.every((call) => call.sources === 1), true)
  } finally {
    fixture.close()
  }
})

test('game.pixel posts ops, fails closed, and copies a cache hit without the worker', async () => {
  const calls: { url: string; ops: unknown }[] = []
  let fail = false
  let plain = false
  let active = 0
  let maxActive = 0
  const fixture = runFixture(
    async (input, init) => {
      active += 1
      maxActive = Math.max(maxActive, active)
      await new Promise((resolve) => setTimeout(resolve, 30))
      active -= 1
      const opsText = String(init?.body instanceof FormData ? init.body.get('ops') : '')
      calls.push({
        url: String(input),
        ops: JSON.parse(opsText),
      })
      if (fail) return new Response('no', { status: 500, headers: { 'content-type': 'text/plain' } })
      if (plain) return new Response('not-a-png', { status: 200, headers: { 'content-type': 'text/plain' } })
      const body = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(opsText)])
      return new Response(body, { status: 200, headers: { 'content-type': pngMediaType } })
    },
    registerImageSource,
    workerUrl,
  )
  try {
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'text',
      mode: 'local',
      target: 'http://127.0.0.1:9/v1',
      concurrency: 1,
      model: 'text-model',
    })
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:9/v1',
      concurrency: 1,
      model: 'image-model',
    })
    const sourceId = '00000000-0000-4000-8000-0000000001a1'
    const pixelId = '00000000-0000-4000-8000-0000000001a2'
    const secondId = '00000000-0000-4000-8000-0000000001a3'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: sourceId, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          {
            id: pixelId,
            typeId: 'game.pixel',
            position: { x: 40, y: 0 },
            config: { resize: { width: 8, height: 8 } },
          },
          {
            id: secondId,
            typeId: 'game.pixel',
            position: { x: 80, y: 0 },
            config: { resize: { width: 4, height: 4 } },
          },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001a4',
            source: sourceId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
          {
            id: '00000000-0000-4000-8000-0000000001a5',
            source: sourceId,
            sourcePort: 'image',
            target: secondId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, started.runId)
    const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    assert.deepEqual(
      opened.executions.map((item) => item.status),
      ['completed', 'completed', 'completed'],
    )
    assert.equal(calls.length, 2)
    assert.deepEqual(
      calls.map((call) => JSON.stringify(call.ops)).sort(),
      [
        JSON.stringify([{ op: 'resize', width: 4, height: 4 }]),
        JSON.stringify([{ op: 'resize', width: 8, height: 8 }]),
      ],
    )
    assert.equal(calls.every((call) => call.url === `${workerUrl}/run`), true)
    assert.equal(maxActive, 2)
    assert.equal(opened.records.some((record) => record.kind === 'model-call'), false)
    const pixelExecutionId = opened.executions.find((item) => item.graphNodeId === pixelId)?.id
    const sourceExecutionId = opened.executions.find((item) => item.graphNodeId === sourceId)?.id
    const pixelFinished = opened.records.find(
      (record) => record.kind === 'node-finished' && record.executionId === pixelExecutionId,
    )
    const sourceFinished = opened.records.find(
      (record) => record.kind === 'node-finished' && record.executionId === sourceExecutionId,
    )
    assert.ok(pixelFinished?.sha256s[0])
    assert.notEqual(pixelFinished.sha256s[0], sourceFinished?.sha256s[0])
    const pixelEvent = fixture.runs
      .events(started.runId)
      .find((event) => event.graphNodeId === pixelId && event.status === 'completed')
    assert.deepEqual(pixelEvent?.artifacts[0]?.meta, {})
    assert.equal(fixture.blobs.read(sourceFinished?.sha256s[0] ?? '').mediaType, pngMediaType)

    const repeated = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, repeated.runId)
    const cached = (await (await fixture.app.request(`/runs/${repeated.runId}`)).json()) as OpenRunResult
    const cachedPixelId = cached.executions.find((item) => item.graphNodeId === pixelId)?.id
    assert.equal(cached.executions.find((item) => item.graphNodeId === pixelId)?.status, 'cached')
    assert.equal(calls.length, 2)
    const hit = cached.records.find((record) => record.kind === 'cache-hit' && record.executionId === cachedPixelId)
    assert.equal(hit?.amount, '0')
    assert.equal(hit?.currency, null)

    const bible = (await (await postBible(fixture.app, { label: 'Canon', text: 'The gate holds.' })).json()) as {
      id: string
    }
    const pinned = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: bible.id,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, pinned.runId)
    const pinnedRun = (await (await fixture.app.request(`/runs/${pinned.runId}`)).json()) as OpenRunResult
    assert.equal(pinnedRun.executions.find((item) => item.graphNodeId === pixelId)?.status, 'cached')
    assert.equal(calls.length, 2)
    await postCommand(fixture.app, graphCommands.setTierRoute.path, {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:9/other',
      concurrency: 1,
      model: 'other-image',
    })
    const rerouted = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: bible.id,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, rerouted.runId)
    const reroutedRun = (await (await fixture.app.request(`/runs/${rerouted.runId}`)).json()) as OpenRunResult
    assert.equal(reroutedRun.executions.find((item) => item.graphNodeId === pixelId)?.status, 'cached')
    assert.equal(calls.length, 2)

    fixture.blobs.delete(pixelFinished.sha256s[0] ?? '')
    const live = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, live.runId)
    assert.equal(calls.length, 3)

    fail = true
    calls.length = 0
    const broken = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: sourceId, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          {
            id: pixelId,
            typeId: 'game.pixel',
            position: { x: 40, y: 0 },
            config: { center: { width: 3, height: 3 } },
          },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001a4',
            source: sourceId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const failedRun = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: broken.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, failedRun.runId)
    const failed = (await (await fixture.app.request(`/runs/${failedRun.runId}`)).json()) as OpenRunResult
    const failedPixelId = failed.executions.find((item) => item.graphNodeId === pixelId)?.id
    const failedSourceId = failed.executions.find((item) => item.graphNodeId === sourceId)?.id
    assert.equal(failed.executions.find((item) => item.graphNodeId === pixelId)?.status, 'failed')
    const sourceHash = failed.records.find(
      (record) => record.kind === 'node-finished' && record.executionId === failedSourceId,
    )?.sha256s[0]
    assert.equal(typeof sourceHash, 'string')
    assert.equal(fixture.blobs.read(sourceHash ?? '').mediaType, pngMediaType)
    assert.deepEqual(
      failed.records.find((record) => record.kind === 'node-finished' && record.executionId === failedPixelId)?.sha256s,
      [],
    )
    assert.equal(failed.records.some((record) => record.kind === 'model-call'), false)

    fail = false
    plain = true
    calls.length = 0
    const textBody = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: sourceId, typeId: 'fixture.image', position: { x: 0, y: 0 }, config: {} },
          {
            id: pixelId,
            typeId: 'game.pixel',
            position: { x: 40, y: 0 },
            config: { 'pixel-grid': { cellSize: 2 } },
          },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001a4',
            source: sourceId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const textRun = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: textBody.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await settledRun(fixture, textRun.runId)
    const textResult = (await (await fixture.app.request(`/runs/${textRun.runId}`)).json()) as OpenRunResult
    assert.equal(textResult.executions.find((item) => item.graphNodeId === pixelId)?.status, 'failed')
    const textSource = textResult.records.find(
      (record) =>
        record.kind === 'node-finished' &&
        record.executionId === textResult.executions.find((item) => item.graphNodeId === sourceId)?.id,
    )?.sha256s[0]
    assert.equal(fixture.blobs.read(textSource ?? '').mediaType, pngMediaType)
    assert.equal(calls.length, 1)

    const badPalette = await post(fixture.app, {
      schemaVersion: 1,
      nodes: [
        {
          id: pixelId,
          typeId: 'game.pixel',
          position: { x: 0, y: 0 },
          config: { palette: Array.from({ length: 13 }, () => '#00ffaa') },
        },
      ],
      edges: [],
    })
    assert.equal(badPalette.status, 400)
    const badBoolean = await post(fixture.app, {
      schemaVersion: 1,
      nodes: [
        {
          id: pixelId,
          typeId: 'game.pixel',
          position: { x: 0, y: 0 },
          config: { 'remove-background': 'yes' },
        },
      ],
      edges: [],
    })
    assert.equal(badBoolean.status, 400)
    const accepted = await post(fixture.app, {
      schemaVersion: 1,
      nodes: [
        {
          id: pixelId,
          typeId: 'game.pixel',
          position: { x: 0, y: 0 },
          config: { 'remove-background': true, palette: ['#00FFAA'] },
        },
      ],
      edges: [],
    })
    assert.equal(accepted.status, 200)
    assert.equal(calls.length, 1)
  } finally {
    fixture.close()
  }
})

test('critic receives checklist items, strips fenced JSON, and logs rework misses on retried model-call', async () => {
  const contents: string[] = []
  const fixture = runFixture(async (_input, init) => {
    const content = requestContent(init)
    contents.push(content)
    if (!content.includes('Checklist:')) {
      const attempt = contents.filter((item) => !item.includes('Checklist:')).length
      return chatResponse(attempt === 1 ? 'OUT:first' : 'OUT:second')
    }
    const criticAttempt = contents.filter((item) => item.includes('Checklist:')).length
    if (criticAttempt === 1) {
      return chatResponse(
        '```json\n[{"itemId":"' + runItem + '","result":"missed","reason":"too short"},{"itemId":"' + runNodeC + '","result":"met","reason":null}]\n```',
      )
    }
    return chatResponse(
      '```json\n[{"itemId":"' + runItem + '","result":"missed","reason":"still off tone"},{"itemId":"' + runNodeC + '","result":"met","reason":null}]\n```',
    )
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write'), criticNode(runNodeA, 1)], edges: [] })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'needs decision')
    const criticCalls = contents.filter((item) => item.includes('Checklist:'))
    assert.equal(criticCalls.length, 2)
    assert.equal(criticCalls[0]?.includes(runItem), true)
    assert.equal(criticCalls[0]?.includes('voice'), true)
    const targetExecutionId = executionFor(fixture.runs, runId, runNodeA).id
    const generatorCalls = fixture.runs
      .records(runId)
      .filter((entry) => entry.kind === 'model-call' && entry.executionId === targetExecutionId)
    assert.equal(generatorCalls.length, 2)
    assert.equal(generatorCalls[0]?.misses, undefined)
    assert.deepEqual(generatorCalls[1]?.misses, [{ itemId: runItem, reason: 'too short' }])
    const checklistResults = fixture.runs.records(runId).filter((entry) => entry.kind === 'checklist-result')
    assert.equal(checklistResults.length, 2)
  } finally {
    fixture.close()
  }
})

test('DELETE /runs/:runId and DELETE /graphs/:id remove runs and graphs', async () => {
  const fixture = runFixture(async () => chatResponse('Draft'))
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, { schemaVersion: 1, nodes: [runNode(runNodeA, 'Write')], edges: [] })
    ).json()) as GraphDocument
    const first = (await (await startSaved(fixture.app, saved.id)).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(first.runId))
    const second = (await (await startSaved(fixture.app, saved.id)).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(second.runId))

    const delRun = await fixture.app.request(deleteRunPath(first.runId), { method: graphCommands.deleteRun.method })
    assert.equal(delRun.status, 200)
    assert.deepEqual(await delRun.json(), { ok: true })
    assert.equal(fixture.runs.has(first.runId), false)
    assert.equal(fixture.runs.has(second.runId), true)

    const missingRun = await fixture.app.request(deleteRunPath(first.runId), { method: graphCommands.deleteRun.method })
    assert.equal(missingRun.status, 404)

    const delGraph = await fixture.app.request(deleteGraphPath(saved.id), { method: graphCommands.deleteGraph.method })
    assert.equal(delGraph.status, 200)
    assert.deepEqual(await delGraph.json(), { ok: true })
    assert.equal(fixture.store.open(saved.id), null)
    assert.equal(fixture.runs.has(second.runId), false)

    const missingGraph = await fixture.app.request(deleteGraphPath(saved.id), { method: graphCommands.deleteGraph.method })
    assert.equal(missingGraph.status, 404)
  } finally {
    fixture.close()
  }
})

test('OpenRouter image 404 is stored once and does not spend the critic bound', async () => {
  const seen: { url: string; body: { model: string; prompt: string; response_format: string; output_format: string } }[] = []
  const fixture = runFixture(async (input, init) => {
    seen.push({
      url: String(input),
      body: JSON.parse(String(init?.body)) as {
        model: string
        prompt: string
        response_format: string
        output_format: string
      },
    })
    return new Response(
      JSON.stringify({
        error: {
          message: 'No endpoints found that support the requested output modalities: image, text',
          code: 404,
        },
      }),
      { status: 404, headers: { 'Content-Type': 'application/json' } },
    )
  })
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'openrouter',
          target: 'black-forest-labs/flux.2-klein-4b',
        })
      ).status,
      200,
    )
    assert.equal(
      (await postCommand(fixture.app, graphCommands.setOpenRouterCredential.path, { secret: 'sk-image' })).status,
      200,
    )
    const portraitId = '00000000-0000-4000-8000-0000000001b1'
    const criticId = '00000000-0000-4000-8000-0000000001b2'
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Boris', emotions: ['calm'] },
          },
          {
            id: criticId,
            typeId: 'core.critic-vision',
            position: { x: 40, y: 0 },
            config: {
              checklist: [{ itemId: 'face', text: 'one face' }],
              targetNodeId: portraitId,
              bound: 2,
            },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(started.runId))
    const opened = (await (await fixture.app.request(`/runs/${started.runId}`)).json()) as OpenRunResult
    const portrait = opened.executions.find((item) => item.id === `${portraitId}.0`)
    const critic = opened.executions.find((item) => item.id === `${criticId}.0`)
    assert.equal(seen.length, 1)
    assert.equal(seen[0]?.url, 'https://openrouter.ai/api/v1/images')
    assert.equal(seen[0]?.body.model, 'black-forest-labs/flux.2-klein-4b')
    assert.equal(seen[0]?.body.prompt, 'Boris\n\ncalm')
    assert.equal(seen[0]?.body.response_format, 'b64_json')
    assert.equal(seen[0]?.body.output_format, 'png')
    assert.equal(portrait?.status, 'failed')
    assert.equal(critic?.status, 'idle')
    const finished = opened.records.find(
      (record) => record.kind === 'node-finished' && record.executionId === `${portraitId}.0`,
    )
    assert.equal(
      finished?.errorMessage,
      '404: No endpoints found that support the requested output modalities: image, text',
    )
    assert.equal(opened.records.filter((record) => record.kind === 'model-call').length, 0)
    assert.equal(
      fixture.runs.events(started.runId).find((event) => event.executionId === `${portraitId}.0` && event.status === 'failed')
        ?.delta,
      finished?.errorMessage,
    )
  } finally {
    fixture.close()
  }
})

test('an OpenRouter image chat choice calls chat completions and an old snapshot stays on images', async () => {
  const seen: { url: string; body: Record<string, unknown> }[] = []
  const fixture = runFixture(async (input, init) => {
    seen.push({ url: String(input), body: JSON.parse(String(init?.body)) as Record<string, unknown> })
    return new Response(JSON.stringify({ error: { message: 'no', code: 404 } }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  const portraitId = '00000000-0000-4000-8000-0000000001c1'
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'openrouter',
          target: 'author/model',
          imageEndpoint: 'chat',
        })
      ).status,
      200,
    )
    assert.equal(
      (await postCommand(fixture.app, graphCommands.setOpenRouterCredential.path, { secret: 'sk-image' })).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Boris', emotions: ['calm'] },
          },
        ],
        edges: [],
      })
    ).json()) as GraphDocument
    assert.equal(JSON.stringify(saved).includes('imageEndpoint'), false)
    const started = (await (
      await postCommand(fixture.app, graphCommands.startRun.path, {
        graphId: saved.id,
        bibleVersionId: null,
        exemplarSha256s: [],
      })
    ).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(started.runId))
    assert.equal(seen.length, 1)
    assert.equal(seen[0]?.url, 'https://openrouter.ai/api/v1/chat/completions')
    const chatBody = seen[0]?.body as {
      model?: string
      modalities?: string[]
      prompt?: unknown
      response_format?: unknown
      messages?: { content?: { type?: string; text?: string }[] }[]
    }
    assert.equal(chatBody.model, 'author/model')
    assert.deepEqual(chatBody.modalities, ['image', 'text'])
    assert.equal(chatBody.prompt, undefined)
    assert.equal(chatBody.response_format, undefined)
    const content = chatBody.messages?.[0]?.content ?? []
    assert.equal(content.some((part) => part.text === 'Boris'), true)
    assert.equal(content.some((part) => part.text === 'calm'), true)
    assert.equal(fixture.runs.list(saved.id)[0]?.routes, 'image openrouter')
    const snapshot = fixture.runs.snapshot(started.runId) as {
      document: GraphDocument
      routes: { tier: string; imageEndpoint?: string }[]
    }
    assert.equal(JSON.stringify(snapshot.document).includes('imageEndpoint'), false)
    assert.equal(snapshot.routes.find((route) => route.tier === 'image')?.imageEndpoint, 'chat')
    const stripped = JSON.parse(JSON.stringify(snapshot)) as { routes: { tier: string; imageEndpoint?: string }[] }
    for (const route of stripped.routes) {
      if (route.tier === 'image') delete route.imageEndpoint
    }
    fixture.runs.replaceSnapshot(started.runId, stripped)
    const retried = await retryExecution(fixture.app, started.runId, { executionId: `${portraitId}.0` })
    assert.equal(retried.status, 200)
    await waitUntil(() => fixture.runs.settled(started.runId))
    assert.equal(seen.length, 2)
    assert.equal(seen[1]?.url, 'https://openrouter.ai/api/v1/images')
    assert.equal(seen[1]?.body.prompt, 'Boris\n\ncalm')
    assert.equal(seen[1]?.body.modalities, undefined)
  } finally {
    fixture.close()
  }
})

const lineagePng = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
)

function lineageFinish(
  records: readonly { kind: string; executionId: string | null; sha256s: string[]; inputSha256s?: string[] }[],
  executionId: string,
) {
  return records.filter((record) => (record.kind === 'node-finished' || record.kind === 'cache-hit') && record.executionId === executionId).at(-1)
}

function imageReply(png: Buffer) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { images: [{ image_url: { url: `data:image/png;base64,${png.toString('base64')}` } }] } }],
      usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

test('an image endpoint change misses the cached image call', async () => {
  let calls = 0
  const urls: string[] = []
  const fixture = runFixture(async (input) => {
    calls += 1
    urls.push(String(input))
    return imageReply(lineagePng)
  })
  const iconId = '00000000-0000-4000-8000-0000000001c2'
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 1,
          model: 'flux',
          imageEndpoint: 'images',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [{ id: iconId, typeId: 'game.icon', position: { x: 0, y: 0 }, config: { instruction: 'Ruby' } }],
        edges: [],
      })
    ).json()) as GraphDocument
    const first = (await (await startSaved(fixture.app, saved.id)).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(first.runId))
    const firstRun = (await (await fixture.app.request(`/runs/${first.runId}`)).json()) as OpenRunResult
    assert.equal(firstRun.executions.find((item) => item.graphNodeId === iconId)?.status, 'completed')
    assert.equal(firstRun.records.filter((record) => record.kind === 'model-call').length, 1)
    assert.equal(calls, 1)
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 1,
          model: 'flux',
          imageEndpoint: 'chat',
        })
      ).status,
      200,
    )
    const second = (await (await startSaved(fixture.app, saved.id)).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(second.runId))
    const secondRun = (await (await fixture.app.request(`/runs/${second.runId}`)).json()) as OpenRunResult
    assert.equal(secondRun.executions.find((item) => item.graphNodeId === iconId)?.status, 'completed')
    assert.equal(secondRun.records.filter((record) => record.kind === 'model-call').length, 1)
    assert.equal(secondRun.records.some((record) => record.kind === 'cache-hit'), false)
    assert.equal(calls, 2)
    assert.deepEqual(urls, [
      'http://127.0.0.1:11434/v1/chat/completions',
      'http://127.0.0.1:11434/v1/chat/completions',
    ])
  } finally {
    fixture.close()
  }
})

test('comfy is stored only on a local image route with a model', async () => {
  const { app, db } = tierApp()
  const checkpoint = 'sd15/v1-5-pruned-emaonly.safetensors'
  const saved = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'image',
    mode: 'local',
    target: 'http://127.0.0.1:8188',
    concurrency: 2,
    model: checkpoint,
    imageEndpoint: 'comfy',
  })
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), {
    tier: 'image',
    mode: 'local',
    target: 'http://127.0.0.1:8188',
    concurrency: 2,
    model: checkpoint,
    imageEndpoint: 'comfy',
  })
  db.prepare(
    `INSERT INTO tier_routes (tier, mode, target, concurrency, model, imageEndpoint) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run('text', 'openrouter', 'author/model', null, 'leftover', null)
  createTierRouteStore(db)
  assert.deepEqual(routeRows(db), [
    {
      tier: 'image',
      mode: 'local',
      target: 'http://127.0.0.1:8188',
      concurrency: 2,
      model: checkpoint,
      imageEndpoint: 'comfy',
    },
    {
      tier: 'text',
      mode: 'openrouter',
      target: 'author/model',
      concurrency: null,
      model: null,
      imageEndpoint: null,
    },
  ])
  const listed = await app.request(graphCommands.listTierRoutes.path)
  assert.equal(listed.status, 200)
  const body = (await listed.json()) as { routes: { tier: string; imageEndpoint: string | null; model: string | null }[] }
  assert.equal(body.routes.find((route) => route.tier === 'image')?.imageEndpoint, 'comfy')
  assert.equal(body.routes.find((route) => route.tier === 'image')?.model, checkpoint)
  const before = routeRows(db)
  const refused = [
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8188', imageEndpoint: 'comfy' },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8188', model: '', imageEndpoint: 'comfy' },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8188', model: '   ', imageEndpoint: 'comfy' },
    { tier: 'image', mode: 'openrouter', target: 'author/model', imageEndpoint: 'comfy' },
    { tier: 'image', mode: 'openrouter', target: 'author/model', model: checkpoint, imageEndpoint: 'comfy' },
    { tier: 'text', mode: 'local', target: 'http://127.0.0.1:8188', model: checkpoint, imageEndpoint: 'comfy' },
    { tier: 'vision', mode: 'openrouter', target: 'author/model', imageEndpoint: 'comfy' },
    { tier: 'vision', mode: 'local', target: 'http://127.0.0.1:8188', model: checkpoint, imageEndpoint: 'comfy' },
    { tier: 'image', mode: 'local', target: 'http://user:pass@127.0.0.1:8188', model: checkpoint, imageEndpoint: 'comfy' },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8188', model: checkpoint, imageEndpoint: 'comfy', concurrency: 0 },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8188', model: checkpoint, imageEndpoint: 'comfy', concurrency: null },
    { tier: 'image', mode: 'local', target: 'http://127.0.0.1:8188', model: checkpoint, imageEndpoint: 'comfy', concurrency: 1.5 },
  ]
  for (const item of refused) {
    const response = await postCommand(app, graphCommands.setTierRoute.path, item)
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: { code: 'invalid-route', message: 'That route cannot be stored.' } })
  }
  assert.deepEqual(routeRows(db), before)
  const omitted = await postCommand(app, graphCommands.setTierRoute.path, {
    tier: 'image',
    mode: 'local',
    target: 'http://127.0.0.1:8188',
    model: checkpoint,
    imageEndpoint: 'comfy',
  })
  assert.equal(omitted.status, 200)
  assert.equal(((await omitted.json()) as { concurrency: number | null }).concurrency, 1)
  assert.equal(routeRows(db).find((row) => row.tier === 'image')?.concurrency, 1)
})

test('a local comfy image route queues the stored checkpoint and a second model misses the cache', async () => {
  const firstModel = 'sd15/v1-5-pruned-emaonly.safetensors'
  const secondModel = 'flux/flux1-dev.safetensors'
  const secondPng = Buffer.from(lineagePng)
  secondPng[secondPng.length - 1] = 0x83
  const prompts: string[] = []
  const fixture = runFixture(async (input, init) => {
    const url = new URL(String(input))
    if (url.pathname === '/prompt') {
      const body = JSON.parse(String(init?.body)) as {
        prompt: Record<string, { class_type: string; inputs: { ckpt_name?: string } }>
      }
      const ckpt = Object.values(body.prompt).find((node) => node.class_type === 'CheckpointLoaderSimple')?.inputs.ckpt_name
      prompts.push(ckpt ?? '')
      const promptId = `prompt-${prompts.length}`
      return new Response(JSON.stringify({ prompt_id: promptId }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (url.pathname.startsWith('/history/')) {
      const promptId = decodeURIComponent(url.pathname.slice('/history/'.length))
      return new Response(
        JSON.stringify({
          [promptId]: {
            outputs: { '7': { images: [{ filename: `${promptId}.png`, subfolder: '', type: 'output' }] } },
            status: { status_str: 'success', completed: true },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (url.pathname === '/view') {
      const filename = url.searchParams.get('filename') ?? ''
      const png = filename.startsWith('prompt-2') ? secondPng : lineagePng
      return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png' } })
    }
    throw new Error(`unexpected ${url.pathname}`)
  })
  const iconId = '00000000-0000-4000-8000-0000000001c3'
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:8188',
          concurrency: 2,
          model: firstModel,
          imageEndpoint: 'comfy',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [{ id: iconId, typeId: 'game.icon', position: { x: 0, y: 0 }, config: { instruction: 'Ruby' } }],
        edges: [],
      })
    ).json()) as GraphDocument
    assert.equal(JSON.stringify(saved).includes('comfy'), false)
    const first = (await (await startSaved(fixture.app, saved.id)).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(first.runId))
    const firstRun = (await (await fixture.app.request(`/runs/${first.runId}`)).json()) as OpenRunResult
    assert.equal(firstRun.executions.find((item) => item.graphNodeId === iconId)?.status, 'completed')
    const firstCall = firstRun.records.find((record) => record.kind === 'model-call')
    assert.equal(firstCall?.amount, '0')
    assert.equal(firstCall?.currency, null)
    assert.equal(firstCall?.mode, 'local')
    assert.deepEqual(prompts, [firstModel])
    const snapshot = fixture.runs.snapshot(first.runId) as {
      document: GraphDocument
      routes: { tier: string; imageEndpoint?: string; model?: string | null }[]
    }
    assert.equal(JSON.stringify(snapshot.document).includes('comfy'), false)
    assert.equal(snapshot.routes.find((route) => route.tier === 'image')?.imageEndpoint, 'comfy')
    assert.equal(snapshot.routes.find((route) => route.tier === 'image')?.model, firstModel)
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:8188',
          concurrency: 2,
          model: secondModel,
          imageEndpoint: 'comfy',
        })
      ).status,
      200,
    )
    const second = (await (await startSaved(fixture.app, saved.id)).json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(second.runId))
    const secondRun = (await (await fixture.app.request(`/runs/${second.runId}`)).json()) as OpenRunResult
    assert.equal(secondRun.executions.find((item) => item.graphNodeId === iconId)?.status, 'completed')
    assert.equal(secondRun.records.some((record) => record.kind === 'cache-hit'), false)
    assert.equal(secondRun.records.filter((record) => record.kind === 'model-call').length, 1)
    assert.deepEqual(prompts, [firstModel, secondModel])
    const secondCall = secondRun.records.find((record) => record.kind === 'model-call')
    assert.notEqual(secondCall?.sha256s[0], firstCall?.sha256s[0])
  } finally {
    fixture.close()
  }
})

test('export copies a pixel terminal and not the accepted image', async () => {
  const pixelPng = Buffer.from(lineagePng)
  pixelPng[pixelPng.length - 1] = 0x83
  const fixture = runFixture(
    async (_url, init) => {
      if (init?.body instanceof FormData) {
        return new Response(pixelPng, { status: 200, headers: { 'content-type': pngMediaType } })
      }
      return imageReply(lineagePng)
    },
    undefined,
    workerUrl,
  )
  const iconId = '00000000-0000-4000-8000-0000000001d1'
  const pixelId = '00000000-0000-4000-8000-0000000001d2'
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 1,
          model: 'flux',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: iconId, typeId: 'game.icon', position: { x: 0, y: 0 }, config: { instruction: 'Ruby' } },
          {
            id: pixelId,
            typeId: 'game.pixel',
            position: { x: 40, y: 0 },
            config: { resize: { width: 8, height: 8 } },
          },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001d3',
            source: iconId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const icon = executionFor(fixture.runs, runId, iconId)
    const pixel = executionFor(fixture.runs, runId, pixelId)
    const records = fixture.runs.records(runId)
    const iconHash = lineageFinish(records, icon.id)?.sha256s[0]
    const pixelFinish = lineageFinish(records, pixel.id)
    assert.ok(iconHash)
    assert.ok(pixelFinish?.sha256s[0])
    assert.notEqual(pixelFinish.sha256s[0], iconHash)
    assert.deepEqual(pixelFinish.inputSha256s, [iconHash])
    fixture.runs.append(runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: icon.id,
      sha256s: [iconHash],
      action: 'accept',
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      const opened = await fixture.app.request(`/runs/${runId}`)
      assert.equal(opened.status, 200)
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as {
        sha256: string
        nodeType: string
      }[]
      assert.deepEqual(
        manifest.map((entry) => ({ sha256: entry.sha256, nodeType: entry.nodeType })),
        [{ sha256: pixelFinish.sha256s[0], nodeType: 'game.pixel' }],
      )
      assert.equal(existsSync(join(exportDir, `${pixelFinish.sha256s[0]}.png`)), true)
      assert.equal(existsSync(join(exportDir, `${iconHash}.png`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export passthrough keeps the accepted checksum and names the follower', async () => {
  const fixture = runFixture(async () => imageReply(lineagePng))
  const iconId = '00000000-0000-4000-8000-0000000001d4'
  const pixelId = '00000000-0000-4000-8000-0000000001d5'
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 1,
          model: 'flux',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: iconId, typeId: 'game.icon', position: { x: 0, y: 0 }, config: { instruction: 'Ruby' } },
          { id: pixelId, typeId: 'game.pixel', position: { x: 40, y: 0 }, config: {} },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001d6',
            source: iconId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const icon = executionFor(fixture.runs, runId, iconId)
    const pixel = executionFor(fixture.runs, runId, pixelId)
    const records = fixture.runs.records(runId)
    const iconHash = lineageFinish(records, icon.id)?.sha256s[0]
    const pixelFinish = lineageFinish(records, pixel.id)
    assert.ok(iconHash)
    assert.equal(pixelFinish?.sha256s[0], iconHash)
    assert.deepEqual(pixelFinish?.inputSha256s, [iconHash])
    fixture.runs.append(runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: icon.id,
      sha256s: [iconHash],
      action: 'accept',
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as {
        sha256: string
        nodeType: string
      }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [iconHash])
      assert.deepEqual(manifest.map((entry) => entry.nodeType), ['game.pixel'])
      assert.deepEqual(readdirSync(exportDir).filter((name) => name.endsWith('.png')), [`${iconHash}.png`])
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export copies two branch terminals in plan-edge order', async () => {
  const leftId = '00000000-0000-4000-8000-0000000001e1'
  const rightId = '00000000-0000-4000-8000-0000000001e2'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft')
    if (instruction === 'Left') return chatResponse('Left text')
    if (instruction === 'Right') return chatResponse('Right text')
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(leftId, 'Left'), runNode(rightId, 'Right'), criticNode(runNodeA, 0)],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001e3',
            source: runNodeA,
            sourcePort: 'text',
            target: leftId,
            targetPort: 'text',
          },
          {
            id: '00000000-0000-4000-8000-0000000001e4',
            source: runNodeA,
            sourcePort: 'text',
            target: rightId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const source = executionFor(fixture.runs, runId, runNodeA)
    const left = executionFor(fixture.runs, runId, leftId)
    const right = executionFor(fixture.runs, runId, rightId)
    const records = fixture.runs.records(runId)
    const sourceHash = lineageFinish(records, source.id)?.sha256s[0] ?? ''
    const leftHash = lineageFinish(records, left.id)?.sha256s[0] ?? ''
    const rightHash = lineageFinish(records, right.id)?.sha256s[0] ?? ''
    assert.deepEqual(lineageFinish(records, left.id)?.inputSha256s, [sourceHash])
    assert.deepEqual(lineageFinish(records, right.id)?.inputSha256s, [sourceHash])
    assert.equal((await decideExecution(fixture.app, runId, { executionId: source.id, sha256: sourceHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string; nodeType: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [leftHash, rightHash])
      assert.deepEqual(manifest.map((entry) => entry.nodeType), ['game.text', 'game.text'])
      assert.equal(readFileSync(join(exportDir, `${leftHash}.txt`), 'utf8'), 'Left text')
      assert.equal(readFileSync(join(exportDir, `${rightHash}.txt`), 'utf8'), 'Right text')
      assert.equal(existsSync(join(exportDir, `${sourceHash}.txt`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export omits a follower whose critic has not accepted and still copies the other branch', async () => {
  const heldId = '00000000-0000-4000-8000-0000000001e5'
  const freeId = '00000000-0000-4000-8000-0000000001e6'
  const heldCritic = '00000000-0000-4000-8000-0000000001e7'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft')
    if (instruction === 'Held') return chatResponse('Held text')
    if (instruction === 'Free') return chatResponse('Free text')
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          runNode(runNodeA, 'Write'),
          runNode(heldId, 'Held'),
          runNode(freeId, 'Free'),
          criticNode(runNodeA, 0),
          {
            id: heldCritic,
            typeId: 'core.critic-text',
            position: { x: 8, y: 8 },
            config: {
              checklist: [
                { itemId: runItem, text: 'voice' },
                { itemId: runNodeC, text: 'tone' },
              ],
              targetNodeId: heldId,
              bound: 0,
            },
          },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001e8',
            source: runNodeA,
            sourcePort: 'text',
            target: heldId,
            targetPort: 'text',
          },
          {
            id: '00000000-0000-4000-8000-0000000001e9',
            source: runNodeA,
            sourcePort: 'text',
            target: freeId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const source = executionFor(fixture.runs, runId, runNodeA)
    const held = executionFor(fixture.runs, runId, heldId)
    const free = executionFor(fixture.runs, runId, freeId)
    assert.equal(executionFor(fixture.runs, runId, heldCritic).status, 'waiting for approval')
    const records = fixture.runs.records(runId)
    const sourceHash = lineageFinish(records, source.id)?.sha256s[0] ?? ''
    const heldHash = lineageFinish(records, held.id)?.sha256s[0] ?? ''
    const freeHash = lineageFinish(records, free.id)?.sha256s[0] ?? ''
    assert.equal((await decideExecution(fixture.app, runId, { executionId: source.id, sha256: sourceHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [freeHash])
      assert.equal(existsSync(join(exportDir, `${heldHash}.txt`)), false)
      assert.equal(existsSync(join(exportDir, `${sourceHash}.txt`)), false)
      assert.equal(existsSync(join(fixture.dataDir, 'blobs', heldHash)), true)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export omits an atlas join when one input is rejected and still copies another lineage', async () => {
  const angryPng = Buffer.from(lineagePng)
  angryPng[angryPng.length - 1] = 0x83
  const sheetPng = Buffer.from(lineagePng)
  sheetPng[sheetPng.length - 2] = 0x11
  const portraitId = '00000000-0000-4000-8000-0000000001f1'
  const pixelId = '00000000-0000-4000-8000-0000000001f2'
  const fixture = runFixture(
    async (_url, init) => {
      if (init?.body instanceof FormData) {
        return new Response(sheetPng, { status: 200, headers: { 'content-type': pngMediaType } })
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: { content?: unknown }[] }
      const content = body.messages?.[0]?.content
      if (Array.isArray(content)) {
        const emotion = content.find((part) => part && typeof part === 'object' && 'text' in part && (part.text === 'angry' || part.text === 'calm')) as
          | { text?: string }
          | undefined
        return imageReply(emotion?.text === 'angry' ? angryPng : lineagePng)
      }
      const instruction = typeof content === 'string' ? content.split('\n\n')[0] : ''
      if (instruction === 'Write') return chatResponse('Side draft')
      return chatResponse(metJudgment())
    },
    undefined,
    workerUrl,
  )
  try {
    await localTextRoute(fixture.app)
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 1,
          model: 'flux',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Kai', emotions: ['calm', 'angry'] },
          },
          {
            id: pixelId,
            typeId: 'game.pixel',
            position: { x: 40, y: 0 },
            config: { atlas: { columns: 2, cellWidth: 8, cellHeight: 8 } },
          },
          runNode(runNodeA, 'Write'),
          criticNode(runNodeA, 0),
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001f3',
            source: portraitId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const calm = fixture.runs.executions(runId).find((execution) => execution.id === `${portraitId}.0`)
    const angry = fixture.runs.executions(runId).find((execution) => execution.id === `${portraitId}.1`)
    const pixel = executionFor(fixture.runs, runId, pixelId)
    const text = executionFor(fixture.runs, runId, runNodeA)
    assert.ok(calm)
    assert.ok(angry)
    const records = fixture.runs.records(runId)
    const calmHash = lineageFinish(records, calm.id)?.sha256s[0] ?? ''
    const angryHash = lineageFinish(records, angry.id)?.sha256s[0] ?? ''
    const pixelFinish = lineageFinish(records, pixel.id)
    const textHash = lineageFinish(records, text.id)?.sha256s[0] ?? ''
    assert.notEqual(calmHash, angryHash)
    assert.deepEqual(pixelFinish?.inputSha256s, [calmHash, angryHash])
    assert.equal((await decideExecution(fixture.app, runId, { executionId: text.id, sha256: textHash, action: 'accept' })).status, 200)
    fixture.runs.append(runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: calm.id,
      sha256s: [calmHash],
      action: 'accept',
    })
    fixture.runs.append(runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: angry.id,
      sha256s: [angryHash],
      action: 'reject',
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string; nodeType: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [textHash])
      assert.equal(manifest[0]?.nodeType, 'game.text')
      assert.equal(existsSync(join(exportDir, `${pixelFinish?.sha256s[0]}.png`)), false)
      assert.equal(existsSync(join(fixture.dataDir, 'blobs', angryHash)), true)
      assert.equal(existsSync(join(fixture.dataDir, 'blobs', pixelFinish?.sha256s[0] ?? '')), true)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('an accepted portrait child does not take its sibling emotion as a follower input', async () => {
  const angryPng = Buffer.from(lineagePng)
  angryPng[angryPng.length - 1] = 0x83
  const portraitId = '00000000-0000-4000-8000-0000000001f4'
  const pixelId = '00000000-0000-4000-8000-0000000001f5'
  const fixture = runFixture(async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: { content?: { text?: string }[] }[] }
    const content = body.messages?.[0]?.content ?? []
    const emotion = content.find((part) => part.text === 'angry' || part.text === 'calm')
    return imageReply(emotion?.text === 'angry' ? angryPng : lineagePng)
  })
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 1,
          model: 'flux',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Kai', emotions: ['calm', 'angry'] },
          },
          { id: pixelId, typeId: 'game.pixel', position: { x: 40, y: 0 }, config: {} },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001f6',
            source: portraitId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const records = fixture.runs.records(runId)
    const calmHash = lineageFinish(records, `${portraitId}.0`)?.sha256s[0] ?? ''
    const angryHash = lineageFinish(records, `${portraitId}.1`)?.sha256s[0] ?? ''
    const calmPixel = lineageFinish(records, `${pixelId}.0`)
    const angryPixel = lineageFinish(records, `${pixelId}.1`)
    assert.notEqual(calmHash, angryHash)
    assert.deepEqual(calmPixel?.inputSha256s, [calmHash])
    assert.deepEqual(angryPixel?.inputSha256s, [angryHash])
    fixture.runs.append(runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: `${portraitId}.0`,
      sha256s: [calmHash],
      action: 'accept',
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string; nodeType: string }[]
      assert.equal(manifest.length, 1)
      assert.equal(manifest[0]?.sha256, calmPixel?.sha256s[0])
      assert.equal(manifest[0]?.nodeType, 'game.pixel')
      assert.equal(existsSync(join(exportDir, `${angryHash}.png`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

async function acceptedTextPair(fixture: ReturnType<typeof runFixture>, downstreamId: string) {
  await localTextRoute(fixture.app)
  const sideId = '00000000-0000-4000-8000-0000000001b4'
  const saved = (await (
    await post(fixture.app, {
      schemaVersion: 1,
      nodes: [
        runNode(runNodeA, 'Write'),
        runNode(downstreamId, 'Tail'),
        runNode(sideId, 'Side'),
        criticNode(runNodeA, 0),
        {
          id: '00000000-0000-4000-8000-0000000001b5',
          typeId: 'core.critic-text',
          position: { x: 12, y: 0 },
          config: {
            checklist: [
              { itemId: runItem, text: 'voice' },
              { itemId: runNodeC, text: 'tone' },
            ],
            targetNodeId: sideId,
            bound: 0,
          },
        },
      ],
      edges: [
        {
          id: '00000000-0000-4000-8000-0000000001b6',
          source: runNodeA,
          sourcePort: 'text',
          target: downstreamId,
          targetPort: 'text',
        },
      ],
    })
  ).json()) as GraphDocument
  const started = await startSaved(fixture.app, saved.id)
  const { runId } = (await started.json()) as { runId: string }
  await waitUntil(() => fixture.runs.settled(runId))
  const source = executionFor(fixture.runs, runId, runNodeA)
  const tail = executionFor(fixture.runs, runId, downstreamId)
  const side = executionFor(fixture.runs, runId, sideId)
  const records = fixture.runs.records(runId)
  const sourceHash = lineageFinish(records, source.id)?.sha256s[0] ?? ''
  const tailHash = lineageFinish(records, tail.id)?.sha256s[0] ?? ''
  const sideHash = lineageFinish(records, side.id)?.sha256s[0] ?? ''
  assert.equal((await decideExecution(fixture.app, runId, { executionId: source.id, sha256: sourceHash, action: 'accept' })).status, 200)
  assert.equal((await decideExecution(fixture.app, runId, { executionId: side.id, sha256: sideHash, action: 'accept' })).status, 200)
  return { runId, source, tail, side, sourceHash, tailHash, sideHash }
}

test('export copies nothing when a follower is queued, failed, or finished from another accepted checksum', async () => {
  const tailId = '00000000-0000-4000-8000-0000000001b7'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft')
    if (instruction === 'Tail') return chatResponse('Tail text')
    if (instruction === 'Side') return chatResponse('Side text')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await acceptedTextPair(fixture, tailId)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      writeFileSync(join(exportDir, 'keeper.txt'), 'stay', 'utf8')
      fixture.runs.setStatus(ready.runId, ready.tail.id, 'queued')
      const queued = await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })
      assert.equal(queued.status, 500)
      assert.equal(((await queued.json()) as { error: { code: string; message: string } }).error.message, 'Nothing was copied.')
      assert.equal(existsSync(join(exportDir, `${ready.sideHash}.txt`)), false)
      assert.equal(existsSync(join(exportDir, 'manifest.json')), false)
      assert.equal(readFileSync(join(exportDir, 'keeper.txt'), 'utf8'), 'stay')

      fixture.runs.setStatus(ready.runId, ready.tail.id, 'failed')
      const failed = await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })
      assert.equal(failed.status, 500)
      assert.equal(((await failed.json()) as { error: { code: string } }).error.code, errorCodes.exportFailed)
      assert.equal(readdirSync(exportDir).filter((name) => name !== 'keeper.txt').length, 0)

      fixture.runs.setStatus(ready.runId, ready.tail.id, 'completed')
      const other = fixture.blobs.writeText('other tail')
      fixture.runs.append(ready.runId, {
        kind: 'node-finished',
        at: new Date().toISOString(),
        executionId: ready.tail.id,
        sha256s: [other.sha256],
        inputSha256s: [ready.sideHash],
      })
      const mismatched = await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })
      assert.equal(mismatched.status, 500)
      assert.equal(((await mismatched.json()) as { error: { code: string } }).error.code, errorCodes.exportFailed)
      assert.equal(existsSync(join(exportDir, `${ready.sideHash}.txt`)), false)
      assert.equal(readFileSync(join(exportDir, 'keeper.txt'), 'utf8'), 'stay')
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export copies nothing when a follower finish has no stored input checksums', async () => {
  const tailId = '00000000-0000-4000-8000-0000000001b8'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft')
    if (instruction === 'Tail') return chatResponse('Tail text')
    if (instruction === 'Side') return chatResponse('Side text')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await acceptedTextPair(fixture, tailId)
    const bare = fixture.blobs.writeText('bare tail')
    fixture.runs.append(ready.runId, {
      kind: 'node-finished',
      at: new Date().toISOString(),
      executionId: ready.tail.id,
      sha256s: [bare.sha256],
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      writeFileSync(join(exportDir, 'keeper.txt'), 'stay', 'utf8')
      const failed = await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })
      const failedBody = (await failed.json()) as { error: { code: string; message: string } }
      assert.equal(failed.status, 500)
      assert.equal(failedBody.error.code, errorCodes.exportFailed)
      assert.equal(failedBody.error.message, 'Nothing was copied.')
      assert.equal(existsSync(join(exportDir, `${ready.sideHash}.txt`)), false)
      assert.equal(existsSync(join(exportDir, `${ready.tailHash}.txt`)), false)
      assert.equal(readFileSync(join(exportDir, 'keeper.txt'), 'utf8'), 'stay')
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('edit-and-rerun requeues downstream followers and export copies the new tail', async () => {
  let writes = 0
  const tailId = '00000000-0000-4000-8000-0000000001b9'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    const content = requestContent(init)
    if (instruction === 'Write' || instruction === 'Rewrite') {
      writes += 1
      return chatResponse(writes === 1 ? 'Draft one' : 'Draft two')
    }
    if (instruction === 'Tail') return chatResponse(content.includes('Draft two') ? 'Tail two' : 'Tail one')
    if (writes === 1) return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'too sharp' }]))
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(tailId, 'Tail'), criticNode(runNodeA, 0)],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001ba',
            source: runNodeA,
            sourcePort: 'text',
            target: tailId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const source = executionFor(fixture.runs, runId, runNodeA)
    const tail = executionFor(fixture.runs, runId, tailId)
    assert.equal(executionFor(fixture.runs, runId, runCritic).status, 'needs decision')
    assert.equal(tail.status, 'completed')
    const firstTail = lineageFinish(fixture.runs.records(runId), tail.id)?.sha256s[0] ?? ''
    const edited = await editAndRerun(fixture.app, runId, {
      executionId: source.id,
      config: { kind: 'lore', instruction: 'Rewrite' },
    })
    assert.equal(edited.status, 200)
    assert.equal(
      fixture.runs.events(runId).filter((event) => event.executionId === tail.id && event.status === 'queued').length,
      2,
    )
    await waitUntil(() => fixture.runs.settled(runId))
    const sourceHash = lineageFinish(fixture.runs.records(runId), source.id)?.sha256s[0] ?? ''
    const tailFinish = lineageFinish(fixture.runs.records(runId), tail.id)
    assert.notEqual(tailFinish?.sha256s[0], firstTail)
    assert.deepEqual(tailFinish?.inputSha256s, [sourceHash])
    assert.equal((await decideExecution(fixture.app, runId, { executionId: source.id, sha256: sourceHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string; nodeType: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [tailFinish?.sha256s[0]])
      assert.equal(manifest[0]?.nodeType, 'game.text')
      assert.equal(readFileSync(join(exportDir, `${tailFinish?.sha256s[0]}.txt`), 'utf8'), 'Tail two')
      assert.equal(existsSync(join(exportDir, `${firstTail}.txt`)), false)
      assert.equal(existsSync(join(exportDir, `${sourceHash}.txt`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('retry requeues a finished downstream follower', async () => {
  let upstreams = 0
  const tailId = '00000000-0000-4000-8000-0000000001bb'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    const content = requestContent(init)
    if (instruction === 'Upstream') {
      upstreams += 1
      return chatResponse(upstreams === 1 ? 'Up one' : 'Up two')
    }
    if (instruction === 'Tail') return chatResponse(content.includes('Up two') ? 'Tail two' : 'Tail one')
    return chatResponse('unused')
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Upstream'), runNode(tailId, 'Tail')],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001bc',
            source: runNodeA,
            sourcePort: 'text',
            target: tailId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const source = executionFor(fixture.runs, runId, runNodeA)
    const tail = executionFor(fixture.runs, runId, tailId)
    const firstTail = lineageFinish(fixture.runs.records(runId), tail.id)?.sha256s[0] ?? ''
    fixture.runs.setStatus(runId, source.id, 'failed')
    const retried = await retryExecution(fixture.app, runId, { executionId: source.id })
    assert.equal(retried.status, 200)
    assert.equal(
      fixture.runs.events(runId).filter((event) => event.executionId === tail.id && event.status === 'queued').length,
      2,
    )
    await waitUntil(() => fixture.runs.settled(runId))
    const sourceHash = lineageFinish(fixture.runs.records(runId), source.id)?.sha256s[0] ?? ''
    const tailFinish = lineageFinish(fixture.runs.records(runId), tail.id)
    assert.deepEqual(tailFinish?.inputSha256s, [sourceHash])
    assert.notEqual(tailFinish?.sha256s[0], firstTail)
    fixture.runs.append(runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: source.id,
      sha256s: [sourceHash],
      action: 'accept',
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [tailFinish?.sha256s[0]])
      assert.equal(readFileSync(join(exportDir, `${tailFinish?.sha256s[0]}.txt`), 'utf8'), 'Tail two')
      assert.equal(existsSync(join(exportDir, `${firstTail}.txt`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export copies nothing while a follower is running or retrying', async () => {
  const tailId = '00000000-0000-4000-8000-0000000001c4'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft')
    if (instruction === 'Tail') return chatResponse('Tail text')
    if (instruction === 'Side') return chatResponse('Side text')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await acceptedTextPair(fixture, tailId)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      writeFileSync(join(exportDir, 'keeper.txt'), 'stay', 'utf8')
      for (const status of ['running', 'retrying'] as const) {
        fixture.runs.setStatus(ready.runId, ready.tail.id, status)
        const failed = await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })
        const body = (await failed.json()) as { error: { code: string; message: string } }
        assert.equal(failed.status, 500)
        assert.equal(body.error.code, errorCodes.exportFailed)
        assert.equal(body.error.message, 'Nothing was copied.')
        assert.equal(existsSync(join(exportDir, `${ready.sideHash}.txt`)), false)
        assert.equal(readFileSync(join(exportDir, 'keeper.txt'), 'utf8'), 'stay')
      }
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export copies the far end of a two-hop chain', async () => {
  const midId = '00000000-0000-4000-8000-0000000001c5'
  const tailId = '00000000-0000-4000-8000-0000000001c6'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft')
    if (instruction === 'Mid') return chatResponse('Middle')
    if (instruction === 'Tail') return chatResponse('End')
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(midId, 'Mid'), runNode(tailId, 'Tail'), criticNode(runNodeA, 0)],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001c7',
            source: runNodeA,
            sourcePort: 'text',
            target: midId,
            targetPort: 'text',
          },
          {
            id: '00000000-0000-4000-8000-0000000001c8',
            source: midId,
            sourcePort: 'text',
            target: tailId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const source = executionFor(fixture.runs, runId, runNodeA)
    const mid = executionFor(fixture.runs, runId, midId)
    const tail = executionFor(fixture.runs, runId, tailId)
    const records = fixture.runs.records(runId)
    const sourceHash = lineageFinish(records, source.id)?.sha256s[0] ?? ''
    const midHash = lineageFinish(records, mid.id)?.sha256s[0] ?? ''
    const tailHash = lineageFinish(records, tail.id)?.sha256s[0] ?? ''
    assert.equal((await decideExecution(fixture.app, runId, { executionId: source.id, sha256: sourceHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [tailHash])
      assert.equal(existsSync(join(exportDir, `${midHash}.txt`)), false)
      assert.equal(existsSync(join(exportDir, `${sourceHash}.txt`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('edit-and-rerun requeues past the direct follower', async () => {
  let writes = 0
  const midId = '00000000-0000-4000-8000-0000000001c9'
  const tailId = '00000000-0000-4000-8000-0000000001ca'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write' || instruction === 'Rewrite') {
      writes += 1
      return chatResponse(writes === 1 ? 'Draft one' : 'Draft two')
    }
    if (instruction === 'Mid' || instruction === 'Tail') return chatResponse(instruction)
    if (writes === 1) return chatResponse(JSON.stringify([{ itemId: runItem, result: 'missed', reason: 'too sharp' }]))
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [runNode(runNodeA, 'Write'), runNode(midId, 'Mid'), runNode(tailId, 'Tail'), criticNode(runNodeA, 0)],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001cb',
            source: runNodeA,
            sourcePort: 'text',
            target: midId,
            targetPort: 'text',
          },
          {
            id: '00000000-0000-4000-8000-0000000001cc',
            source: midId,
            sourcePort: 'text',
            target: tailId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const edited = await editAndRerun(fixture.app, runId, {
      executionId: executionFor(fixture.runs, runId, runNodeA).id,
      config: { kind: 'lore', instruction: 'Rewrite' },
    })
    assert.equal(edited.status, 200)
    const mid = executionFor(fixture.runs, runId, midId)
    const tail = executionFor(fixture.runs, runId, tailId)
    assert.equal(fixture.runs.events(runId).filter((event) => event.executionId === mid.id && event.status === 'queued').length, 2)
    assert.equal(fixture.runs.events(runId).filter((event) => event.executionId === tail.id && event.status === 'queued').length, 2)
  } finally {
    fixture.close()
  }
})

test('export omits a join for a missing or undecided input', async () => {
  const angryPng = Buffer.from(lineagePng)
  angryPng[angryPng.length - 1] = 0x83
  const sheetPng = Buffer.from(lineagePng)
  sheetPng[sheetPng.length - 2] = 0x11
  const portraitId = '00000000-0000-4000-8000-0000000001cd'
  const pixelId = '00000000-0000-4000-8000-0000000001ce'
  const fixture = runFixture(
    async (_url, init) => {
      if (init?.body instanceof FormData) {
        return new Response(sheetPng, { status: 200, headers: { 'content-type': pngMediaType } })
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: { content?: unknown }[] }
      const content = body.messages?.[0]?.content
      if (Array.isArray(content)) {
        const emotion = content.find((part) => part && typeof part === 'object' && 'text' in part && (part.text === 'angry' || part.text === 'calm')) as
          | { text?: string }
          | undefined
        return imageReply(emotion?.text === 'angry' ? angryPng : lineagePng)
      }
      const instruction = typeof content === 'string' ? content.split('\n\n')[0] : ''
      if (instruction === 'Write') return chatResponse('Side draft')
      return chatResponse(metJudgment())
    },
    undefined,
    workerUrl,
  )
  try {
    await localTextRoute(fixture.app)
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 1,
          model: 'flux',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          {
            id: portraitId,
            typeId: 'game.portrait',
            position: { x: 0, y: 0 },
            config: { character: 'Kai', emotions: ['calm', 'angry'] },
          },
          {
            id: pixelId,
            typeId: 'game.pixel',
            position: { x: 40, y: 0 },
            config: { atlas: { columns: 2, cellWidth: 8, cellHeight: 8 } },
          },
          runNode(runNodeA, 'Write'),
          criticNode(runNodeA, 0),
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001cf',
            source: portraitId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const pixel = executionFor(fixture.runs, runId, pixelId)
    const text = executionFor(fixture.runs, runId, runNodeA)
    const records = fixture.runs.records(runId)
    const pixelHash = lineageFinish(records, pixel.id)?.sha256s[0] ?? ''
    const textHash = lineageFinish(records, text.id)?.sha256s[0] ?? ''
    assert.equal((await decideExecution(fixture.app, runId, { executionId: text.id, sha256: textHash, action: 'accept' })).status, 200)
    fixture.runs.append(runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: pixel.id,
      sha256s: [pixelHash],
      action: 'accept',
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const undecided = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(undecided.map((entry) => entry.sha256), [textHash])
      assert.equal(existsSync(join(exportDir, `${pixelHash}.png`)), false)
      unlinkSync(join(exportDir, 'manifest.json'))
      unlinkSync(join(exportDir, `${textHash}.txt`))
      fixture.runs.append(runId, {
        kind: 'node-finished',
        at: new Date().toISOString(),
        executionId: `${portraitId}.0`,
        sha256s: [],
      })
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const missing = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(missing.map((entry) => entry.sha256), [textHash])
      assert.equal(existsSync(join(exportDir, `${pixelHash}.png`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export omits a linear follower finished from a rejected or undecided input', async () => {
  const tailId = '00000000-0000-4000-8000-0000000001d7'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft')
    if (instruction === 'Tail') return chatResponse('Tail text')
    if (instruction === 'Side') return chatResponse('Side text')
    return chatResponse(metJudgment())
  })
  try {
    const ready = await acceptedTextPair(fixture, tailId)
    const loose = fixture.blobs.writeText('loose input')
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      fixture.runs.append(ready.runId, {
        kind: 'node-finished',
        at: new Date().toISOString(),
        executionId: ready.tail.id,
        sha256s: [loose.sha256],
        inputSha256s: [ready.tailHash],
      })
      assert.equal((await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })).status, 200)
      const undecided = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(undecided.map((entry) => entry.sha256), [ready.sideHash])
      assert.equal(existsSync(join(exportDir, `${loose.sha256}.txt`)), false)
      unlinkSync(join(exportDir, 'manifest.json'))
      unlinkSync(join(exportDir, `${ready.sideHash}.txt`))
      fixture.runs.append(ready.runId, {
        kind: 'gate-decision',
        at: new Date().toISOString(),
        executionId: ready.source.id,
        sha256s: [loose.sha256],
        action: 'reject',
      })
      fixture.runs.append(ready.runId, {
        kind: 'node-finished',
        at: new Date().toISOString(),
        executionId: ready.tail.id,
        sha256s: [ready.tailHash],
        inputSha256s: [loose.sha256],
      })
      assert.equal((await exportRun(fixture.app, ready.runId, { runId: ready.runId, directory: exportDir })).status, 200)
      const rejected = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(rejected.map((entry) => entry.sha256), [ready.sideHash])
      assert.equal(existsSync(join(exportDir, `${ready.tailHash}.txt`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export uses a pixel cache-hit and its stored inputs', async () => {
  const fixture = runFixture(async () => imageReply(lineagePng))
  const iconId = '00000000-0000-4000-8000-0000000001d8'
  const pixelId = '00000000-0000-4000-8000-0000000001d9'
  try {
    assert.equal(
      (
        await postCommand(fixture.app, graphCommands.setTierRoute.path, {
          tier: 'image',
          mode: 'local',
          target: 'http://127.0.0.1:11434/v1',
          concurrency: 1,
          model: 'flux',
        })
      ).status,
      200,
    )
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          { id: iconId, typeId: 'game.icon', position: { x: 0, y: 0 }, config: { instruction: 'Ruby' } },
          { id: pixelId, typeId: 'game.pixel', position: { x: 40, y: 0 }, config: {} },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001da',
            source: iconId,
            sourcePort: 'image',
            target: pixelId,
            targetPort: 'image',
          },
        ],
      })
    ).json()) as GraphDocument
    const first = await startSaved(fixture.app, saved.id)
    const firstId = ((await first.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(firstId))
    const second = await startSaved(fixture.app, saved.id)
    const runId = ((await second.json()) as { runId: string }).runId
    await waitUntil(() => fixture.runs.settled(runId))
    const icon = executionFor(fixture.runs, runId, iconId)
    const pixel = executionFor(fixture.runs, runId, pixelId)
    const records = fixture.runs.records(runId)
    const iconHash = lineageFinish(records, icon.id)?.sha256s[0] ?? ''
    const hit = records.find((record) => record.kind === 'cache-hit' && record.executionId === pixel.id)
    assert.ok(hit)
    assert.deepEqual(hit.inputSha256s, [iconHash])
    fixture.runs.append(runId, {
      kind: 'gate-decision',
      at: new Date().toISOString(),
      executionId: icon.id,
      sha256s: [iconHash],
      action: 'accept',
    })
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string; nodeType: string }[]
      assert.deepEqual(manifest.map((entry) => ({ sha256: entry.sha256, nodeType: entry.nodeType })), [
        { sha256: iconHash, nodeType: 'game.pixel' },
      ])
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export of a connected lineage accepted at both ends copies the terminal once', async () => {
  const tailId = '00000000-0000-4000-8000-0000000001db'
  const tailCritic = '00000000-0000-4000-8000-0000000001dc'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write') return chatResponse('Draft')
    if (instruction === 'Tail') return chatResponse('Tail text')
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          runNode(runNodeA, 'Write'),
          runNode(tailId, 'Tail'),
          criticNode(runNodeA, 0),
          {
            id: tailCritic,
            typeId: 'core.critic-text',
            position: { x: 8, y: 8 },
            config: {
              checklist: [
                { itemId: runItem, text: 'voice' },
                { itemId: runNodeC, text: 'tone' },
              ],
              targetNodeId: tailId,
              bound: 0,
            },
          },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001dd',
            source: runNodeA,
            sourcePort: 'text',
            target: tailId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const source = executionFor(fixture.runs, runId, runNodeA)
    const tail = executionFor(fixture.runs, runId, tailId)
    const records = fixture.runs.records(runId)
    const sourceHash = lineageFinish(records, source.id)?.sha256s[0] ?? ''
    const tailHash = lineageFinish(records, tail.id)?.sha256s[0] ?? ''
    assert.equal((await decideExecution(fixture.app, runId, { executionId: source.id, sha256: sourceHash, action: 'accept' })).status, 200)
    assert.equal((await decideExecution(fixture.app, runId, { executionId: tail.id, sha256: tailHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      assert.equal((await exportRun(fixture.app, runId, { runId, directory: exportDir })).status, 200)
      const manifest = JSON.parse(readFileSync(join(exportDir, 'manifest.json'), 'utf8')) as { sha256: string }[]
      assert.deepEqual(manifest.map((entry) => entry.sha256), [tailHash])
      assert.equal(existsSync(join(exportDir, `${sourceHash}.txt`)), false)
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})

test('export copies nothing when every lineage is omitted', async () => {
  const tailId = '00000000-0000-4000-8000-0000000001de'
  const tailCritic = '00000000-0000-4000-8000-0000000001df'
  const fixture = runFixture(async (_input, init) => {
    const instruction = requestInstruction(init)
    if (instruction === 'Write' || instruction === 'Tail') return chatResponse('Draft')
    return chatResponse(metJudgment())
  })
  try {
    await localTextRoute(fixture.app)
    const saved = (await (
      await post(fixture.app, {
        schemaVersion: 1,
        nodes: [
          runNode(runNodeA, 'Write'),
          runNode(tailId, 'Tail'),
          criticNode(runNodeA, 0),
          {
            id: tailCritic,
            typeId: 'core.critic-text',
            position: { x: 8, y: 8 },
            config: {
              checklist: [
                { itemId: runItem, text: 'voice' },
                { itemId: runNodeC, text: 'tone' },
              ],
              targetNodeId: tailId,
              bound: 0,
            },
          },
        ],
        edges: [
          {
            id: '00000000-0000-4000-8000-0000000001e0',
            source: runNodeA,
            sourcePort: 'text',
            target: tailId,
            targetPort: 'text',
          },
        ],
      })
    ).json()) as GraphDocument
    const started = await startSaved(fixture.app, saved.id)
    const { runId } = (await started.json()) as { runId: string }
    await waitUntil(() => fixture.runs.settled(runId))
    const source = executionFor(fixture.runs, runId, runNodeA)
    const sourceHash = lineageFinish(fixture.runs.records(runId), source.id)?.sha256s[0] ?? ''
    assert.equal((await decideExecution(fixture.app, runId, { executionId: source.id, sha256: sourceHash, action: 'accept' })).status, 200)
    const exportDir = mkdtempSync(join(tmpdir(), 'orchestrator-export-'))
    try {
      writeFileSync(join(exportDir, 'keeper.txt'), 'stay', 'utf8')
      const failed = await exportRun(fixture.app, runId, { runId, directory: exportDir })
      const body = (await failed.json()) as { error: { code: string; message: string } }
      assert.equal(failed.status, 500)
      assert.equal(body.error.code, errorCodes.exportFailed)
      assert.equal(body.error.message, 'Nothing was copied.')
      assert.equal(existsSync(join(exportDir, `${sourceHash}.txt`)), false)
      assert.equal(existsSync(join(exportDir, 'manifest.json')), false)
      assert.equal(readFileSync(join(exportDir, 'keeper.txt'), 'utf8'), 'stay')
    } finally {
      rmSync(exportDir, { recursive: true, force: true })
    }
  } finally {
    fixture.close()
  }
})
