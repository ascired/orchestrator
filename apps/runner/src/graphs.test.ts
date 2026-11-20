import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { untitledGraphName, type GraphDocument } from '@orchestrator/contracts'
import {
  createRegistry,
  DuplicateTypeIdError,
  InvalidNodeTypeError,
  ReservedPackIdError,
  type NodeTypeDefinition,
  type Registry,
} from '@orchestrator/core'
import Database from 'better-sqlite3'
import { createGraphStore } from './graphs.ts'
import { createApp, loadPacks, resolveConfig, start, type RunningRunner } from './server.ts'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const origin = 'http://127.0.0.1:5173'
const root = fileURLToPath(new URL('../../../', import.meta.url))

const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'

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

test('the default bind is loopback and the data directory holds one sqlite file', async () => {
  assert.deepEqual(resolveConfig({}), {
    bind: '127.0.0.1',
    port: 8787,
    dataDir: './data',
    origin,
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
    ['core.critic-text', 'core.critic-vision', 'game.text'],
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
  assert.deepEqual(body.nodeTypes, registry.list())
  assert.deepEqual(
    body.nodeTypes.map((entry) => entry.typeId),
    ['core.critic-text', 'core.critic-vision', 'game.text'],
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
  assert.deepEqual(await response.json(), { nodeTypes: [...loadPacks().list(), entry] })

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
      { ...node, id: '00000000-0000-4000-8000-0000000000c3', typeId: 'game.icon' },
    ],
  })
  assert.equal(mixed.status, 400)
  assert.deepEqual(await mixed.json(), {
    error: { code: 'type-unregistered', message: 'Type is not registered: game.icon' },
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

test('game.icon is unregistered on the composition and is not written', async () => {
  const db = new Database(':memory:')
  const app = createApp({ store: createGraphStore(db), origin, registry: loadPacks() })
  const response = await post(app, {
    schemaVersion: 1,
    nodes: [{ ...node, typeId: 'game.icon' }],
    edges: [],
  })
  assert.equal(response.status, 400)
  const payload = await response.json()
  assert.equal(Array.isArray(payload), false)
  assert.deepEqual(payload, {
    error: { code: 'type-unregistered', message: 'Type is not registered: game.icon' },
  })
  assert.equal(count(db), 0)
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
    assert.deepEqual(registry?.list(), [...loadPacks().list(), entry])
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
      ['core.critic-text', 'core.critic-vision', 'game.text'],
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
    nodes: [{ ...gameTextNode(sourceId), typeId: 'game.icon' }, gameTextNode(targetId, 40)],
    edges: [edge],
  })
  assert.equal(unregistered.status, 400)
  assert.deepEqual(await unregistered.json(), {
    error: { code: 'type-unregistered', message: 'Type is not registered: game.icon' },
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
  for (const forbidden of ['fastapi', 'uvicorn', 'pillow', 'opencv', 'rembg', 'onnxruntime']) {
    assert.equal(pyproject.toLowerCase().includes(forbidden), false)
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
