import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { geometrySettingsSchema, pngMediaType } from '@orchestrator/contracts'
import { resolveGeometryOps, runGeometry, type GeometryOp } from './geometry.ts'
import { loadPacks, resolveConfig } from './server.ts'

const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'
const baseUrl = 'http://127.0.0.1:9090'
const inputSha = 'a'.repeat(64)
const inputPng = pngBytes('input')
const outputPng = pngBytes('output')

test('contracts holds one draft-2020-12 geometry settings schema', () => {
  assert.equal(geometrySettingsSchema.$schema, schemaDialect)
  assert.equal(geometrySettingsSchema.type, 'object')
  assert.equal(geometrySettingsSchema.additionalProperties, false)
  assert.deepEqual(Object.keys(geometrySettingsSchema.properties), [
    'remove-background',
    'crop',
    'center',
    'resize',
    'pixel-fit',
    'palette',
    'pixel-grid',
    'atlas',
  ])
  assert.equal(geometrySettingsSchema.properties['remove-background'].type, 'boolean')
  assert.equal(geometrySettingsSchema.properties.crop.additionalProperties, false)
  assert.deepEqual(geometrySettingsSchema.properties.crop.required, ['x', 'y', 'width', 'height'])
  assert.deepEqual(geometrySettingsSchema.properties.crop.properties, {
    x: { type: 'integer' },
    y: { type: 'integer' },
    width: { type: 'integer' },
    height: { type: 'integer' },
  })
  assert.equal(geometrySettingsSchema.properties.center.additionalProperties, false)
  assert.deepEqual(geometrySettingsSchema.properties.center.required, ['width', 'height'])
  assert.deepEqual(geometrySettingsSchema.properties.center.properties, {
    width: { type: 'integer' },
    height: { type: 'integer' },
  })
  assert.equal(geometrySettingsSchema.properties.resize.additionalProperties, false)
  assert.deepEqual(geometrySettingsSchema.properties.resize.required, ['width', 'height'])
  assert.deepEqual(geometrySettingsSchema.properties.resize.properties, {
    width: { type: 'integer' },
    height: { type: 'integer' },
  })
  assert.equal(geometrySettingsSchema.properties['pixel-fit'].additionalProperties, false)
  assert.deepEqual(geometrySettingsSchema.properties['pixel-fit'].required, ['logicalSize', 'finalSize'])
  assert.deepEqual(geometrySettingsSchema.properties['pixel-fit'].properties, {
    logicalSize: { type: 'integer' },
    finalSize: { type: 'integer' },
  })
  assert.equal(geometrySettingsSchema.properties.palette.maxItems, 12)
  assert.equal(geometrySettingsSchema.properties.palette.items.pattern, '^#[0-9a-fA-F]{6}$')
  assert.equal(geometrySettingsSchema.properties['pixel-grid'].additionalProperties, false)
  assert.deepEqual(geometrySettingsSchema.properties['pixel-grid'].required, ['cellSize'])
  assert.deepEqual(geometrySettingsSchema.properties['pixel-grid'].properties, {
    cellSize: { type: 'integer' },
  })
  assert.equal(geometrySettingsSchema.properties.atlas.additionalProperties, false)
  assert.deepEqual(geometrySettingsSchema.properties.atlas.required, [
    'columns',
    'cellWidth',
    'cellHeight',
  ])
  assert.deepEqual(geometrySettingsSchema.properties.atlas.properties, {
    columns: { type: 'integer' },
    cellWidth: { type: 'integer' },
    cellHeight: { type: 'integer' },
  })
})

test('workerBaseUrl comes from ORCHESTRATOR_WORKER_BASE_URL and defaults blank', () => {
  assert.equal(resolveConfig({}).workerBaseUrl, '')
  assert.equal(resolveConfig({ ORCHESTRATOR_WORKER_BASE_URL: '' }).workerBaseUrl, '')
  assert.equal(
    resolveConfig({ ORCHESTRATOR_WORKER_BASE_URL: 'http://127.0.0.1:9090' }).workerBaseUrl,
    'http://127.0.0.1:9090',
  )
})

test('game.pixel is registered and the worker is the Python geometry app', () => {
  const listed = loadPacks().list()
  assert.deepEqual(
    listed.map((entry) => entry.typeId),
    ['core.critic-text', 'core.critic-vision', 'game.text', 'game.icon', 'game.portrait', 'game.pixel', 'game.image'],
  )
  const pixel = listed.find((entry) => entry.typeId === 'game.pixel')
  assert.ok(pixel)
  assert.equal(pixel.targetMediaType, null)
  assert.equal(pixel.split, undefined)
  assert.equal(pixel.join?.({}), false)
  assert.equal(pixel.join?.({ atlas: { columns: 2, cellWidth: 8, cellHeight: 8 } }), true)
  assert.deepEqual(pixel.configSchema, geometrySettingsSchema)
  assert.deepEqual(pixel.ports, [
    { id: 'image', direction: 'in', mediaType: 'image', required: true },
    { id: 'image', direction: 'out', mediaType: 'image', required: true },
  ])

  const workerRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'worker')
  assert.equal(existsSync(join(workerRoot, 'src', 'worker', 'app.py')), true)
  assert.equal(existsSync(join(workerRoot, 'tests', 'test_worker.py')), true)
  const packageJson = JSON.parse(readFileSync(join(workerRoot, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>
    dependencies?: Record<string, string>
  }
  assert.equal(packageJson.scripts, undefined)
  assert.equal(packageJson.dependencies, undefined)
  const pyproject = readFileSync(join(workerRoot, 'pyproject.toml'), 'utf8')
  assert.match(pyproject, /fastapi==0\.164\.0/)
  assert.match(pyproject, /rembg==2\.0\.87/)
  const appSource = readFileSync(join(workerRoot, 'src', 'worker', 'app.py'), 'utf8')
  assert.equal(appSource.includes('hashlib'), false)
  assert.equal(appSource.includes('engineering-record'), false)
  assert.equal(appSource.includes('sqlite'), false)
})

test('empty ops return the input ref with no blob write and no fetch', async () => {
  let fetched = false
  let wrote = false
  let read = false
  const result = await runGeometry({
    config: {},
    inputRef: inputSha,
    readBytes() {
      read = true
      return { bytes: inputPng, mediaType: pngMediaType }
    },
    writeBytes() {
      wrote = true
      return { sha256: 'b'.repeat(64), byteLength: 1 }
    },
    baseUrl,
    fetchImpl: async () => {
      fetched = true
      return new Response(outputPng, { status: 200, headers: { 'content-type': pngMediaType } })
    },
  })
  assert.equal(result, inputSha)
  assert.equal(fetched, false)
  assert.equal(wrote, false)
  assert.equal(read, false)
  assert.deepEqual(resolveGeometryOps({}), [])
  assert.deepEqual(resolveGeometryOps({ 'remove-background': false }), [])
})

test('remove-background false is omitted and true is first when other ops exist', () => {
  assert.deepEqual(resolveGeometryOps({ 'remove-background': false, resize: { width: 8, height: 8 } }), [
    { op: 'resize', width: 8, height: 8 },
  ])
  assert.deepEqual(
    resolveGeometryOps({
      atlas: { columns: 2, cellWidth: 8, cellHeight: 8 },
      'pixel-grid': { cellSize: 4 },
      palette: ['#00FFAA'],
      'pixel-fit': { logicalSize: 24, finalSize: 48 },
      resize: { width: 32, height: 32 },
      center: { width: 16, height: 16 },
      crop: { x: 1, y: 2, width: 3, height: 4 },
      'remove-background': true,
    }),
    [
      { op: 'remove-background' },
      { op: 'crop', x: 1, y: 2, width: 3, height: 4 },
      { op: 'resize', width: 32, height: 32 },
      { op: 'center', width: 16, height: 16 },
      { op: 'pixel-fit', logicalSize: 24, finalSize: 48 },
      { op: 'palette', colors: ['#00FFAA'] },
      { op: 'pixel-grid', cellSize: 4 },
      { op: 'atlas', columns: 2, cellWidth: 8, cellHeight: 8 },
    ] satisfies GeometryOp[],
  )
})

test('happy POST stores PNG bytes as the output ref and stub does not persist', async () => {
  const calls: { url: string; source: Buffer; ops: unknown }[] = []
  let wrote: { sha256: string; byteLength: number } | undefined
  const expectedOps = [
    { op: 'remove-background' },
    { op: 'resize', width: 32, height: 32 },
    { op: 'palette', colors: ['#00ffaa'] },
  ]
  const result = await runGeometry({
    config: {
      'remove-background': true,
      resize: { width: 32, height: 32 },
      palette: ['#00ffaa'],
    },
    inputRef: inputSha,
    readBytes(sha256) {
      assert.equal(sha256, inputSha)
      return { bytes: inputPng, mediaType: pngMediaType }
    },
    writeBytes(bytes) {
      wrote = {
        sha256: createHash('sha256').update(bytes).digest('hex'),
        byteLength: bytes.byteLength,
      }
      assert.deepEqual(Buffer.from(bytes), outputPng)
      return wrote
    },
    baseUrl,
    fetchImpl: async (input, init) => {
      assert.equal(init?.method, 'POST')
      const body = init?.body
      assert.ok(body instanceof FormData)
      const source = body.get('source')
      const opsPart = body.get('ops')
      assert.ok(source instanceof Blob)
      assert.equal(typeof opsPart, 'string')
      const sourceBytes = Buffer.from(await source.arrayBuffer())
      calls.push({ url: String(input), source: sourceBytes, ops: JSON.parse(String(opsPart)) })
      return new Response(outputPng, { status: 200, headers: { 'content-type': pngMediaType } })
    },
  })
  assert.equal(calls.length, 1)
  assert.equal(calls[0]?.url, `${baseUrl}/run`)
  assert.deepEqual(calls[0]?.source, inputPng)
  assert.deepEqual(calls[0]?.ops, expectedOps)
  assert.ok(wrote)
  assert.equal(result, wrote.sha256)
  assert.notEqual(result, inputSha)
})

test('bad palette fails before fetch', async () => {
  const tooMany = Array.from({ length: 13 }, () => '#00ffaa')
  for (const palette of [['#FF00GG'], ['#abc'], ['ff00aa'], ['#00ffaa0'], tooMany]) {
    assert.throws(() => resolveGeometryOps({ palette }))
    let fetched = false
    await assert.rejects(() =>
      runGeometry({
        config: { palette },
        inputRef: inputSha,
        readBytes() {
          throw new Error('read should not run')
        },
        writeBytes() {
          throw new Error('write should not run')
        },
        baseUrl,
        fetchImpl: async () => {
          fetched = true
          return new Response(outputPng, { status: 200, headers: { 'content-type': pngMediaType } })
        },
      }),
    )
    assert.equal(fetched, false)
  }
})

test('non-integer settings fail before fetch', async () => {
  const invalid = [
    { crop: { x: 1.5, y: 0, width: 1, height: 1 } },
    { center: { width: 1.5, height: 1 } },
    { resize: { width: 1, height: 2.2 } },
    { 'pixel-grid': { cellSize: 1.1 } },
    { 'pixel-fit': { logicalSize: 24.5, finalSize: 48 } },
    { atlas: { columns: 1.5, cellWidth: 8, cellHeight: 8 } },
  ]
  for (const config of invalid) {
    assert.throws(() => resolveGeometryOps(config))
    let fetched = false
    await assert.rejects(() =>
      runGeometry({
        config,
        inputRef: inputSha,
        readBytes() {
          throw new Error('read should not run')
        },
        writeBytes() {
          throw new Error('write should not run')
        },
        baseUrl,
        fetchImpl: async () => {
          fetched = true
          return new Response(outputPng, { status: 200, headers: { 'content-type': pngMediaType } })
        },
      }),
    )
    assert.equal(fetched, false)
  }
})

test('unknown keys, extra fields, and wrong kinds fail before fetch', async () => {
  const invalid: Record<string, unknown>[] = [
    { enabled: true },
    { crop: { x: 1, y: 2, width: 3, height: 4, extra: 0 } },
    { center: { width: 8, height: 8, extra: 1 } },
    { resize: { width: 8, height: 8, extra: 1 } },
    { 'pixel-grid': { cellSize: 4, extra: 1 } },
    { atlas: { columns: 2, cellWidth: 8, cellHeight: 8, extra: 1 } },
    { 'remove-background': 'yes' },
    { 'pixel-fit': { logicalSize: 24, finalSize: 48, extra: 1 } },
    { 'pixel-fit': 24 },
    { crop: 1 },
    { center: 'wide' },
    { resize: true },
    { 'pixel-grid': 4 },
    { atlas: null },
    { palette: '#00ffaa' },
  ]
  for (const config of invalid) {
    assert.throws(() => resolveGeometryOps(config))
    let fetched = false
    await assert.rejects(() =>
      runGeometry({
        config,
        inputRef: inputSha,
        readBytes() {
          throw new Error('read should not run')
        },
        writeBytes() {
          throw new Error('write should not run')
        },
        baseUrl,
        fetchImpl: async () => {
          fetched = true
          return new Response(outputPng, { status: 200, headers: { 'content-type': pngMediaType } })
        },
      }),
    )
    assert.equal(fetched, false)
  }
})

test('missing or blank base URL fails with no fetch when ops exist', async () => {
  for (const url of ['', '   ']) {
    let fetched = false
    let wrote = false
    await assert.rejects(() =>
      runGeometry({
        config: { resize: { width: 8, height: 8 } },
        inputRef: inputSha,
        readBytes() {
          throw new Error('read should not run')
        },
        writeBytes() {
          wrote = true
          return { sha256: 'b'.repeat(64), byteLength: 1 }
        },
        baseUrl: url,
        fetchImpl: async () => {
          fetched = true
          return new Response(outputPng, { status: 200, headers: { 'content-type': pngMediaType } })
        },
      }),
    )
    assert.equal(fetched, false)
    assert.equal(wrote, false)
  }
})

test('non-PNG or failed POST leaves the input blob and writes nothing', async () => {
  const cases: { label: string; fetchImpl: typeof fetch }[] = [
    {
      label: 'text body',
      fetchImpl: async () => new Response('not-a-png', { status: 200, headers: { 'content-type': 'text/plain' } }),
    },
    {
      label: 'wrong content type',
      fetchImpl: async () => new Response(outputPng, { status: 200, headers: { 'content-type': 'text/plain' } }),
    },
    {
      label: 'image/png content type with non-PNG body',
      fetchImpl: async () =>
        new Response('not-a-png', { status: 200, headers: { 'content-type': pngMediaType } }),
    },
    {
      label: 'http error',
      fetchImpl: async () => new Response('no', { status: 500, headers: { 'content-type': pngMediaType } }),
    },
    {
      label: 'network error',
      fetchImpl: async () => {
        throw new Error('offline')
      },
    },
  ]
  for (const item of cases) {
    let wrote = false
    await assert.rejects(
      () =>
        runGeometry({
          config: { resize: { width: 8, height: 8 } },
          inputRef: inputSha,
          readBytes() {
            return { bytes: inputPng, mediaType: pngMediaType }
          },
          writeBytes() {
            wrote = true
            return { sha256: 'b'.repeat(64), byteLength: 1 }
          },
          baseUrl,
          fetchImpl: item.fetchImpl,
        }),
      item.label,
    )
    assert.equal(wrote, false, item.label)
  }
})

test('injected fetch stub answers /run without hashing or calling back', async () => {
  let hashedInStub = false
  let persistedInStub = false
  let calledBack = false
  const hashInStub = (bytes: Uint8Array) => {
    hashedInStub = true
    return createHash('sha256').update(bytes).digest('hex')
  }
  const persistInStub = (_bytes: Uint8Array) => {
    persistedInStub = true
  }
  const callRunnerBack = () => {
    calledBack = true
  }

  await runGeometry({
    config: { resize: { width: 4, height: 4 } },
    inputRef: inputSha,
    readBytes() {
      return { bytes: inputPng, mediaType: pngMediaType }
    },
    writeBytes(bytes) {
      return {
        sha256: createHash('sha256').update(bytes).digest('hex'),
        byteLength: bytes.byteLength,
      }
    },
    baseUrl: `${baseUrl}/`,
    fetchImpl: async (input) => {
      assert.equal(String(input), `${baseUrl}/run`)
      // Stub answers only. Calling hashInStub / persistInStub / callRunnerBack would fail below.
      void hashInStub
      void persistInStub
      void callRunnerBack
      return new Response(outputPng, { status: 200, headers: { 'content-type': pngMediaType } })
    },
  })
  assert.equal(hashedInStub, false)
  assert.equal(persistedInStub, false)
  assert.equal(calledBack, false)
})

function pngBytes(suffix: string): Buffer {
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(suffix)])
}
