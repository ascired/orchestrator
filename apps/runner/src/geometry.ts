import { pngMediaType } from '@orchestrator/contracts'

const palettePattern = /^#[0-9a-fA-F]{6}$/
const paletteLimit = 12
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex')

const knownKeys = [
  'remove-background',
  'crop',
  'resize',
  'center',
  'pixel-fit',
  'palette',
  'pixel-grid',
  'atlas',
] as const

export type GeometryOp =
  | { op: 'remove-background' }
  | { op: 'crop'; x: number; y: number; width: number; height: number }
  | { op: 'center'; width: number; height: number }
  | { op: 'resize'; width: number; height: number }
  | { op: 'pixel-fit'; logicalSize: number; finalSize: number }
  | { op: 'palette'; colors: string[] }
  | { op: 'pixel-grid'; cellSize: number }
  | { op: 'atlas'; columns: number; cellWidth: number; cellHeight: number }

export type GeometryBlobRead = {
  bytes: Buffer
  mediaType: string
}

export type GeometryBlobWrite = {
  sha256: string
  byteLength: number
}

export function resolveGeometryOps(config: Record<string, unknown>): GeometryOp[] {
  for (const key of Object.keys(config)) {
    if (!knownKeys.includes(key as (typeof knownKeys)[number])) {
      throw new Error(`Unknown geometry setting: ${key}`)
    }
  }

  const ops: GeometryOp[] = []

  if (Object.hasOwn(config, 'remove-background')) {
    const value = config['remove-background']
    if (typeof value !== 'boolean') throw new Error('remove-background must be a boolean.')
    if (value) ops.push({ op: 'remove-background' })
  }

  if (Object.hasOwn(config, 'crop')) {
    const value = config.crop
    if (!isRecord(value)) throw new Error('crop must be an object.')
    assertExactKeys(value, ['x', 'y', 'width', 'height'], 'crop')
    ops.push({
      op: 'crop',
      x: requireInteger(value.x, 'crop.x'),
      y: requireInteger(value.y, 'crop.y'),
      width: requireInteger(value.width, 'crop.width'),
      height: requireInteger(value.height, 'crop.height'),
    })
  }

  if (Object.hasOwn(config, 'resize')) {
    const value = config.resize
    if (!isRecord(value)) throw new Error('resize must be an object.')
    assertExactKeys(value, ['width', 'height'], 'resize')
    ops.push({
      op: 'resize',
      width: requireInteger(value.width, 'resize.width'),
      height: requireInteger(value.height, 'resize.height'),
    })
  }

  if (Object.hasOwn(config, 'center')) {
    const value = config.center
    if (!isRecord(value)) throw new Error('center must be an object.')
    assertExactKeys(value, ['width', 'height'], 'center')
    ops.push({
      op: 'center',
      width: requireInteger(value.width, 'center.width'),
      height: requireInteger(value.height, 'center.height'),
    })
  }

  if (Object.hasOwn(config, 'pixel-fit')) {
    const value = config['pixel-fit']
    if (!isRecord(value)) throw new Error('pixel-fit must be an object.')
    assertExactKeys(value, ['logicalSize', 'finalSize'], 'pixel-fit')
    ops.push({
      op: 'pixel-fit',
      logicalSize: requireInteger(value.logicalSize, 'pixel-fit.logicalSize'),
      finalSize: requireInteger(value.finalSize, 'pixel-fit.finalSize'),
    })
  }

  if (Object.hasOwn(config, 'palette')) {
    const value = config.palette
    if (!Array.isArray(value)) throw new Error('palette must be an array.')
    if (value.length > paletteLimit) throw new Error('palette accepts at most 12 colors.')
    const colors: string[] = []
    for (const color of value) {
      if (typeof color !== 'string' || !palettePattern.test(color)) {
        throw new Error('palette colors must be # plus six hex digits.')
      }
      colors.push(color)
    }
    ops.push({ op: 'palette', colors })
  }

  if (Object.hasOwn(config, 'pixel-grid')) {
    const value = config['pixel-grid']
    if (!isRecord(value)) throw new Error('pixel-grid must be an object.')
    assertExactKeys(value, ['cellSize'], 'pixel-grid')
    ops.push({
      op: 'pixel-grid',
      cellSize: requireInteger(value.cellSize, 'pixel-grid.cellSize'),
    })
  }

  if (Object.hasOwn(config, 'atlas')) {
    const value = config.atlas
    if (!isRecord(value)) throw new Error('atlas must be an object.')
    assertExactKeys(value, ['columns', 'cellWidth', 'cellHeight'], 'atlas')
    ops.push({
      op: 'atlas',
      columns: requireInteger(value.columns, 'atlas.columns'),
      cellWidth: requireInteger(value.cellWidth, 'atlas.cellWidth'),
      cellHeight: requireInteger(value.cellHeight, 'atlas.cellHeight'),
    })
  }

  return ops
}

export async function runGeometry(input: {
  config: Record<string, unknown>
  inputRef: string
  inputRefs?: readonly string[]
  readBytes: (sha256: string) => GeometryBlobRead
  writeBytes: (bytes: Uint8Array) => GeometryBlobWrite
  baseUrl: string
  fetchImpl: typeof fetch
}): Promise<string> {
  const ops = resolveGeometryOps(input.config)
  const refs = input.inputRefs && input.inputRefs.length > 0 ? input.inputRefs : [input.inputRef]
  if (ops.length === 0) {
    if (refs.length !== 1) throw new Error('The geometry input is missing.')
    return refs[0] ?? input.inputRef
  }

  const baseUrl = input.baseUrl.trim().replace(/\/$/, '')
  if (baseUrl === '') throw new Error('The worker base URL is missing.')

  const body = new FormData()
  for (const ref of refs) {
    const source = input.readBytes(ref)
    body.append('source', new Blob([Uint8Array.from(source.bytes)]), 'source.png')
  }
  body.append('ops', JSON.stringify(ops))

  let response: Response
  try {
    response = await input.fetchImpl(`${baseUrl}/run`, { method: 'POST', body })
  } catch {
    throw new Error('The geometry worker request failed.')
  }

  if (!response.ok) throw new Error('The geometry worker request failed.')

  const contentType = response.headers.get('content-type') ?? ''
  const mediaType = contentType.split(';', 1)[0]?.trim().toLowerCase() ?? ''
  if (mediaType !== pngMediaType) throw new Error('The geometry worker did not return a PNG.')

  const bytes = new Uint8Array(await response.arrayBuffer())
  if (!isPng(bytes)) throw new Error('The geometry worker did not return a PNG.')

  const stored = input.writeBytes(bytes)
  return stored.sha256
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertExactKeys(value: Record<string, unknown>, keys: readonly string[], label: string): void {
  const actual = Object.keys(value).sort()
  const expected = [...keys].sort()
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw new Error(`${label} has invalid fields.`)
  }
}

function requireInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new Error(`${label} must be an integer.`)
  }
  return value
}

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < pngSignature.length) return false
  for (let index = 0; index < pngSignature.length; index += 1) {
    if (bytes[index] !== pngSignature[index]) return false
  }
  return true
}
