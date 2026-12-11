import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { serve, type ServerType } from '@hono/node-server'
import { Ajv2020 } from 'ajv/dist/2020.js'
import {
  CountedFailure,
  DAGRunner,
  cacheKey,
  createExecutionPlan,
  createGateway,
  GatewayError,
  isCachedCriticValue,
  isCachedGeneratorValue,
  registerKernel,
  runTextNodes,
  createRegistry,
  type CacheBinding,
  type ExecutionPlan,
  type PlanExecution,
  type Registry,
  type RunCacheOptions,
  type SchedulerControl,
  type TextOutcome,
  type TextRoute,
} from '@orchestrator/core'
import {
  register as registerGamePack,
  runGameIcon,
  runGameImage,
  runGamePortrait,
  runGameText,
} from '@orchestrator/pack-game'
import { runGeometry } from './geometry.ts'
import { pngBytesForStore } from './image-png.ts'
import {
  aggregateExecutionStatus,
  artifactRefSchema,
  bibleVersionStoreSchema,
  decideBodySchema,
  decideResultSchema,
  deleteArtifactResultSchema,
  exportBodySchema,
  exportResultSchema,
  editAndRerunBodySchema,
  editAndRerunResultSchema,
  errorBody,
  errorCodes,
  exemplarRefSchema,
  credentialPresenceSchema,
  executionStatuses,
  graphCommands,
  pngMediaType,
  graphSaveSchema,
  openRunResultSchema,
  openRouterCredentialSchema,
  raiseTheBoundBodySchema,
  raiseTheBoundResultSchema,
  refusedCriticTarget,
  refusedDataEdge,
  retryExecutionBodySchema,
  retryExecutionResultSchema,
  runListSchema,
  startRunBodySchema,
  startRunResultSchema,
  statusEventSchema,
  textKinds,
  textMediaType,
  tierRouteListSchema,
  tierRouteSetSchema,
  type ArtifactRef,
  type ChecklistRow,
  type GatewayRequest,
  type ExecutionStatus,
  type GraphDocument,
  type GraphNode,
  type StatusEvent,
  type TierRoute,
  type TierRouteSet,
} from '@orchestrator/contracts'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import Database from 'better-sqlite3'
import { BlobStoreError, createBlobStore, type BlobStore } from './blobs.ts'
import { mediaTypeFromBytes, mergeAcceptedExport, type ExportManifestEntry } from './export.ts'
import { createCacheStore, type CacheStore } from './cache.ts'
import { createGraphStore, type GraphStore } from './graphs.ts'
import { createRunStore, type RecordEntry, type RunStore } from './runs.ts'
import { createTierRouteStore, type TierRouteStore } from './tier-routes.ts'

export type RunnerConfig = {
  bind: string
  port: number
  dataDir: string
  origin: string
  workerBaseUrl: string
}

export function resolveConfig(env: Record<string, string | undefined> = process.env): RunnerConfig {
  return {
    bind: env.ORCHESTRATOR_BIND || '127.0.0.1',
    port: portFrom(env.ORCHESTRATOR_PORT),
    dataDir: env.ORCHESTRATOR_DATA || './data',
    origin: env.ORCHESTRATOR_ORIGIN || 'http://127.0.0.1:5173',
    workerBaseUrl: env.ORCHESTRATOR_WORKER_BASE_URL || '',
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
  runs?: RunStore
  cache?: CacheStore
  fetchImpl?: typeof fetch
  workerBaseUrl?: string
}): Hono {
  if (options.origin === '*' || options.origin.trim() === '') {
    throw new Error('The runner allows one origin.')
  }
  const workerBaseUrl = options.workerBaseUrl ?? ''

  const launchTails = new Map<string, Promise<void>>()
  const enqueueLaunch = (runId: string, runs: RunStore, work: () => Promise<void>) => {
    const previous = launchTails.get(runId) ?? Promise.resolve()
    const current = previous
      .catch(() => undefined)
      .then(() => work())
      .catch(() => undefined)
      .finally(() => {
        if (launchTails.get(runId) === current) {
          launchTails.delete(runId)
          runs.settle(runId)
        }
      })
    launchTails.set(runId, current)
  }

  const app = new Hono()
  app.use(
    '*',
    cors({
      origin: options.origin,
      allowMethods: ['GET', 'POST', 'DELETE'],
      allowHeaders: ['Content-Type'],
    }),
  )
  app.use('*', async (c, next) => {
    const method = c.req.method
    if (method !== 'POST' && method !== 'DELETE') {
      await next()
      return
    }
    const requestOrigin = c.req.header('Origin')
    if (requestOrigin !== undefined && requestOrigin !== options.origin) {
      return c.json(errorBody(errorCodes.originRefused, 'That origin is refused.'), 403)
    }
    await next()
  })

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

  app.on(graphCommands.deleteGraph.method, graphCommands.deleteGraph.path, (c) => {
    const id = c.req.param('id')
    if (!id) return c.json(errorBody(errorCodes.notFound, 'No graph with that id.'), 404)
    try {
      const removed = options.store.remove(id)
      if (!removed) return c.json(errorBody(errorCodes.notFound, 'No graph with that id.'), 404)
      options.runs?.removeByGraph(id)
      return c.json(deleteArtifactResultSchema.parse({ ok: true }))
    } catch {
      return c.json(errorBody(errorCodes.notFound, 'No graph with that id.'), 404)
    }
  })

  app.on(graphCommands.listRuns.method, graphCommands.listRuns.path, (c) => {
    const graphId = c.req.param('graphId') ?? ''
    const document = options.store.open(graphId)
    if (!document) return c.json(errorBody(errorCodes.notFound, 'No graph with that id.'), 404)
    const runs = options.runs
    if (!runs) return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
    try {
      return c.json(runListSchema.parse({ runs: runs.list(graphId) }))
    } catch {
      return c.json(errorBody(errorCodes.listFailed, "Couldn't read the list."), 500)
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

  app.on(graphCommands.deleteBibleVersion.method, graphCommands.deleteBibleVersion.path, (c) => {
    const id = c.req.param('id')
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
      return c.json(errorBody(errorCodes.notFound, 'No bible with that id.'), 404)
    }
    const blobs = options.blobs
    if (!blobs) return c.json(deleteArtifactResultSchema.parse({ ok: true }))
    try {
      blobs.deleteBible(id)
      return c.json(deleteArtifactResultSchema.parse({ ok: true }))
    } catch {
      return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be deleted.'), 500)
    }
  })

  app.on(graphCommands.storeImage.method, graphCommands.storeImage.path, async (c) => {
    const blobs = options.blobs
    if (!blobs) return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be stored.'), 400)
    try {
      const png = await pngBytesForStore({
        bytes: new Uint8Array(await c.req.arrayBuffer()),
        baseUrl: workerBaseUrl,
        fetchImpl: options.fetchImpl ?? fetch,
      })
      const stored = blobs.storeImage(png)
      return c.json(exemplarRefSchema.parse(stored))
    } catch (error) {
      if (error instanceof BlobStoreError) return c.json(errorBody(error.code, error.message), 400)
      return c.json(errorBody(errorCodes.invalidBlob, 'That cannot be stored.'), 400)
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

  app.on(graphCommands.deleteExemplar.method, graphCommands.deleteExemplar.path, (c) => {
    const blobs = options.blobs
    const sha256 = c.req.param('sha256') ?? ''
    if (!blobs) return c.json(deleteArtifactResultSchema.parse({ ok: true }))
    try {
      blobs.removeExemplar(sha256)
      options.cache?.dropRefsIncluding(sha256)
      return c.json(deleteArtifactResultSchema.parse({ ok: true }))
    } catch {
      return c.json(deleteArtifactResultSchema.parse({ ok: true }))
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

  app.on(graphCommands.deleteArtifact.method, graphCommands.deleteArtifact.path, (c) => {
    const blobs = options.blobs
    const sha256 = c.req.param('sha256') ?? ''
    if (!blobs) return c.json(deleteArtifactResultSchema.parse({ ok: true }))
    try {
      blobs.delete(sha256)
      options.cache?.dropRefsIncluding(sha256)
      return c.json(deleteArtifactResultSchema.parse({ ok: true }))
    } catch {
      return c.json(deleteArtifactResultSchema.parse({ ok: true }))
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
    if (Array.isArray(body)) {
      if (!tierRoutes) return c.json(errorBody(errorCodes.invalidRoute, 'That route cannot be stored.'), 400)
      const routes: TierRoute[] = []
      for (const item of body) {
        const parsed = tierRouteSetSchema.safeParse(item)
        const route = parsed.success ? storedRoute(parsed.data) : null
        if (!route) return c.json(errorBody(errorCodes.invalidRoute, 'That route cannot be stored.'), 400)
        routes.push(route)
      }
      try {
        return c.json(tierRoutes.setMany(routes))
      } catch {
        return c.json(errorBody(errorCodes.invalidRoute, 'That route cannot be stored.'), 400)
      }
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

  app.on(graphCommands.startRun.method, graphCommands.startRun.path, async (c) => {
    const runs = options.runs
    const blobs = options.blobs
    const tierRoutes = options.tierRoutes
    if (!runs || !blobs || !tierRoutes) return c.json(errorBody(errorCodes.notFound, 'Not found.'), 404)
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const parsed = startRunBodySchema.safeParse(body)
    if (!parsed.success) return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    const document = options.store.open(parsed.data.graphId)
    if (!document) return c.json(errorBody(errorCodes.notFound, 'No graph with that id.'), 404)
    if (parsed.data.bibleVersionId !== null && !blobs.bible(parsed.data.bibleVersionId)) {
      return c.json(errorBody(errorCodes.notFound, 'No bible with that id.'), 404)
    }
    for (const hash of parsed.data.exemplarSha256s) {
      if (!blobs.exemplar(hash)) return c.json(errorBody(errorCodes.notFound, 'No exemplar with that id.'), 404)
    }
    const refusal = criticRefusal(document.nodes, options.registry)
    if (refusal) return c.json(errorBody(refusal.code, refusal.message, refusal.nodeId), 400)
    const listed = options.registry.list()
    let plan: ExecutionPlan
    try {
      plan = createExecutionPlan({
        document,
        types: listed,
        createId: () => randomUUID().toLowerCase(),
      })
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const runnable = new Set(
      listed
        .filter(
          (definition) =>
            definition.typeId === 'game.text' ||
            definition.split !== undefined ||
            definition.ports.some((port) => port.direction === 'out' && port.mediaType === 'image'),
        )
        .map((definition) => definition.typeId),
    )
    const executions = plan.executions.map((execution) => ({
      id: execution.id,
      graphNodeId: execution.graphNodeId,
      status: runnable.has(execution.typeId) ? 'queued' : 'idle',
    }))
    const routes = tierRoutes.list()
    const runId = randomUUID().toLowerCase()
    const exemplarSha256s = [...parsed.data.exemplarSha256s]
    const bypassCache = parsed.data.bypassCache === true
    const bypassNodeIds = parsed.data.bypassNodeIds
    const cacheOptions: RunCacheOptions | undefined =
      bypassCache || (bypassNodeIds !== undefined && bypassNodeIds.length > 0)
        ? {
            ...(bypassCache ? { bypassCache: true } : {}),
            ...(bypassNodeIds !== undefined && bypassNodeIds.length > 0 ? { bypassNodeIds } : {}),
          }
        : undefined
    try {
      runs.create({
        id: runId,
        graphId: document.id,
        snapshot: {
          document,
          plan,
          bibleVersionId: parsed.data.bibleVersionId,
          exemplarSha256s,
          routes,
          criticBounds: criticBounds(document.nodes, options.registry),
        },
        executions,
        bibleVersionId: parsed.data.bibleVersionId,
        exemplarSha256s,
        at: new Date().toISOString(),
        ...(bypassCache ? { cacheBypassed: true } : {}),
        ...(bypassNodeIds !== undefined && bypassNodeIds.length > 0 ? { bypassedNodeIds: bypassNodeIds } : {}),
      })
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const statusByExecutionId = new Map(executions.map((execution) => [execution.id, execution.status]))
    for (const execution of plan.executions) {
      const storedStatus = statusByExecutionId.get(execution.id)
      const status = storedStatus === 'queued' ? 'queued' : 'idle'
      runs.pushEvent(runId, statusEvent(runId, execution.id, execution.graphNodeId, status, null, null, null, null))
    }
    enqueueLaunch(runId, runs, () =>
      launchTextRun({
        runId,
        runs,
        blobs,
        tierRoutes,
        cache: options.cache,
        cacheOptions,
        registry: options.registry,
        fetchImpl: options.fetchImpl ?? fetch,
        workerBaseUrl,
      }),
    )
    return c.json(startRunResultSchema.parse({ runId }))
  })

  app.on(graphCommands.retryExecution.method, graphCommands.retryExecution.path, async (c) => {
    const runs = options.runs
    const blobs = options.blobs
    const tierRoutes = options.tierRoutes
    if (!runs || !blobs || !tierRoutes) return c.json(errorBody(errorCodes.notFound, 'Not found.'), 404)
    const runId = c.req.param('runId') ?? ''
    if (!runs.has(runId)) return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const parsed = retryExecutionBodySchema.safeParse(body)
    if (!parsed.success) return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    const claim = runs.claimFailed(runId, parsed.data.executionId)
    if (claim.result === 'missing-execution') {
      return c.json(errorBody(errorCodes.notFound, 'No execution with that id.'), 404)
    }
    if (claim.result === 'not-failed') {
      return c.json(errorBody(errorCodes.invalidState, 'That execution is not failed.'), 400)
    }
    if (claim.result !== 'claimed') return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    runs.reopen(runId)
    runs.pushEvent(
      runId,
      statusEvent(runId, parsed.data.executionId, claim.graphNodeId, 'queued', null, null, null, null),
    )
    const retrySnapshot = storedSnapshot(runs.snapshot(runId))
    if (retrySnapshot) requeueDataFollowers(runs, runId, retrySnapshot.plan, parsed.data.executionId)
    enqueueLaunch(runId, runs, () =>
      launchTextRun({
        runId,
        claimedExecutionId: parsed.data.executionId,
        runs,
        blobs,
        tierRoutes,
        cache: options.cache,
        registry: options.registry,
        fetchImpl: options.fetchImpl ?? fetch,
        workerBaseUrl,
      }),
    )
    return c.json(
      retryExecutionResultSchema.parse({ runId, executionId: parsed.data.executionId }),
    )
  })

  app.on(graphCommands.decide.method, graphCommands.decide.path, async (c) => {
    const runs = options.runs
    if (!runs) return c.json(errorBody(errorCodes.notFound, 'Not found.'), 404)
    const runId = c.req.param('runId') ?? ''
    if (!runs.has(runId)) return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const parsed = decideBodySchema.safeParse(body)
    if (!parsed.success) return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    const snapshot = storedSnapshot(runs.snapshot(runId))
    if (!snapshot) return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    const target = snapshot.plan.executions.find((execution) => execution.id === parsed.data.executionId)
    if (!target) return c.json(errorBody(errorCodes.notFound, 'No execution with that id.'), 404)
    if (isCriticType(target.typeId)) {
      return c.json(errorBody(errorCodes.invalidState, 'That execution cannot decide.'), 400)
    }
    const critic = criticForTarget(snapshot.plan, target)
    if (!critic) return c.json(errorBody(errorCodes.invalidState, 'That execution cannot decide.'), 400)
    const statuses = runs.executions(runId)
    const criticStatus = statuses.find((execution) => execution.id === critic.id)?.status
    const records = runs.records(runId)
    const published = latestFinishedHash(records, target.id)
    if (published !== parsed.data.sha256) {
      return c.json(errorBody(errorCodes.checksumMismatch, 'That checksum is not that execution output.'), 400)
    }
    if (criticStatus === 'needs decision') {
      if (parsed.data.action === 'accept') {
        return c.json(errorBody(errorCodes.invalidState, 'Accept is refused at needs decision.'), 400)
      }
      runs.append(runId, {
        kind: 'gate-decision',
        at: new Date().toISOString(),
        executionId: target.id,
        sha256s: [parsed.data.sha256],
        action: 'reject',
      })
      runs.setStatus(runId, target.id, 'idle')
      runs.setStatus(runId, critic.id, 'idle')
      runs.pushEvent(runId, statusEvent(runId, target.id, target.graphNodeId, 'idle', null, null, null, null))
      runs.pushEvent(runId, statusEvent(runId, critic.id, critic.graphNodeId, 'idle', null, null, null, null))
      return c.json(decideResultSchema.parse({ runId, executionId: target.id }))
    }
    if (criticStatus === 'waiting for approval') {
      if (parsed.data.action === 'accept') {
        if (!hasPassForChecksum(records, parsed.data.sha256)) {
          return c.json(errorBody(errorCodes.invalidState, 'Accept is refused without a pass.'), 400)
        }
        const latest = latestGateDecision(records, parsed.data.sha256)
        if (latest === 'reject') {
          return c.json(errorBody(errorCodes.invalidState, 'Accept is refused after a reject.'), 400)
        }
        if (latest !== 'accept') {
          runs.append(runId, {
            kind: 'gate-decision',
            at: new Date().toISOString(),
            executionId: target.id,
            sha256s: [parsed.data.sha256],
            action: 'accept',
          })
        }
        return c.json(decideResultSchema.parse({ runId, executionId: target.id }))
      }
      runs.append(runId, {
        kind: 'gate-decision',
        at: new Date().toISOString(),
        executionId: target.id,
        sha256s: [parsed.data.sha256],
        action: 'reject',
      })
      runs.setStatus(runId, target.id, 'idle')
      runs.setStatus(runId, critic.id, 'idle')
      runs.pushEvent(runId, statusEvent(runId, target.id, target.graphNodeId, 'idle', null, null, null, null))
      runs.pushEvent(runId, statusEvent(runId, critic.id, critic.graphNodeId, 'idle', null, null, null, null))
      return c.json(decideResultSchema.parse({ runId, executionId: target.id }))
    }
    return c.json(errorBody(errorCodes.invalidState, 'That critic is not waiting for a decision.'), 400)
  })

  app.on(graphCommands.export.method, graphCommands.export.path, async (c) => {
    const runs = options.runs
    const blobs = options.blobs
    if (!runs || !blobs) return c.json(errorBody(errorCodes.notFound, 'Not found.'), 404)
    const runId = c.req.param('runId') ?? ''
    if (!runs.has(runId)) return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const parsed = exportBodySchema.safeParse(body)
    if (!parsed.success) return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    if (parsed.data.runId !== runId) {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const snapshot = storedSnapshot(runs.snapshot(runId))
    if (!snapshot) return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    const records = runs.records(runId)
    const bibleSha256 =
      snapshot.bibleVersionId === null ? null : blobs.bible(snapshot.bibleVersionId)?.sha256 ?? null
    const entries = collectAcceptedExportEntries(
      snapshot.plan,
      records,
      blobs,
      bibleSha256,
      readStatuses(runs, runId),
    )
    if (entries === null) {
      return c.json(errorBody(errorCodes.exportFailed, 'Nothing was copied.'), 500)
    }
    if (entries.length === 0) {
      if (hasAcceptLatestChecksum(records)) {
        return c.json(errorBody(errorCodes.exportFailed, 'Nothing was copied.'), 500)
      }
      return c.json(errorBody(errorCodes.invalidState, 'Nothing is accepted for export.'), 400)
    }
    try {
      mergeAcceptedExport(parsed.data.directory, entries, (sha256) => blobs.read(sha256))
    } catch {
      return c.json(errorBody(errorCodes.exportFailed, 'Nothing was copied.'), 500)
    }
    return c.json(exportResultSchema.parse({ runId }))
  })

  app.on(graphCommands.editAndRerun.method, graphCommands.editAndRerun.path, async (c) => {
    const runs = options.runs
    const blobs = options.blobs
    const tierRoutes = options.tierRoutes
    if (!runs || !blobs || !tierRoutes) return c.json(errorBody(errorCodes.notFound, 'Not found.'), 404)
    const runId = c.req.param('runId') ?? ''
    if (!runs.has(runId)) return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const parsed = editAndRerunBodySchema.safeParse(body)
    if (!parsed.success) return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    const raw = runs.snapshot(runId)
    const snapshot = storedSnapshot(raw)
    if (!snapshot || !isPlainObject(raw)) {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const target = snapshot.plan.executions.find((execution) => execution.id === parsed.data.executionId)
    if (!target) return c.json(errorBody(errorCodes.notFound, 'No execution with that id.'), 404)
    if (isCriticType(target.typeId)) {
      return c.json(errorBody(errorCodes.invalidState, 'A critic cannot edit and rerun.'), 400)
    }
    const critic = criticForTarget(snapshot.plan, target)
    if (!critic) return c.json(errorBody(errorCodes.invalidState, 'That execution cannot edit and rerun.'), 400)
    const statuses = runs.executions(runId)
    const criticStatus = statuses.find((execution) => execution.id === critic.id)?.status
    const targetStatus = statuses.find((execution) => execution.id === target.id)?.status
    const records = runs.records(runId)
    const published = latestFinishedHash(records, target.id)
    const rejectedIdle =
      criticStatus === 'idle' &&
      targetStatus === 'idle' &&
      published !== null &&
      latestGateDecision(records, published) === 'reject'
    if (criticStatus !== 'needs decision' && !rejectedIdle) {
      return c.json(errorBody(errorCodes.invalidState, 'That critic is not waiting for a decision.'), 400)
    }
    const type = options.registry.list().find((entry) => entry.typeId === target.typeId)
    if (!type || !configMatches(type.configSchema, parsed.data.config)) {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const plan = {
      ...snapshot.plan,
      executions: snapshot.plan.executions.map((execution) => {
        if (execution.id === target.id) return { ...execution, config: structuredClone(parsed.data.config) }
        if (execution.id === critic.id && parsed.data.checklist !== undefined) {
          return {
            ...execution,
            config: { ...execution.config, checklist: structuredClone(parsed.data.checklist) },
          }
        }
        return execution
      }),
    }
    runs.replaceSnapshot(runId, { ...raw, plan })
    runs.setStatus(runId, target.id, 'queued')
    runs.setStatus(runId, critic.id, 'retrying')
    runs.reopen(runId)
    runs.pushEvent(runId, statusEvent(runId, target.id, target.graphNodeId, 'queued', null, null, null, null))
    runs.pushEvent(runId, statusEvent(runId, critic.id, critic.graphNodeId, 'retrying', null, null, null, null))
    requeueDataFollowers(runs, runId, plan, target.id)
    enqueueLaunch(runId, runs, () =>
      launchTextRun({
        runId,
        claimedExecutionId: target.id,
        restartCritic: true,
        runs,
        blobs,
        tierRoutes,
        cache: options.cache,
        registry: options.registry,
        fetchImpl: options.fetchImpl ?? fetch,
        workerBaseUrl,
      }),
    )
    return c.json(editAndRerunResultSchema.parse({ runId, executionId: target.id }))
  })

  app.on(graphCommands.raiseTheBound.method, graphCommands.raiseTheBound.path, async (c) => {
    const runs = options.runs
    const blobs = options.blobs
    const tierRoutes = options.tierRoutes
    if (!runs || !blobs || !tierRoutes) return c.json(errorBody(errorCodes.notFound, 'Not found.'), 404)
    const runId = c.req.param('runId') ?? ''
    if (!runs.has(runId)) return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const parsed = raiseTheBoundBodySchema.safeParse(body)
    if (!parsed.success) return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    const raw = runs.snapshot(runId)
    const snapshot = storedSnapshot(raw)
    if (!snapshot || !isPlainObject(raw)) {
      return c.json(errorBody(errorCodes.invalidGraph, 'The graph document is invalid.'), 400)
    }
    const critic = snapshot.plan.executions.find((execution) => execution.id === parsed.data.executionId)
    if (!critic) return c.json(errorBody(errorCodes.notFound, 'No execution with that id.'), 404)
    if (!isCriticType(critic.typeId)) {
      return c.json(errorBody(errorCodes.invalidState, 'A target cannot raise the bound.'), 400)
    }
    const criticStatus = runs.executions(runId).find((execution) => execution.id === critic.id)?.status
    if (criticStatus !== 'needs decision') {
      return c.json(errorBody(errorCodes.invalidState, 'That critic is not waiting for a decision.'), 400)
    }
    const targetId = critic.config.targetNodeId
    if (typeof targetId !== 'string' || targetId === '') {
      return c.json(errorBody(errorCodes.invalidState, 'That critic has no target.'), 400)
    }
    const target = snapshot.plan.executions.find(
      (execution) => execution.id === targetId || execution.graphNodeId === targetId,
    )
    if (!target) return c.json(errorBody(errorCodes.invalidState, 'That critic has no target.'), 400)
    const plan = {
      ...snapshot.plan,
      executions: snapshot.plan.executions.map((execution) =>
        execution.id === critic.id
          ? { ...execution, config: { ...execution.config, bound: parsed.data.bound } }
          : execution,
      ),
    }
    runs.replaceSnapshot(runId, { ...raw, plan })
    runs.setStatus(runId, target.id, 'queued')
    runs.setStatus(runId, critic.id, 'retrying')
    runs.reopen(runId)
    runs.pushEvent(runId, statusEvent(runId, target.id, target.graphNodeId, 'queued', null, null, null, null))
    runs.pushEvent(runId, statusEvent(runId, critic.id, critic.graphNodeId, 'retrying', null, null, null, null))
    enqueueLaunch(runId, runs, () =>
      launchTextRun({
        runId,
        claimedExecutionId: target.id,
        restartCritic: true,
        runs,
        blobs,
        tierRoutes,
        cache: options.cache,
        registry: options.registry,
        fetchImpl: options.fetchImpl ?? fetch,
        workerBaseUrl,
      }),
    )
    return c.json(raiseTheBoundResultSchema.parse({ runId, executionId: critic.id }))
  })

  app.on(graphCommands.openRun.method, graphCommands.openRun.path, (c) => {
    const runs = options.runs
    const runId = c.req.param('runId') ?? ''
    if (!runs || !runs.has(runId)) return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    const snapshot = runs.snapshot(runId) as { document: GraphDocument }
    const executions = runs.executions(runId)
    const graphNodeStatuses = Object.fromEntries(
      snapshot.document.nodes.map((node) => [
        node.id,
        aggregateExecutionStatus(
          executions
            .filter((execution) => execution.graphNodeId === node.id)
            .map((execution) => execution.status as StatusEvent['status']),
        ),
      ]),
    )
    return c.json(
      openRunResultSchema.parse({
        snapshot,
        graphNodeStatuses,
        executions,
        records: runs.records(runId),
      }),
    )
  })

  app.on(graphCommands.deleteRun.method, graphCommands.deleteRun.path, (c) => {
    const runs = options.runs
    const runId = c.req.param('runId') ?? ''
    if (!runs || !runs.remove(runId)) {
      return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    }
    return c.json(deleteArtifactResultSchema.parse({ ok: true }))
  })

  app.on(graphCommands.subscribeRun.method, graphCommands.subscribeRun.path, (c) => {
    const runs = options.runs
    if (!runs) return c.json(errorBody(errorCodes.notFound, 'Not found.'), 404)
    const runId = c.req.param('runId') ?? ''
    if (!runs.has(runId)) return c.json(errorBody(errorCodes.notFound, 'No run with that id.'), 404)
    return eventStream(runs, runId)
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
      runs: createRunStore(db),
      cache: createCacheStore(db),
      workerBaseUrl: config.workerBaseUrl,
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
  if (input.imageEndpoint === 'comfy') {
    if (input.tier !== 'image' || input.mode !== 'local') return null
    if (!localTarget(input.target)) return null
    const model = input.model?.trim() ?? ''
    if (model === '') return null
    if (input.concurrency === undefined) {
      return { tier: 'image', mode: 'local', target: input.target, concurrency: 1, model, imageEndpoint: 'comfy' }
    }
    if (input.concurrency === null || !Number.isInteger(input.concurrency) || input.concurrency < 1) return null
    return {
      tier: 'image',
      mode: 'local',
      target: input.target,
      concurrency: input.concurrency,
      model,
      imageEndpoint: 'comfy',
    }
  }
  if (input.tier !== 'image' && (input.imageEndpoint === 'images' || input.imageEndpoint === 'chat')) return null
  const imageEndpoint = input.tier === 'image' ? (input.imageEndpoint === 'chat' ? 'chat' : 'images') : null
  if (input.mode === 'openrouter') {
    const target = input.target.trim()
    if (target === '') return null
    return { tier: input.tier, mode: 'openrouter', target, concurrency: null, model: null, imageEndpoint }
  }
  if (!localTarget(input.target)) return null
  const model = localModel(input.model)
  if (input.concurrency === undefined) {
    return { tier: input.tier, mode: 'local', target: input.target, concurrency: 1, model, imageEndpoint }
  }
  if (input.concurrency === null || !Number.isInteger(input.concurrency) || input.concurrency < 1) return null
  return {
    tier: input.tier,
    mode: 'local',
    target: input.target,
    concurrency: input.concurrency,
    model,
    imageEndpoint,
  }
}

function localModel(value: string | undefined): string {
  if (value === undefined) return 'local'
  const trimmed = value.trim()
  return trimmed === '' ? 'local' : trimmed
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
  if (schema.type === 'string' && typeof value === 'string' && typeof schema.pattern === 'string') {
    let pattern: RegExp
    try {
      pattern = new RegExp(schema.pattern)
    } catch {
      return false
    }
    if (!pattern.test(value)) return false
  }
  if (schema.type === 'boolean' && typeof value !== 'boolean') return false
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
  if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) return false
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

function criticRefusal(
  nodes: readonly GraphNode[],
  registry: Registry,
): { code: string; message: string; nodeId: string } | null {
  const types = new Map(registry.list().map((entry) => [entry.typeId, entry]))
  for (const node of nodes) {
    const type = types.get(node.typeId)
    if (!type || type.targetMediaType === null) continue
    const checklist = node.config.checklist
    if (!Array.isArray(checklist) || checklist.length === 0) {
      return { code: errorCodes.checklistMissing, message: 'Checklist needs an item.', nodeId: node.id }
    }
    if (!Object.hasOwn(node.config, 'bound') || typeof node.config.bound !== 'number') {
      return { code: errorCodes.boundMissing, message: 'Retry bound is missing.', nodeId: node.id }
    }
  }
  return null
}

function criticBounds(nodes: readonly GraphNode[], registry: Registry): { nodeId: string; bound: number }[] {
  const types = new Map(registry.list().map((entry) => [entry.typeId, entry]))
  const bounds: { nodeId: string; bound: number }[] = []
  for (const node of nodes) {
    const type = types.get(node.typeId)
    if (!type || type.targetMediaType === null) continue
    if (typeof node.config.bound === 'number') bounds.push({ nodeId: node.id, bound: node.config.bound })
  }
  return bounds
}

function statusEvent(
  runId: string,
  executionId: string,
  graphNodeId: string,
  status: StatusEvent['status'],
  delta: string | null,
  artifact: ArtifactRef | null,
  tokenIn: number | null,
  tokenOut: number | null,
): StatusEvent {
  return statusEventSchema.parse({
    runId,
    executionId,
    graphNodeId,
    status,
    delta,
    artifacts: artifact ? [artifact] : [],
    tokenIn,
    tokenOut,
  })
}

function eventStream(runs: RunStore, runId: string): Response {
  const encoder = new TextEncoder()
  let unsubscribe = () => {}
  let unlisten = () => {}
  let closed = false
  const stream = new ReadableStream({
    start(controller) {
      const close = () => {
        if (closed) return
        closed = true
        unsubscribe()
        unlisten()
        try {
          controller.close()
        } catch {
          closed = true
        }
      }
      const send = (event: StatusEvent) => {
        if (closed) return
        controller.enqueue(encoder.encode(`event: status\ndata: ${JSON.stringify(event)}\n\n`))
      }
      for (const event of runs.events(runId)) send(event)
      if (runs.settled(runId)) {
        close()
        return
      }
      unsubscribe = runs.subscribe(runId, send)
      unlisten = runs.onSettled(runId, close)
    },
    cancel() {
      closed = true
      unsubscribe()
      unlisten()
    },
  })
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
  })
}

function launchTextRun(input: {
  runId: string
  claimedExecutionId?: string
  restartCritic?: boolean
  runs: RunStore
  blobs: BlobStore
  tierRoutes: TierRouteStore
  cache?: CacheStore
  cacheOptions?: RunCacheOptions
  registry: Registry
  fetchImpl: typeof fetch
  workerBaseUrl: string
}): Promise<void> {
  const snapshot = storedSnapshot(input.runs.snapshot(input.runId))
  const dag = input.cache
    ? new DAGRunner({
        get: (key) => input.cache?.get(key) ?? null,
        set: (key, value) => {
          input.cache?.put(key, value)
        },
      })
    : null
  if (!snapshot) {
    if (input.claimedExecutionId) {
      const execution = input.runs.executions(input.runId).find((item) => item.id === input.claimedExecutionId)
      if (execution) recordFailure(input.runs, input.runId, execution.id, execution.graphNodeId)
    }
    return Promise.resolve()
  }
  const executionById = new Map(snapshot.plan.executions.map((execution) => [execution.id, execution]))
  const textRoute = snapshot.routes.find((route) => route.tier === 'text') ?? null
  const imageRoute = snapshot.routes.find((route) => route.tier === 'image') ?? null
  const visionRoute = snapshot.routes.find((route) => route.tier === 'vision') ?? null
  const route = gatewayRoute(textRoute)
  const image = gatewayRoute(imageRoute)
  const vision = gatewayRoute(visionRoute)
  const textBinding = cacheBinding(textRoute)
  const imageBinding = cacheBinding(imageRoute)
  const visionBinding = cacheBinding(visionRoute)
  const local = textRoute?.mode === 'local'
  const imageLocal = imageRoute?.mode === 'local'
  const runImageLimited = imageLocal ? createLimiter(imageRoute?.concurrency ?? 1) : <T>(fn: () => Promise<T>) => fn()
  const bibleVersionId = snapshot.bibleVersionId ?? ''
  const bibleSha256 =
    snapshot.bibleVersionId === null ? null : input.blobs.bible(snapshot.bibleVersionId)?.sha256 ?? null
  const textExemplars = snapshot.exemplarSha256s.filter(
    (hash) => input.blobs.exemplar(hash)?.mediaType === textMediaType,
  )
  const pngExemplars = snapshot.exemplarSha256s.filter(
    (hash) => input.blobs.exemplar(hash)?.mediaType === pngMediaType,
  )
  const statuses = readStatuses(input.runs, input.runId)
  const outputs = completedOutputs(snapshot.plan, input.runs.records(input.runId), input.blobs, bibleSha256, statuses)
  const claimed = input.claimedExecutionId
  if (claimed && lacksCompletedInput(claimed, snapshot.plan, input.registry, statuses, outputs)) {
    const execution = executionById.get(claimed)
    if (execution) {
      recordFailure(input.runs, input.runId, execution.id, execution.graphNodeId)
      statuses.set(claimed, 'failed')
    }
  }
  const skipCritic = new Set(claimed && !input.restartCritic ? [claimed] : [])
  const skipLookup = new Set(claimed ? [claimed] : [])
  const holding = new Set<string>()
  const retries = new Set<string>()
  const cacheHits = new Set<string>()
  const inputHashesByNode = new Map<string, string[]>()
  const latestRef = new Map<string, ArtifactRef>(outputs)
  const misses = new Map<string, { itemId: string; reason: string }[]>()
  const spent = readSpent(input.runs.snapshot(input.runId))
  const criticFor = (execution: PlanExecution) => criticForTarget(snapshot.plan, execution)
  const shouldSkipLookup = (executionId: string) => skipLookup.has(executionId) || retries.has(executionId)
  const shouldSkipCriticLookup = (targetId: string) =>
    shouldSkipLookup(targetId) || (input.restartCritic === true && claimed === targetId)
  const cachedGenerator = (nodeId: string, key: string): ArtifactRef | undefined => {
    if (!dag || shouldSkipLookup(nodeId)) return undefined
    const execution = executionById.get(nodeId)
    const hit = dag.read(key, execution ? [execution.id, execution.graphNodeId] : [nodeId], input.cacheOptions)
    const stored = hit && isCachedGeneratorValue(hit) ? hit.refs[0] : undefined
    if (!stored) return undefined
    try {
      input.blobs.read(stored.sha256)
      cacheHits.add(nodeId)
      return stored
    } catch {
      return undefined
    }
  }

  const emit = (
    execution: PlanExecution,
    status: StatusEvent['status'],
    delta: string | null,
    artifact: ArtifactRef | null,
    tokenIn: number | null,
    tokenOut: number | null,
  ) => {
    input.runs.setStatus(input.runId, execution.id, status)
    input.runs.pushEvent(
      input.runId,
      statusEvent(input.runId, execution.id, execution.graphNodeId, status, delta, artifact, tokenIn, tokenOut),
    )
  }

  const spend = (criticId: string) => {
    const next = (spent.get(criticId) ?? 0) + 1
    spent.set(criticId, next)
    const current = input.runs.snapshot(input.runId)
    if (!isPlainObject(current)) return
    const stored = isPlainObject(current.spent) ? { ...current.spent } : {}
    stored[criticId] = next
    input.runs.replaceSnapshot(input.runId, { ...current, spent: stored })
  }

  const retryTarget = (
    execution: PlanExecution,
    critic: PlanExecution,
    missList: { itemId: string; reason: string }[],
    delta: string | null,
    tokenIn: number | null,
    tokenOut: number | null,
    control: SchedulerControl,
  ) => {
    spend(critic.id)
    misses.set(execution.id, missList)
    emit(critic, 'retrying', delta, null, tokenIn, tokenOut)
    retries.add(execution.id)
    holding.add(execution.id)
    control.requeue(execution.id)
  }

  const stopForDecision = (
    execution: PlanExecution,
    critic: PlanExecution,
    delta: string | null,
    tokenIn: number | null,
    tokenOut: number | null,
    control: SchedulerControl,
  ) => {
    emit(critic, 'needs decision', delta, null, tokenIn, tokenOut)
    if (latestRef.has(execution.id)) {
      const ref = latestRef.get(execution.id) ?? null
      emit(execution, 'completed', null, ref, null, null)
      control.complete(execution.id)
    } else {
      emit(execution, 'failed', delta, null, null, null)
      control.markFailed(execution.id)
    }
    holding.delete(execution.id)
  }

  return runTextNodes({
    nodes: snapshot.plan.executions.map((execution) => ({ id: execution.id, typeId: execution.typeId })),
    edges: snapshot.plan.edges,
    inputPorts(typeId) {
      const type = input.registry.list().find((entry) => entry.typeId === typeId)
      return (type?.ports ?? [])
        .filter((port) => port.direction === 'in')
        .map((port) => ({ id: port.id, required: port.required }))
    },
    isText: (typeId) => schedulesNode(typeId, input.registry),
    localLimit: local ? (textRoute?.concurrency ?? 1) : 1,
    needsPermit: (nodeId) => {
      const execution = executionById.get(nodeId)
      if (execution && imageOutput(execution.typeId, input.registry)) return false
      return local
    },
    isRetry: (nodeId) => retries.has(nodeId),
    holdsDownstream: (nodeId) => holding.has(nodeId),
    initialStatuses: schedulerStatuses(statuses),
    initialOutputs: outputs,
    onRetrying(nodeId) {
      const execution = executionById.get(nodeId)
      if (!execution) return
      emit(execution, 'retrying', null, latestRef.get(nodeId) ?? null, null, null)
    },
    onRunning(nodeId) {
      const execution = executionById.get(nodeId)
      if (!execution) return
      input.runs.setStatus(input.runId, execution.id, 'running')
      input.runs.append(input.runId, {
        kind: 'node-started',
        at: new Date().toISOString(),
        executionId: execution.id,
        sha256s: [],
      })
      input.runs.pushEvent(
        input.runId,
        statusEvent(
          input.runId,
          execution.id,
          execution.graphNodeId,
          'running',
          null,
          latestRef.get(nodeId) ?? null,
          null,
          null,
        ),
      )
    },
    async execute(nodeId, inputs) {
      const execution = executionById.get(nodeId)
      if (!execution) throw new Error('The text route is unset.')
      cacheHits.delete(nodeId)
      const inputSha256s = inputs.map((item) => item.sha256)
      inputHashesByNode.set(nodeId, inputSha256s)
      if (execution.typeId === 'game.icon' || execution.typeId === 'game.portrait') {
        const iconKey = cacheKey({
          typeId: execution.typeId,
          config: execution.config,
          inputSha256s,
          bibleVersionId,
          exemplarSha256s: pngExemplars,
          binding: imageBinding,
        })
        const storedIcon = cachedGenerator(nodeId, iconKey)
        if (storedIcon) return { ref: storedIcon, tokenIn: null, tokenOut: null }
        if (!image) throw new Error('The image route is unset.')
        const executionId = execution.id
        let tokenIn: number | null = null
        let tokenOut: number | null = null
        const gateway = createGateway({
          fetch: input.fetchImpl,
          readBlob(hash) {
            try {
              return input.blobs.read(hash).bytes
            } catch {
              return null
            }
          },
          writeBlob(bytes) {
            return input.blobs.writeBytes(bytes)
          },
          bibleSha256,
          exemplarSha256s: textExemplars,
          pngExemplarSha256s: pngExemplars,
          route,
          imageRoute: image,
          credential: input.tierRoutes.readCredential(),
        })
        const missList = misses.get(nodeId) ?? []
        misses.delete(nodeId)
        const runPackImage = execution.typeId === 'game.portrait' ? runGamePortrait : runGameIcon
        try {
          const ref = await runImageLimited(() =>
            runPackImage({
              config: execution.config,
              inputs,
              bible: bibleSha256 === null ? null : { sha256: bibleSha256 },
              exemplars: pngExemplars.map((sha256) => ({ sha256 })),
              misses: missList,
              readBlob(hash) {
                return input.blobs.read(hash).bytes
              },
              async callGateway(request) {
                const result = await gateway.call(request)
                tokenIn = result.tokenIn
                tokenOut = result.tokenOut
                input.runs.append(input.runId, {
                  kind: 'model-call',
                  at: new Date().toISOString(),
                  executionId,
                  sha256s: [result.sha256],
                  ...(missList.length > 0 ? { misses: missList } : {}),
                  tier: 'image',
                  mode: result.mode,
                  amount: result.amount,
                  currency: result.currency,
                  tokenIn: result.tokenIn,
                  tokenOut: result.tokenOut,
                })
                return { text: result.text, sha256: result.sha256, byteLength: result.byteLength }
              },
            }),
          )
          if (ref.mediaType !== pngMediaType) throw new Error('The model result is not an image.')
          const published: ArtifactRef = {
            sha256: ref.sha256,
            mediaType: pngMediaType,
            byteLength: ref.byteLength,
            meta: {
              ...execution.meta,
              canonChecked: bibleSha256 === null ? 'no' : 'yes',
            },
          }
          return { ref: published, tokenIn, tokenOut }
        } catch (error) {
          if (error instanceof GatewayError && error.code === 'bad-result') throw new CountedFailure(error.message)
          throw error
        }
      }
      if (execution.typeId === 'game.image') {
        const storedKey = cacheKey({
          typeId: execution.typeId,
          config: execution.config,
          inputSha256s,
          bibleVersionId: '',
          exemplarSha256s: [],
          binding: '',
        })
        const storedImage = cachedGenerator(nodeId, storedKey)
        if (storedImage) return { ref: storedImage, tokenIn: null, tokenOut: null }
        const ref = await runGameImage({
          config: execution.config,
          inputs,
          bible: null,
          exemplars: [],
          misses: [],
          readBlob(hash) {
            return input.blobs.read(hash).bytes
          },
          async callGateway() {
            throw new Error('The image file is missing.')
          },
        })
        if (ref.mediaType !== pngMediaType) throw new Error('The image file is not a PNG.')
        return {
          ref: {
            sha256: ref.sha256,
            mediaType: pngMediaType,
            byteLength: ref.byteLength,
            meta: { ...execution.meta },
          },
          tokenIn: null,
          tokenOut: null,
        }
      }
      if (execution.typeId === 'game.pixel') {
        const pixelKey = cacheKey({
          typeId: execution.typeId,
          config: execution.config,
          inputSha256s,
          bibleVersionId: '',
          exemplarSha256s: [],
          binding: '',
        })
        const storedPixel = cachedGenerator(nodeId, pixelKey)
        if (storedPixel) return { ref: storedPixel, tokenIn: null, tokenOut: null }
        const frameRefs = inputs.map((item) => item.sha256)
        const inputRef = frameRefs[0]
        if (!inputRef) throw new Error('The geometry input is missing.')
        const sha256 = await runGeometry({
          config: execution.config,
          inputRef,
          inputRefs: Object.hasOwn(execution.config, 'atlas') ? frameRefs : undefined,
          readBytes(hash) {
            const read = input.blobs.read(hash)
            return { bytes: read.bytes, mediaType: read.mediaType }
          },
          writeBytes(bytes) {
            return input.blobs.writeBytes(bytes)
          },
          baseUrl: input.workerBaseUrl,
          fetchImpl: input.fetchImpl,
        })
        const stored = input.blobs.read(sha256)
        return {
          ref: {
            sha256,
            mediaType: pngMediaType,
            byteLength: stored.bytes.length,
            meta: { ...execution.meta },
          },
          tokenIn: null,
          tokenOut: null,
        }
      }
      if (imageOutput(execution.typeId, input.registry)) {
        const stored = input.blobs.writeBytes(testPng)
        return {
          ref: {
            sha256: stored.sha256,
            mediaType: pngMediaType,
            byteLength: stored.byteLength,
            meta: {},
          },
          tokenIn: null,
          tokenOut: null,
        }
      }
      const generatorKey = cacheKey({
        typeId: execution.typeId,
        config: execution.config,
        inputSha256s,
        bibleVersionId,
        exemplarSha256s: textExemplars,
        binding: textBinding,
      })
      const storedText = cachedGenerator(nodeId, generatorKey)
      if (storedText) return { ref: storedText, tokenIn: null, tokenOut: null }
      if (!route) throw new Error('The text route is unset.')
      const executionId = execution.id
      let tokenIn: number | null = null
      let tokenOut: number | null = null
      const gateway = createGateway({
        fetch: input.fetchImpl,
        readBlob(hash) {
          try {
            return input.blobs.read(hash).bytes
          } catch {
            return null
          }
        },
        writeBlob(bytes) {
          const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
          return input.blobs.writeText(text)
        },
        bibleSha256,
        exemplarSha256s: textExemplars,
        route,
        credential: input.tierRoutes.readCredential(),
      })
      const missList = misses.get(nodeId) ?? []
      misses.delete(nodeId)
      try {
        const ref = await runGameText({
          config: execution.config,
          inputs,
          bible: bibleSha256 === null ? null : { sha256: bibleSha256 },
          exemplars: textExemplars.map((sha256) => ({ sha256 })),
          misses: missList,
          readBlob(hash) {
            return input.blobs.read(hash).bytes
          },
          async callGateway(request) {
            const result = await gateway.call(request)
            tokenIn = result.tokenIn
            tokenOut = result.tokenOut
            input.runs.append(input.runId, {
              kind: 'model-call',
              at: new Date().toISOString(),
              executionId,
              sha256s: [result.sha256],
              ...(missList.length > 0 ? { misses: missList } : {}),
              tier: 'text',
              mode: result.mode,
              amount: result.amount,
              currency: result.currency,
              tokenIn: result.tokenIn,
              tokenOut: result.tokenOut,
            })
            return { text: result.text, sha256: result.sha256, byteLength: result.byteLength }
          },
        })
        if (ref.mediaType !== textMediaType) throw new Error('The model result is not text.')
        const published: ArtifactRef = {
          sha256: ref.sha256,
          mediaType: textMediaType,
          byteLength: ref.byteLength,
          meta: {
            ...execution.meta,
            kind: ref.meta.kind,
            canonChecked: bibleSha256 === null ? 'no' : 'yes',
          },
        }
        return { ref: published, tokenIn, tokenOut }
      } catch (error) {
        if (error instanceof GatewayError && error.code === 'bad-result') throw new CountedFailure(error.message)
        throw error
      }
    },
    onCompleted(nodeId, outcome) {
      const execution = executionById.get(nodeId)
      if (!execution) return
      latestRef.set(nodeId, outcome.ref)
      const isPackImage = execution.typeId === 'game.icon' || execution.typeId === 'game.portrait'
      const isLocalImage = execution.typeId === 'game.pixel' || execution.typeId === 'game.image'
      if (dag && (isPackImage || isLocalImage || !imageOutput(execution.typeId, input.registry))) {
        dag.write(
          cacheKey({
            typeId: execution.typeId,
            config: execution.config,
            inputSha256s: inputHashesByNode.get(nodeId) ?? [],
            bibleVersionId: isLocalImage ? '' : bibleVersionId,
            exemplarSha256s: isLocalImage ? [] : isPackImage ? pngExemplars : textExemplars,
            binding: isLocalImage ? '' : isPackImage ? imageBinding : textBinding,
          }),
          { kind: 'generator', refs: [outcome.ref] },
        )
      }
      const recordedInputs = inputHashesByNode.get(nodeId)
      if (cacheHits.has(nodeId)) {
        input.runs.setStatus(input.runId, execution.id, 'cached')
        input.runs.append(input.runId, {
          kind: 'cache-hit',
          at: new Date().toISOString(),
          executionId: execution.id,
          sha256s: [outcome.ref.sha256],
          ...(recordedInputs === undefined ? {} : { inputSha256s: recordedInputs }),
          amount: '0',
          currency: null,
        })
        input.runs.pushEvent(
          input.runId,
          statusEvent(
            input.runId,
            execution.id,
            execution.graphNodeId,
            'cached',
            'Cached. No model call.',
            outcome.ref,
            null,
            null,
          ),
        )
      } else {
        input.runs.setStatus(input.runId, execution.id, 'completed')
        input.runs.append(input.runId, {
          kind: 'node-finished',
          at: new Date().toISOString(),
          executionId: execution.id,
          sha256s: [outcome.ref.sha256],
          ...(recordedInputs === undefined ? {} : { inputSha256s: recordedInputs }),
        })
        input.runs.pushEvent(
          input.runId,
          statusEvent(
            input.runId,
            execution.id,
            execution.graphNodeId,
            'completed',
            null,
            outcome.ref,
            outcome.tokenIn,
            outcome.tokenOut,
          ),
        )
      }
      if (!skipCritic.has(nodeId) && criticFor(execution)) holding.add(nodeId)
    },
    onFailed(nodeId, error) {
      const execution = executionById.get(nodeId)
      if (!execution) return
      recordFailure(input.runs, input.runId, execution.id, execution.graphNodeId, providerNote(error))
    },
    async afterPermit(nodeId, outcome, error, control) {
      const execution = executionById.get(nodeId)
      if (!execution) return
      if (error && !(error instanceof CountedFailure)) return
      if (skipCritic.has(nodeId)) {
        if (error instanceof CountedFailure) {
          recordFailure(input.runs, input.runId, execution.id, execution.graphNodeId, providerNote(error))
          control.markFailed(nodeId)
        }
        return
      }
      const critic = criticFor(execution)
      if (error instanceof CountedFailure) {
        const note = providerNote(error)
        if (!latestRef.has(execution.id)) {
          const failedInputs = inputHashesByNode.get(execution.id)
          input.runs.append(input.runId, {
            kind: 'node-finished',
            at: new Date().toISOString(),
            executionId: execution.id,
            sha256s: [],
            ...(failedInputs === undefined ? {} : { inputSha256s: failedInputs }),
            ...(note ? { errorMessage: note } : {}),
          })
        }
        if (!critic) {
          emit(execution, 'failed', note ?? null, null, null, null)
          control.markFailed(nodeId)
          return
        }
        if ((spent.get(critic.id) ?? 0) < boundOf(critic)) {
          retryTarget(execution, critic, [], null, null, null, control)
          return
        }
        stopForDecision(execution, critic, note ?? null, null, null, control)
        return
      }
      if (!outcome || !critic) return
      await judgeTarget({
        input,
        execution,
        critic,
        outcome,
        control,
        bibleVersionId,
        bibleSha256,
        textExemplars,
        pngExemplars,
        textBinding,
        visionBinding,
        route,
        vision,
        spent,
        holding,
        skipLookup: shouldSkipCriticLookup(execution.id),
        dag,
        cacheOptions: input.cacheOptions,
        retryTarget,
        emit,
      })
    },
  })
}

const noJudgment = 'no judgment recorded'

const testPng = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
)

function schedulesNode(typeId: string, registry: Registry): boolean {
  if (typeId === 'game.text') return true
  const type = registry.list().find((entry) => entry.typeId === typeId)
  if (!type) return false
  return type.split !== undefined || imageOutput(typeId, registry)
}

function imageOutput(typeId: string, registry: Registry): boolean {
  const type = registry.list().find((entry) => entry.typeId === typeId)
  return type?.ports.some((port) => port.direction === 'out' && port.mediaType === 'image') === true
}

function readSpent(snapshot: unknown): Map<string, number> {
  const spent = new Map<string, number>()
  if (!isPlainObject(snapshot) || !isPlainObject(snapshot.spent)) return spent
  for (const [id, value] of Object.entries(snapshot.spent)) {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) spent.set(id, value)
  }
  return spent
}

function boundOf(critic: PlanExecution): number {
  const bound = critic.config.bound
  return typeof bound === 'number' && Number.isInteger(bound) && bound >= 0 ? bound : 0
}

function isCriticType(typeId: string): boolean {
  return typeId === 'core.critic-text' || typeId === 'core.critic-vision'
}

function criticForTarget(plan: ExecutionPlan, execution: PlanExecution): PlanExecution | undefined {
  return plan.executions.find((candidate) => {
    if (!isCriticType(candidate.typeId)) return false
    const targetId = candidate.config.targetNodeId
    return typeof targetId === 'string' && targetId !== '' && (targetId === execution.id || targetId === execution.graphNodeId)
  })
}

function configMatches(schema: Record<string, unknown>, config: Record<string, unknown>): boolean {
  try {
    const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true })
    const validate = ajv.compile(schema)
    return validate(config) === true
  } catch {
    return false
  }
}

function checklistOf(config: Record<string, unknown>): { itemId: string; text: string }[] {
  if (!Array.isArray(config.checklist)) return []
  const items: { itemId: string; text: string }[] = []
  for (const item of config.checklist) {
    if (!isPlainObject(item) || typeof item.itemId !== 'string' || item.itemId === '') continue
    items.push({ itemId: item.itemId, text: typeof item.text === 'string' ? item.text : '' })
  }
  return items
}

function criticPrompt(checklist: readonly { itemId: string; text: string }[]): string {
  const items = checklist.map((item) => `- ${item.itemId}: ${item.text}`).join('\n')
  return [
    'Evaluate the candidate output against every checklist item below.',
    'Respond with a JSON array only (no markdown fences or extra text), one object per item:',
    '[{"itemId":"<itemId>","result":"met"|"missed","reason":"<concise reason when missed>"}]',
    'Checklist:',
    items,
  ].join('\n')
}

function extractJsonCandidate(text: string): string {
  const withoutThink = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  const fenced = /```(?:json)?\s*\r?\n([\s\S]*?)```/i.exec(withoutThink)
  if (fenced && fenced[1]) return fenced[1].trim()
  if (withoutThink.startsWith('[') || withoutThink.startsWith('{')) return withoutThink
  const start = withoutThink.indexOf('[')
  const end = withoutThink.lastIndexOf(']')
  if (start !== -1 && end > start) return withoutThink.slice(start, end + 1).trim()
  return withoutThink
}

function unwrapJudgmentArray(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed
  if (!isPlainObject(parsed)) return null
  for (const key of ['results', 'checklist', 'items', 'rows', 'evaluation']) {
    if (Array.isArray(parsed[key])) return parsed[key] as unknown[]
  }
  return null
}

function judgmentRows(text: string, checklist: readonly { itemId: string }[]): ChecklistRow[] | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(extractJsonCandidate(text))
  } catch {
    return null
  }
  const list = unwrapJudgmentArray(parsed)
  if (!list) return null
  const known = new Set(checklist.map((item) => item.itemId))
  const byId = new Map<string, ChecklistRow>()
  for (const entry of list) {
    if (!isPlainObject(entry) || typeof entry.itemId !== 'string') return null
    if (!known.has(entry.itemId)) continue
    if (entry.result === 'met') {
      byId.set(entry.itemId, { itemId: entry.itemId, result: 'met', reason: null })
      continue
    }
    if (entry.result !== 'missed') return null
    const reason = typeof entry.reason === 'string' ? entry.reason.trim() : ''
    byId.set(entry.itemId, {
      itemId: entry.itemId,
      result: 'missed',
      reason: reason === '' ? noJudgment : reason,
    })
  }
  return checklist.map((item) => byId.get(item.itemId) ?? { itemId: item.itemId, result: 'missed', reason: noJudgment })
}

async function judgeTarget(options: {
  input: {
    runId: string
    runs: RunStore
    blobs: BlobStore
    tierRoutes: TierRouteStore
    cache?: CacheStore
    fetchImpl: typeof fetch
  }
  execution: PlanExecution
  critic: PlanExecution
  outcome: TextOutcome
  control: SchedulerControl
  bibleVersionId: string
  bibleSha256: string | null
  textExemplars: string[]
  pngExemplars: string[]
  textBinding: CacheBinding | ''
  visionBinding: CacheBinding | ''
  route: TextRoute
  vision: TextRoute
  spent: Map<string, number>
  holding: Set<string>
  skipLookup: boolean
  dag: DAGRunner | null
  cacheOptions?: RunCacheOptions
  retryTarget: (
    execution: PlanExecution,
    critic: PlanExecution,
    missList: { itemId: string; reason: string }[],
    delta: string | null,
    tokenIn: number | null,
    tokenOut: number | null,
    control: SchedulerControl,
  ) => void
  emit: (
    execution: PlanExecution,
    status: StatusEvent['status'],
    delta: string | null,
    artifact: ArtifactRef | null,
    tokenIn: number | null,
    tokenOut: number | null,
  ) => void
}): Promise<void> {
  const { input, execution, critic, outcome, control } = options
  const tier = critic.typeId === 'core.critic-vision' ? 'vision' : 'text'
  const exemplars = tier === 'vision' ? options.pngExemplars : options.textExemplars
  const binding = tier === 'vision' ? options.visionBinding : options.textBinding
  const criticCacheKey = cacheKey({
    typeId: critic.typeId,
    config: critic.config,
    inputSha256s: [outcome.ref.sha256],
    bibleVersionId: options.bibleVersionId,
    exemplarSha256s: exemplars,
    binding,
  })
  if (options.dag && !options.skipLookup) {
    const hit = options.dag.read(criticCacheKey, [critic.id, critic.graphNodeId], options.cacheOptions)
    if (isCachedCriticValue(hit)) {
      options.emit(critic, 'validating', null, null, null, null)
      input.runs.append(input.runId, {
        kind: 'checklist-result',
        at: new Date().toISOString(),
        executionId: critic.id,
        sha256s: [outcome.ref.sha256],
        rows: hit.rows,
      })
      input.runs.append(input.runId, {
        kind: 'cache-hit',
        at: new Date().toISOString(),
        executionId: critic.id,
        sha256s: [outcome.ref.sha256],
        inputSha256s: [outcome.ref.sha256],
        amount: '0',
        currency: null,
      })
      options.emit(critic, 'waiting for approval', null, null, null, null)
      options.holding.delete(execution.id)
      return
    }
  }
  options.emit(critic, 'validating', null, null, null, null)
  const gateway = createGateway({
    fetch: input.fetchImpl,
    readBlob(hash) {
      try {
        return input.blobs.read(hash).bytes
      } catch {
        return null
      }
    },
    writeBlob(bytes) {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      return input.blobs.writeText(text)
    },
    bibleSha256: options.bibleSha256,
    exemplarSha256s: options.textExemplars,
    pngExemplarSha256s: options.pngExemplars,
    route: options.route,
    visionRoute: options.vision,
    credential: input.tierRoutes.readCredential(),
  })
  const checklist = checklistOf(critic.config)
  const request: GatewayRequest = {
    tier,
    bibleSha256: options.bibleSha256,
    exemplarSha256s: exemplars,
    parts: [
      { sha256: outcome.ref.sha256 },
      ...exemplars.map((sha256) => ({ sha256 })),
      ...(checklist.length > 0 ? [{ text: criticPrompt(checklist) }] : []),
    ],
  }
  let result: Awaited<ReturnType<ReturnType<typeof createGateway>['call']>>
  try {
    result = await gateway.call(request)
  } catch (error) {
    if (error instanceof GatewayError && error.code === 'bad-result') {
      countedCritic(options)
      return
    }
    recordFailure(input.runs, input.runId, critic.id, critic.graphNodeId, providerNote(error))
    return
  }
  input.runs.append(input.runId, {
    kind: 'model-call',
    at: new Date().toISOString(),
    executionId: critic.id,
    sha256s: [result.sha256],
    tier,
    mode: result.mode,
    amount: result.amount,
    currency: result.currency,
    tokenIn: result.tokenIn,
    tokenOut: result.tokenOut,
  })
  const rows = typeof result.text === 'string' ? judgmentRows(result.text, checklist) : null
  if (!rows) {
    countedCritic(options, result.tokenIn, result.tokenOut, 'Critic response was not valid checklist JSON.')
    return
  }
  input.runs.append(input.runId, {
    kind: 'checklist-result',
    at: new Date().toISOString(),
    executionId: critic.id,
    sha256s: [outcome.ref.sha256],
    rows,
  })
  const missed = rows.filter((row) => row.result === 'missed')
  if (missed.length === 0) {
    options.dag?.write(criticCacheKey, { kind: 'critic', rows })
    options.emit(critic, 'waiting for approval', null, null, result.tokenIn, result.tokenOut)
    options.holding.delete(execution.id)
    return
  }
  const delta = missed[0]?.reason ?? noJudgment
  if ((options.spent.get(critic.id) ?? 0) < boundOf(critic)) {
    options.retryTarget(
      execution,
      critic,
      missed.map((row) => ({ itemId: row.itemId, reason: row.reason ?? noJudgment })),
      delta,
      result.tokenIn,
      result.tokenOut,
      control,
    )
    return
  }
  options.emit(critic, 'needs decision', delta, null, result.tokenIn, result.tokenOut)
  options.holding.delete(execution.id)
}

function countedCritic(
  options: {
    execution: PlanExecution
    critic: PlanExecution
    control: SchedulerControl
    spent: Map<string, number>
    holding: Set<string>
    retryTarget: (
      execution: PlanExecution,
      critic: PlanExecution,
      missList: { itemId: string; reason: string }[],
      delta: string | null,
      tokenIn: number | null,
      tokenOut: number | null,
      control: SchedulerControl,
    ) => void
    emit: (
      execution: PlanExecution,
      status: StatusEvent['status'],
      delta: string | null,
      artifact: ArtifactRef | null,
      tokenIn: number | null,
      tokenOut: number | null,
    ) => void
  },
  tokenIn: number | null = null,
  tokenOut: number | null = null,
  delta: string | null = null,
) {
  const { execution, critic, control } = options
  if ((options.spent.get(critic.id) ?? 0) < boundOf(critic)) {
    options.retryTarget(execution, critic, [], delta, tokenIn, tokenOut, control)
    return
  }
  options.emit(critic, 'needs decision', delta, null, tokenIn, tokenOut)
  options.holding.delete(execution.id)
}

function providerNote(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined
  const message = error.message.trim()
  if (!/^\d{3}: /.test(message)) return undefined
  return message.length <= 300 ? message : message.slice(0, 300)
}

function recordFailure(
  runs: RunStore,
  runId: string,
  executionId: string,
  graphNodeId: string,
  errorMessage?: string,
) {
  const note = errorMessage && errorMessage.trim() !== '' ? errorMessage.trim().slice(0, 300) : undefined
  runs.setStatus(runId, executionId, 'failed')
  runs.append(runId, {
    kind: 'node-finished',
    at: new Date().toISOString(),
    executionId,
    sha256s: [],
    ...(note ? { errorMessage: note } : {}),
  })
  runs.pushEvent(runId, statusEvent(runId, executionId, graphNodeId, 'failed', note ?? null, null, null, null))
}

function readStatuses(runs: RunStore, runId: string): Map<string, ExecutionStatus> {
  const statuses = new Map<string, ExecutionStatus>()
  for (const execution of runs.executions(runId)) {
    if ((executionStatuses as readonly string[]).includes(execution.status)) {
      statuses.set(execution.id, execution.status as ExecutionStatus)
    }
  }
  return statuses
}

function completedOutputs(
  plan: ExecutionPlan,
  records: readonly RecordEntry[],
  blobs: BlobStore,
  bibleSha256: string | null,
  statuses: ReadonlyMap<string, ExecutionStatus>,
): Map<string, ArtifactRef> {
  const outputs = new Map<string, ArtifactRef>()
  for (const execution of plan.executions) {
    const status = statuses.get(execution.id)
    if (status !== 'completed' && status !== 'cached') continue
    const ref = recoveredOutput(execution, records, blobs, bibleSha256)
    if (ref) outputs.set(execution.id, ref)
  }
  return outputs
}

function collectAcceptedExportEntries(
  plan: ExecutionPlan,
  records: readonly RecordEntry[],
  blobs: BlobStore,
  bibleSha256: string | null,
  statuses: ReadonlyMap<string, ExecutionStatus>,
): ExportManifestEntry[] | null {
  const order: string[] = []
  const sha256ByExecution = new Map<string, string>()
  for (const record of records) {
    if (record.kind !== 'gate-decision' || record.action !== 'accept') continue
    const sha256 = record.sha256s.length === 1 ? record.sha256s[0] : undefined
    const executionId = record.executionId ?? undefined
    if (!sha256 || !executionId || latestGateDecision(records, sha256) !== 'accept') continue
    if (!sha256ByExecution.has(executionId)) order.push(executionId)
    sha256ByExecution.set(executionId, sha256)
  }
  for (const execution of plan.executions) {
    if (isCriticType(execution.typeId) || sha256ByExecution.has(execution.id)) continue
    if (dataSuccessorIds(plan, execution.id).length > 0) continue
    const sha256 = latestFinishedHash(records, execution.id)
    if (!sha256 || latestGateDecision(records, sha256) !== 'accept') continue
    sha256ByExecution.set(execution.id, sha256)
    order.push(execution.id)
  }
  const accepted = new Set(order)
  const suppressed = new Set<string>()
  for (const executionId of order) {
    for (const descendant of dataDescendants(plan, executionId)) {
      if (accepted.has(descendant)) suppressed.add(descendant)
    }
  }
  const entries: ExportManifestEntry[] = []
  for (const executionId of order) {
    if (suppressed.has(executionId)) continue
    const sha256 = sha256ByExecution.get(executionId)
    if (!sha256) continue
    const walked = walkLineage(plan, records, blobs, bibleSha256, statuses, executionId, sha256)
    if (walked.status === 'unresolved') return null
    if (walked.status === 'omit') continue
    entries.push(...walked.entries)
  }
  return entries
}

type LineageWalk =
  | { status: 'entries'; entries: ExportManifestEntry[] }
  | { status: 'omit' }
  | { status: 'unresolved' }

const unresolvedActivity = new Set<ExecutionStatus>(['queued', 'running', 'retrying', 'failed'])

function requeueDataFollowers(runs: RunStore, runId: string, plan: ExecutionPlan, originId: string): void {
  const pending = dataSuccessorIds(plan, originId)
  const seen = new Set<string>()
  while (pending.length > 0) {
    const executionId = pending.shift()
    if (executionId === undefined || seen.has(executionId)) continue
    seen.add(executionId)
    const execution = plan.executions.find((entry) => entry.id === executionId)
    if (!execution || isCriticType(execution.typeId)) continue
    runs.setStatus(runId, execution.id, 'queued')
    runs.pushEvent(runId, statusEvent(runId, execution.id, execution.graphNodeId, 'queued', null, null, null, null))
    pending.push(...dataSuccessorIds(plan, execution.id))
  }
}

function dataSuccessorIds(plan: ExecutionPlan, executionId: string): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  for (const edge of plan.edges) {
    if (edge.source !== executionId || seen.has(edge.target)) continue
    const target = plan.executions.find((entry) => entry.id === edge.target)
    if (!target || isCriticType(target.typeId)) continue
    seen.add(edge.target)
    ids.push(edge.target)
  }
  return ids
}

function dataDescendants(plan: ExecutionPlan, executionId: string): Set<string> {
  const seen = new Set<string>()
  const pending = dataSuccessorIds(plan, executionId)
  while (pending.length > 0) {
    const current = pending.shift()
    if (current === undefined || seen.has(current)) continue
    seen.add(current)
    pending.push(...dataSuccessorIds(plan, current))
  }
  return seen
}

function inboundSourceIds(plan: ExecutionPlan, executionId: string): string[] {
  const ids: string[] = []
  for (const edge of plan.edges) {
    if (edge.target !== executionId) continue
    const source = plan.executions.find((entry) => entry.id === edge.source)
    if (!source || isCriticType(source.typeId)) continue
    ids.push(edge.source)
  }
  return ids
}

function walkLineage(
  plan: ExecutionPlan,
  records: readonly RecordEntry[],
  blobs: BlobStore,
  bibleSha256: string | null,
  statuses: ReadonlyMap<string, ExecutionStatus>,
  rootId: string,
  acceptedSha: string,
): LineageWalk {
  const successors = dataSuccessorIds(plan, rootId)
  if (successors.length === 0) {
    const joined = terminalJoin(plan, records, blobs, bibleSha256, statuses, rootId, acceptedSha)
    if (joined) return joined
    if (latestFinishedHash(records, rootId) !== acceptedSha) return { status: 'omit' }
    const execution = plan.executions.find((entry) => entry.id === rootId)
    if (!execution || isCriticType(execution.typeId)) return { status: 'omit' }
    const entry = exportManifestEntry(execution, acceptedSha, blobs, bibleSha256)
    if (!entry) return { status: 'unresolved' }
    return { status: 'entries', entries: [entry] }
  }
  return walkFollowers(plan, records, blobs, bibleSha256, statuses, successors, acceptedSha)
}

function walkFollowers(
  plan: ExecutionPlan,
  records: readonly RecordEntry[],
  blobs: BlobStore,
  bibleSha256: string | null,
  statuses: ReadonlyMap<string, ExecutionStatus>,
  followerIds: readonly string[],
  lineageInput: string,
): LineageWalk {
  const entries: ExportManifestEntry[] = []
  for (const followerId of followerIds) {
    const walked = walkFollower(plan, records, blobs, bibleSha256, statuses, followerId, lineageInput)
    if (walked.status === 'unresolved') return walked
    if (walked.status === 'omit') continue
    entries.push(...walked.entries)
  }
  return { status: 'entries', entries }
}

function walkFollower(
  plan: ExecutionPlan,
  records: readonly RecordEntry[],
  blobs: BlobStore,
  bibleSha256: string | null,
  statuses: ReadonlyMap<string, ExecutionStatus>,
  followerId: string,
  lineageInput: string,
): LineageWalk {
  const status = statuses.get(followerId) ?? 'idle'
  if (unresolvedActivity.has(status)) return { status: 'unresolved' }
  const finish = latestFinish(records, followerId)
  if (!finish?.sha256) {
    if (status === 'completed' || status === 'cached') return { status: 'unresolved' }
    return { status: 'omit' }
  }
  if (finish.inputSha256s === undefined) return { status: 'unresolved' }
  const incoming = inboundSourceIds(plan, followerId)
  let expected: string[]
  if (incoming.length > 1) {
    expected = []
    for (const sourceId of incoming) {
      const traced = tracedChecksum(plan, records, statuses, sourceId)
      if (traced === 'unresolved') return { status: 'unresolved' }
      if (traced === 'omit') return { status: 'omit' }
      expected.push(traced)
    }
  } else {
    expected = [lineageInput]
  }
  if (!sameChecksums(finish.inputSha256s, expected)) {
    return inputMismatch(records, expected, finish.inputSha256s)
  }
  const execution = plan.executions.find((entry) => entry.id === followerId)
  if (!execution || isCriticType(execution.typeId)) return { status: 'omit' }
  if (criticForTarget(plan, execution) && acceptedChecksumFor(records, execution.id) !== finish.sha256) {
    return { status: 'omit' }
  }
  const successors = dataSuccessorIds(plan, followerId)
  if (successors.length === 0) {
    const entry = exportManifestEntry(execution, finish.sha256, blobs, bibleSha256)
    if (!entry) return { status: 'unresolved' }
    return { status: 'entries', entries: [entry] }
  }
  return walkFollowers(plan, records, blobs, bibleSha256, statuses, successors, finish.sha256)
}

function terminalJoin(
  plan: ExecutionPlan,
  records: readonly RecordEntry[],
  blobs: BlobStore,
  bibleSha256: string | null,
  statuses: ReadonlyMap<string, ExecutionStatus>,
  rootId: string,
  acceptedSha: string,
): LineageWalk | null {
  const incoming = inboundSourceIds(plan, rootId)
  if (incoming.length <= 1) return null
  const status = statuses.get(rootId) ?? 'idle'
  if (unresolvedActivity.has(status)) return { status: 'unresolved' }
  const finish = latestFinish(records, rootId)
  if (!finish?.sha256) {
    if (status === 'completed' || status === 'cached') return { status: 'unresolved' }
    return { status: 'omit' }
  }
  if (finish.inputSha256s === undefined) return { status: 'unresolved' }
  const expected: string[] = []
  for (const sourceId of incoming) {
    const traced = tracedChecksum(plan, records, statuses, sourceId)
    if (traced === 'unresolved') return { status: 'unresolved' }
    if (traced === 'omit') return { status: 'omit' }
    expected.push(traced)
  }
  if (!sameChecksums(finish.inputSha256s, expected)) return inputMismatch(records, expected, finish.inputSha256s)
  if (finish.sha256 !== acceptedSha) return { status: 'omit' }
  const execution = plan.executions.find((entry) => entry.id === rootId)
  if (!execution || isCriticType(execution.typeId)) return { status: 'omit' }
  const entry = exportManifestEntry(execution, acceptedSha, blobs, bibleSha256)
  if (!entry) return { status: 'unresolved' }
  return { status: 'entries', entries: [entry] }
}

function acceptedChecksumFor(records: readonly RecordEntry[], executionId: string): string | null {
  let hash: string | null = null
  for (const record of records) {
    if (record.kind !== 'gate-decision' || record.action !== 'accept' || record.executionId !== executionId) continue
    const sha256 = record.sha256s.length === 1 ? record.sha256s[0] : undefined
    if (!sha256 || latestGateDecision(records, sha256) !== 'accept') continue
    hash = sha256
  }
  return hash
}

function tracedChecksum(
  plan: ExecutionPlan,
  records: readonly RecordEntry[],
  statuses: ReadonlyMap<string, ExecutionStatus>,
  executionId: string,
): string | 'omit' | 'unresolved' {
  const status = statuses.get(executionId) ?? 'idle'
  if (unresolvedActivity.has(status)) return 'unresolved'
  const execution = plan.executions.find((entry) => entry.id === executionId)
  if (!execution || isCriticType(execution.typeId)) return 'omit'
  const ownAccept = acceptedChecksumFor(records, executionId)
  if (ownAccept) return ownAccept
  if (criticForTarget(plan, execution)) return 'omit'
  const finish = latestFinish(records, executionId)
  if (!finish?.sha256) return 'omit'
  const incoming = inboundSourceIds(plan, executionId)
  if (incoming.length === 0) {
    return latestGateDecision(records, finish.sha256) === 'accept' ? finish.sha256 : 'omit'
  }
  if (finish.inputSha256s === undefined) return 'unresolved'
  const expected: string[] = []
  for (const sourceId of incoming) {
    const traced = tracedChecksum(plan, records, statuses, sourceId)
    if (traced === 'unresolved' || traced === 'omit') return traced
    expected.push(traced)
  }
  if (!sameChecksums(finish.inputSha256s, expected)) {
    return inputMismatch(records, expected, finish.inputSha256s).status === 'omit' ? 'omit' : 'unresolved'
  }
  return finish.sha256
}

function inputMismatch(
  records: readonly RecordEntry[],
  expected: readonly string[],
  recorded: readonly string[],
): LineageWalk {
  if (recorded.length === 0) return { status: 'unresolved' }
  let foreign = false
  let ineligible = false
  const count = Math.max(expected.length, recorded.length)
  for (let index = 0; index < count; index += 1) {
    const actual = recorded[index]
    if (actual !== undefined && actual === expected[index]) continue
    if (actual === undefined) {
      ineligible = true
      continue
    }
    const decision = latestGateDecision(records, actual)
    if (decision === 'accept') foreign = true
    else ineligible = true
  }
  if (ineligible) return { status: 'omit' }
  if (foreign) return { status: 'unresolved' }
  return { status: 'unresolved' }
}

function sameChecksums(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item, index) => item === right[index])
}

function latestFinish(
  records: readonly RecordEntry[],
  executionId: string,
): { sha256: string | null; inputSha256s: string[] | undefined } | null {
  let seen = false
  let sha256: string | null = null
  let inputSha256s: string[] | undefined
  for (const record of records) {
    if (
      (record.kind !== 'node-finished' && record.kind !== 'cache-hit') ||
      record.executionId !== executionId
    ) {
      continue
    }
    seen = true
    const candidate = record.sha256s.length === 1 ? record.sha256s[0] : undefined
    sha256 = candidate !== undefined && /^[0-9a-f]{64}$/.test(candidate) ? candidate : null
    inputSha256s = record.inputSha256s
  }
  return seen ? { sha256, inputSha256s } : null
}

function hasAcceptLatestChecksum(records: readonly RecordEntry[]): boolean {
  const hashes = new Set<string>()
  for (const record of records) {
    if (record.kind !== 'gate-decision') continue
    for (const sha256 of record.sha256s) hashes.add(sha256)
  }
  for (const sha256 of hashes) {
    if (latestGateDecision(records, sha256) === 'accept') return true
  }
  return false
}

function exportManifestEntry(
  execution: ExecutionPlan['executions'][number],
  sha256: string,
  blobs: BlobStore,
  bibleSha256: string | null,
): ExportManifestEntry | null {
  let read: { bytes: Buffer; mediaType: string }
  try {
    read = blobs.read(sha256)
  } catch {
    return null
  }
  const mediaType = mediaTypeFromBytes(read.bytes)
  if (!mediaType) return null
  const canonChecked = bibleSha256 === null ? 'no' : 'yes'
  if (mediaType === textMediaType) {
    const kind = execution.config.kind
    if (!isTextKind(kind)) return null
    return {
      sha256,
      mediaType: textMediaType,
      nodeType: execution.typeId,
      meta: {
        ...execution.meta,
        kind,
        canonChecked,
      },
    }
  }
  if (mediaType === pngMediaType) {
    const meta: Record<string, string> = { ...execution.meta, canonChecked }
    const kind = execution.config.kind
    if (typeof kind === 'string') meta.kind = kind
    return {
      sha256,
      mediaType: pngMediaType,
      nodeType: execution.typeId,
      meta,
    }
  }
  return null
}

function recoveredOutput(
  execution: ExecutionPlan['executions'][number],
  records: readonly RecordEntry[],
  blobs: BlobStore,
  bibleSha256: string | null,
): ArtifactRef | null {
  const hash = latestFinishedHash(records, execution.id)
  if (!hash) return null
  let read: { bytes: Buffer; mediaType: string }
  try {
    read = blobs.read(hash)
  } catch {
    return null
  }
  const canonChecked = bibleSha256 === null ? 'no' : 'yes'
  if ((execution.typeId === 'game.icon' || execution.typeId === 'game.portrait') && read.mediaType === pngMediaType) {
    const parsed = artifactRefSchema.safeParse({
      sha256: hash,
      mediaType: pngMediaType,
      byteLength: read.bytes.length,
      meta: {
        ...execution.meta,
        canonChecked,
      },
    })
    return parsed.success ? parsed.data : null
  }
  if (read.mediaType !== textMediaType) return null
  const kind = execution.config.kind
  if (!isTextKind(kind)) return null
  const parsed = artifactRefSchema.safeParse({
    sha256: hash,
    mediaType: textMediaType,
    byteLength: read.bytes.length,
    meta: {
      ...execution.meta,
      kind,
      canonChecked,
    },
  })
  return parsed.success ? parsed.data : null
}

function latestFinishedHash(records: readonly RecordEntry[], executionId: string): string | null {
  let hash: string | null = null
  for (const record of records) {
    if (
      (record.kind !== 'node-finished' && record.kind !== 'cache-hit') ||
      record.executionId !== executionId
    ) {
      continue
    }
    const candidate = record.sha256s.length === 1 ? record.sha256s[0] : undefined
    hash = candidate !== undefined && /^[0-9a-f]{64}$/.test(candidate) ? candidate : null
  }
  return hash
}

function hasPassForChecksum(records: readonly RecordEntry[], sha256: string): boolean {
  return records.some(
    (record) =>
      record.kind === 'checklist-result' &&
      record.sha256s.includes(sha256) &&
      Array.isArray(record.rows) &&
      record.rows.every((row) => row.result === 'met'),
  )
}

function latestGateDecision(
  records: readonly RecordEntry[],
  sha256: string,
): 'accept' | 'reject' | null {
  let action: 'accept' | 'reject' | null = null
  for (const record of records) {
    if (record.kind !== 'gate-decision' || !record.sha256s.includes(sha256)) continue
    if (record.action === 'accept' || record.action === 'reject') action = record.action
  }
  return action
}

function lacksCompletedInput(
  executionId: string,
  plan: ExecutionPlan,
  registry: Registry,
  statuses: ReadonlyMap<string, ExecutionStatus>,
  outputs: ReadonlyMap<string, ArtifactRef>,
): boolean {
  const execution = plan.executions.find((item) => item.id === executionId)
  if (!execution) return false
  const type = registry.list().find((entry) => entry.typeId === execution.typeId)
  const ports = (type?.ports ?? []).filter((port) => port.direction === 'in')
  for (const port of ports) {
    const edge = plan.edges.find((item) => item.target === execution.id && item.targetPort === port.id)
    if (!edge) continue
    const sourceStatus = statuses.get(edge.source)
    if ((sourceStatus === 'completed' || sourceStatus === 'cached') && !outputs.has(edge.source)) {
      return true
    }
  }
  return false
}

function isTextKind(value: unknown): value is (typeof textKinds)[number] {
  return textKinds.some((kind) => kind === value)
}

function storedSnapshot(value: unknown): {
  plan: ExecutionPlan
  bibleVersionId: string | null
  exemplarSha256s: string[]
  routes: TierRoute[]
} | null {
  if (!isPlainObject(value) || !isPlainObject(value.plan)) return null
  const plan = value.plan
  if (!Array.isArray(plan.executions) || !Array.isArray(plan.edges)) return null
  if (value.bibleVersionId !== null && typeof value.bibleVersionId !== 'string') return null
  if (!Array.isArray(value.exemplarSha256s) || !value.exemplarSha256s.every((item) => typeof item === 'string')) {
    return null
  }
  if (!Array.isArray(value.routes)) return null
  return {
    plan: plan as ExecutionPlan,
    bibleVersionId: value.bibleVersionId as string | null,
    exemplarSha256s: value.exemplarSha256s as string[],
    routes: value.routes as TierRoute[],
  }
}

function createLimiter(limit: number): <T>(fn: () => Promise<T>) => Promise<T> {
  let available = Math.max(1, limit)
  const waiters: (() => void)[] = []
  return async (fn) => {
    if (available <= 0) {
      await new Promise<void>((resolve) => waiters.push(resolve))
    } else {
      available -= 1
    }
    try {
      return await fn()
    } finally {
      const next = waiters.shift()
      if (next) next()
      else available += 1
    }
  }
}

function gatewayRoute(route: TierRoute | null): TextRoute {
  if (!route) return null
  if (route.mode === 'openrouter') {
    if (route.tier === 'image') {
      return {
        mode: 'openrouter',
        model: route.target,
        imageEndpoint: route.imageEndpoint === 'chat' ? 'chat' : 'images',
      }
    }
    return { mode: 'openrouter', model: route.target }
  }
  const model = route.model?.trim() ? route.model.trim() : 'local'
  if (route.tier === 'image' && route.imageEndpoint === 'comfy') {
    return { mode: 'local', baseUrl: route.target, model: route.model?.trim() || '', imageEndpoint: 'comfy' }
  }
  return { mode: 'local', baseUrl: route.target, model }
}

function cacheBinding(route: TierRoute | null): CacheBinding | '' {
  if (!route) return ''
  if (route.tier !== 'image') return { tier: route.tier, mode: route.mode, target: route.target }
  if (route.mode === 'local' && route.imageEndpoint === 'comfy') {
    return {
      tier: route.tier,
      mode: route.mode,
      target: route.target,
      imageEndpoint: 'comfy',
      model: route.model?.trim() || '',
    }
  }
  return {
    tier: route.tier,
    mode: route.mode,
    target: route.target,
    imageEndpoint: route.imageEndpoint === 'chat' ? 'chat' : 'images',
  }
}

function schedulerStatuses(
  statuses: ReadonlyMap<string, ExecutionStatus>,
): Map<string, ExecutionStatus> {
  const mapped = new Map<string, ExecutionStatus>()
  for (const [id, status] of statuses) {
    mapped.set(id, status === 'cached' ? 'completed' : status)
  }
  return mapped
}

const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(entry).href) {
  start().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'The runner could not start.')
    process.exit(1)
  })
}
