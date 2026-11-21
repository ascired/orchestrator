import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { serve, type ServerType } from '@hono/node-server'
import { createRegistry, registerKernel, type Registry } from '@orchestrator/core'
import { register as registerGamePack } from '@orchestrator/pack-game'
import {
  bibleVersionStoreSchema,
  errorBody,
  errorCodes,
  exemplarRefSchema,
  credentialPresenceSchema,
  graphCommands,
  graphSaveSchema,
  openRouterCredentialSchema,
  refusedCriticTarget,
  refusedDataEdge,
  tierRouteListSchema,
  tierRouteSetSchema,
  type TierRoute,
  type TierRouteSet,
} from '@orchestrator/contracts'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import Database from 'better-sqlite3'
import { BlobStoreError, createBlobStore, type BlobStore } from './blobs.ts'
import { createGraphStore, type GraphStore } from './graphs.ts'
import { createTierRouteStore, type TierRouteStore } from './tier-routes.ts'

export type RunnerConfig = {
  bind: string
  port: number
  dataDir: string
  origin: string
}

export function resolveConfig(env: Record<string, string | undefined> = process.env): RunnerConfig {
  return {
    bind: env.ORCHESTRATOR_BIND || '127.0.0.1',
    port: portFrom(env.ORCHESTRATOR_PORT),
    dataDir: env.ORCHESTRATOR_DATA || './data',
    origin: env.ORCHESTRATOR_ORIGIN || 'http://127.0.0.1:5173',
  }
}

export function loadPacks(extraPack?: (registrar: Registry) => void): Registry {
  const registry = createRegistry()
  registerKernel(registry)
  registerGamePack(registry)
  extraPack?.(registry)
  return registry
}

export function createApp(options: {
  store: GraphStore
  origin: string
  registry: Registry
  blobs?: BlobStore
  tierRoutes?: TierRouteStore
}): Hono {
  if (options.origin === '*' || options.origin.trim() === '') {
    throw new Error('The runner allows one origin.')
  }

  const app = new Hono()
  app.use(
    '*',
    cors({
      origin: options.origin,
      allowMethods: ['GET', 'POST'],
      allowHeaders: ['Content-Type'],
    }),
  )

  app.on(graphCommands.saveGraph.method, graphCommands.saveGraph.path, async (c) => {
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const parsed = graphSaveSchema.safeParse(body)
    if (!parsed.success) {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const unregistered = parsed.data.nodes.find((node) => !options.registry.has(node.typeId))
    if (unregistered) {
      return c.json(
        errorBody(errorCodes.typeUnregistered, `Type is not registered: ${unregistered.typeId}`),
        400,
      )
    }
    const invalidConfig = parsed.data.nodes.find((node) => {
      const definition = options.registry.list().find((entry) => entry.typeId === node.typeId)
      return !definition || !configSatisfies(definition.configSchema, node.config)
    })
    if (invalidConfig) {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const listed = options.registry.list()
    const edgeMessage = refusedDataEdge(parsed.data.nodes, parsed.data.edges, listed)
    if (edgeMessage) return c.json(errorBody(errorCodes.edgeRefused, edgeMessage), 400)
    const criticMessage = refusedCriticTarget(parsed.data.nodes, listed)
    if (criticMessage) return c.json(errorBody(errorCodes.edgeRefused, criticMessage), 400)
    try {
      return c.json(options.store.save(parsed.data))
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
  })

  app.on(graphCommands.listGraphs.method, graphCommands.listGraphs.path, (c) => {
    try {
      return c.json({ graphs: options.store.list() })
    } catch {
      return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    }
  })

  app.on(graphCommands.openGraph.method, graphCommands.openGraph.path, (c) => {
    const id = c.req.param('id')
    if (!id) return c.json(errorBody(errorCodes.notFound, 'No graph with that id.'), 404)
    try {
      const document = options.store.open(id)
      if (!document) return c.json(errorBody(errorCodes.notFound, 'No graph with that id.'), 404)
      return c.json(document)
    } catch {
      return c.json(errorBody(errorCodes.notFound, 'No graph with that id.'), 404)
    }
  })

  app.on(graphCommands.listNodeTypes.method, graphCommands.listNodeTypes.path, (c) => {
    try {
      return c.json({ nodeTypes: options.registry.list() })
    } catch {
      return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    }
  })

  app.on(graphCommands.storeBibleVersion.method, graphCommands.storeBibleVersion.path, async (c) => {
    const blobs = options.blobs
    if (!blobs) return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be stored.'), 400)
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be stored.'), 400)
    }
    const parsed = bibleVersionStoreSchema.safeParse(body)
    if (!parsed.success || parsed.data.label.trim() === '') {
      return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be stored.'), 400)
    }
    try {
      return c.json(blobs.storeBible({ label: parsed.data.label, text: parsed.data.text }))
    } catch (error) {
      if (error instanceof BlobStoreError) return c.json(errorBody(error.code, error.message), 400)
      return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be stored.'), 400)
    }
  })

  app.on(graphCommands.listBibleVersions.method, graphCommands.listBibleVersions.path, (c) => {
    const blobs = options.blobs
    if (!blobs) return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    try {
      return c.json({ versions: blobs.listBible() })
    } catch {
      return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    }
  })

  app.on(graphCommands.storeExemplar.method, graphCommands.storeExemplar.path, async (c) => {
    const blobs = options.blobs
    if (!blobs) return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be stored.'), 400)
    try {
      const stored = blobs.storeExemplar(Buffer.from(await c.req.arrayBuffer()))
      return c.json(exemplarRefSchema.parse(stored))
    } catch (error) {
      if (error instanceof BlobStoreError) return c.json(errorBody(error.code, error.message), 400)
      return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be stored.'), 400)
    }
  })

  app.on(graphCommands.listExemplars.method, graphCommands.listExemplars.path, (c) => {
    const blobs = options.blobs
    if (!blobs) return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    try {
      return c.json({ exemplars: blobs.listExemplars() })
    } catch {
      return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    }
  })

  app.on(graphCommands.readBlob.method, graphCommands.readBlob.path, (c) => {
    const blobs = options.blobs
    if (!blobs) {
      return c.json(errorBody(errorCodes.checksumMismatch, 'Checksum did not match.'), 400)
    }
    try {
      const result = blobs.read(c.req.param('sha256') ?? '')
      return new Response(new Uint8Array(result.bytes), {
        status: 200,
        headers: { 'Content-Type': result.mediaType },
      })
    } catch (error) {
      if (error instanceof BlobStoreError) return c.json(errorBody(error.code, error.message), 400)
      return c.json(errorBody(errorCodes.checksumMismatch, 'Checksum did not match.'), 400)
    }
  })

  app.on(graphCommands.listTierRoutes.method, graphCommands.listTierRoutes.path, (c) => {
    const tierRoutes = options.tierRoutes
    if (!tierRoutes) return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    try {
      return c.json(
        tierRouteListSchema.parse({
          routes: tierRoutes.list(),
          credentialPresent: tierRoutes.credentialPresent(),
        }),
      )
    } catch {
      return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    }
  })

  app.on(graphCommands.setTierRoute.method, graphCommands.setTierRoute.path, async (c) => {
    const tierRoutes = options.tierRoutes
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidRoute, 'That route cannot be stored.'), 400)
    }
    const parsed = tierRouteSetSchema.safeParse(body)
    const route = parsed.success ? storedRoute(parsed.data) : null
    if (!route || !tierRoutes) return c.json(errorBody(errorCodes.invalidRoute, 'That route cannot be stored.'), 400)
    try {
      return c.json(tierRoutes.set(route))
    } catch {
      return c.json(errorBody(errorCodes.invalidRoute, 'That route cannot be stored.'), 400)
    }
  })

  app.on(graphCommands.setOpenRouterCredential.method, graphCommands.setOpenRouterCredential.path, async (c) => {
    const tierRoutes = options.tierRoutes
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidCredential, 'That credential cannot be stored.'), 400)
    }
    const parsed = openRouterCredentialSchema.safeParse(body)
    const secret = parsed.success ? parsed.data.secret.trim() : ''
    if (!parsed.success || secret === '' || !tierRoutes) {
      return c.json(errorBody(errorCodes.invalidCredential, 'That credential cannot be stored.'), 400)
    }
    try {
      tierRoutes.setCredential(secret)
      return c.json(credentialPresenceSchema.parse({ credentialPresent: true }))
    } catch {
      return c.json(errorBody(errorCodes.invalidCredential, 'That credential cannot be stored.'), 400)
    }
  })

  app.on(graphCommands.clearOpenRouterCredential.method, graphCommands.clearOpenRouterCredential.path, (c) => {
    const tierRoutes = options.tierRoutes
    if (!tierRoutes) return c.json(credentialPresenceSchema.parse({ credentialPresent: false }))
    try {
      tierRoutes.clearCredential()
      return c.json(credentialPresenceSchema.parse({ credentialPresent: false }))
    } catch {
      return c.json(errorBody(errorCodes.invalidCredential, 'That credential cannot be stored.'), 400)
    }
  })

  app.notFound((c) => c.json(errorBody(errorCodes.notFound, 'Not found.'), 404))

  return app
}

export type RunningRunner = {
  bind: string
  port: number
  close(): Promise<void>
}

export async function start(
  overrides: Partial<RunnerConfig> = {},
  extraPack?: (registrar: Registry) => void,
): Promise<RunningRunner> {
  const config = { ...resolveConfig(), ...overrides }
  if (config.origin === '*' || config.origin.trim() === '') {
    throw new Error('The runner allows one origin.')
  }
  mkdirSync(config.dataDir, { recursive: true })
  const registry = loadPacks(extraPack)
  const db = new Database(join(config.dataDir, 'runner.sqlite'))
  let server: ServerType | undefined
  try {
    const app = createApp({
      store: createGraphStore(db),
      origin: config.origin,
      registry,
      blobs: createBlobStore(db, config.dataDir),
      tierRoutes: createTierRouteStore(db),
    })
    server = serve({
      fetch: app.fetch,
      hostname: config.bind,
      port: config.port,
    })
    await waitUntilListening(server)
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('The runner did not bind a TCP port.')
    }
    const listening = server
    return {
      bind: address.address,
      port: address.port,
      close() {
        db.close()
        return closeServer(listening)
      },
    }
  } catch (error) {
    db.close()
    if (server) await closeServer(server).catch(() => undefined)
    throw error
  }
}

function storedRoute(input: TierRouteSet): TierRoute | null {
  if (input.mode === 'openrouter') {
    const target = input.target.trim()
    if (target === '') return null
    return { tier: input.tier, mode: 'openrouter', target, concurrency: null }
  }
  if (!localTarget(input.target)) return null
  if (input.concurrency === undefined) {
    return { tier: input.tier, mode: 'local', target: input.target, concurrency: 1 }
  }
  if (input.concurrency === null || !Number.isInteger(input.concurrency) || input.concurrency < 1) return null
  return { tier: input.tier, mode: 'local', target: input.target, concurrency: input.concurrency }
}

function localTarget(value: string): boolean {
  if (!/^https?:\/\//i.test(value)) return false
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username !== '' || url.password !== '') return false
  if (url.host === '') return false
  const authority = /^https?:\/\/([^/?#]*)/i.exec(value)?.[1] ?? ''
  return !authority.includes('@')
}

function configSatisfies(schema: Record<string, unknown>, config: Record<string, unknown>): boolean {
  if (schema.type === 'object' && !isPlainObject(config)) return false
  const properties = isPlainObject(schema.properties) ? schema.properties : undefined
  if (schema.additionalProperties === false) {
    const allowed = new Set(properties ? Object.keys(properties) : [])
    for (const key of Object.keys(config)) {
      if (!allowed.has(key)) return false
    }
  }
  if (Array.isArray(schema.required)) {
    for (const key of schema.required) {
      if (typeof key !== 'string' || !Object.hasOwn(config, key)) return false
    }
  }
  if (!properties) return true
  for (const [key, property] of Object.entries(properties)) {
    if (!Object.hasOwn(config, key) || !isPlainObject(property)) continue
    if (!propertySatisfies(property, config[key])) return false
  }
  return true
}

function propertySatisfies(schema: Record<string, unknown>, value: unknown): boolean {
  if (schema.type === 'string' && typeof value !== 'string') return false
  if (schema.type === 'integer' && !integerFits(schema, value)) return false
  if (schema.type === 'array' && !arrayFits(schema, value)) return false
  if (schema.type === 'object' && (!isPlainObject(value) || !configSatisfies(schema, value))) return false
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => Object.is(item, value))) return false
  return true
}

function integerFits(schema: Record<string, unknown>, value: unknown): boolean {
  if (typeof value !== 'number' || !Number.isInteger(value)) return false
  if (typeof schema.minimum === 'number' && value < schema.minimum) return false
  return true
}

function arrayFits(schema: Record<string, unknown>, value: unknown): boolean {
  if (!Array.isArray(value)) return false
  if (!isPlainObject(schema.items)) return true
  const items = schema.items
  return value.every((item) => propertySatisfies(items, item))
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function portFrom(value: string | undefined): number {
  if (value === undefined || value === '') return 8787
  if (!/^\d+$/.test(value)) throw new Error('ORCHESTRATOR_PORT must be an integer.')
  const port = Number(value)
  if (port > 65535) throw new Error('ORCHESTRATOR_PORT is out of range.')
  return port
}

function closeServer(server: ServerType): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
}

function waitUntilListening(server: ServerType): Promise<void> {
  if (server.listening) return Promise.resolve()
  return new Promise((resolve, reject) => {
    server.once('listening', () => resolve())
    server.once('error', (error: unknown) => reject(error))
  })
}

const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(entry).href) {
  start().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'The runner could not start.')
    process.exit(1)
  })
}
