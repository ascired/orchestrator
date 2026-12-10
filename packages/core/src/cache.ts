import { createHash } from 'node:crypto'
import type { ArtifactRef, ChecklistRow } from '@orchestrator/contracts'

export type CacheBinding = {
  tier: string
  mode: 'local' | 'openrouter'
  target: string
  imageEndpoint?: 'images' | 'chat' | 'comfy'
  model?: string
}

export type CacheKeyMaterial = {
  typeId: string
  config: unknown
  inputSha256s: readonly string[]
  bibleVersionId: string
  exemplarSha256s: readonly string[]
  binding: CacheBinding | ''
}

export type CachedGeneratorValue = {
  kind: 'generator'
  refs: ArtifactRef[]
}

export type CachedCriticValue = {
  kind: 'critic'
  rows: ChecklistRow[]
}

export type CacheValue = CachedGeneratorValue | CachedCriticValue

export function cacheKey(material: CacheKeyMaterial): string {
  const binding = material.binding === '' ? '' : bindingSnapshot(material.binding)
  const payload = [
    material.typeId,
    canonicalize(material.config),
    [...material.inputSha256s],
    material.bibleVersionId,
    [...material.exemplarSha256s],
    binding,
  ]
  return createHash('sha256').update(Buffer.from(canonicalJson(payload), 'utf8')).digest('hex')
}

export function isCachedGeneratorValue(value: unknown): value is CachedGeneratorValue {
  if (!isPlainObject(value) || value.kind !== 'generator' || !Array.isArray(value.refs)) return false
  return value.refs.every((ref) => {
    if (!isPlainObject(ref)) return false
    if (typeof ref.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(ref.sha256)) return false
    if (typeof ref.mediaType !== 'string') return false
    if (typeof ref.byteLength !== 'number' || !Number.isInteger(ref.byteLength) || ref.byteLength < 0) {
      return false
    }
    return isPlainObject(ref.meta)
  })
}

export function isCachedCriticValue(value: unknown): value is CachedCriticValue {
  if (!isPlainObject(value) || value.kind !== 'critic' || !Array.isArray(value.rows)) return false
  return value.rows.every((row) => {
    if (!isPlainObject(row) || typeof row.itemId !== 'string') return false
    if (row.result !== 'met') return false
    return row.reason === null || typeof row.reason === 'string'
  })
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value))
}

function bindingSnapshot(binding: CacheBinding): {
  mode: CacheBinding['mode']
  target: string
  tier: string
  imageEndpoint?: 'images' | 'chat' | 'comfy'
  model?: string
} {
  const snapshot: {
    mode: CacheBinding['mode']
    target: string
    tier: string
    imageEndpoint?: 'images' | 'chat' | 'comfy'
    model?: string
  } = {
    mode: binding.mode,
    target: binding.target,
    tier: binding.tier,
  }
  if (binding.imageEndpoint !== undefined) snapshot.imageEndpoint = binding.imageEndpoint
  if (binding.imageEndpoint === 'comfy' && binding.model !== undefined) snapshot.model = binding.model
  return snapshot
}

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return value
  if (Array.isArray(value)) return value.map(canonicalize)
  if (isPlainObject(value)) {
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort()) {
      sorted[key] = canonicalize(value[key])
    }
    return sorted
  }
  return value
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
