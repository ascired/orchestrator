import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pngMediaType, textMediaType } from '@orchestrator/contracts'

export type ExportManifestEntry = {
  sha256: string
  mediaType: string
  nodeType: string
  meta: Record<string, string>
}

export type ExportBlobRead = (sha256: string) => { bytes: Buffer; mediaType: string }

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex')

export function mediaTypeFromBytes(bytes: Buffer): typeof textMediaType | typeof pngMediaType | null {
  if (bytes.length >= pngSignature.length && bytes.subarray(0, pngSignature.length).equals(pngSignature)) {
    return pngMediaType
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return textMediaType
  } catch {
    return null
  }
}

function hashFileName(sha256: string, mediaType: string): string {
  return `${sha256}${mediaType === pngMediaType ? '.png' : '.txt'}`
}

export function mergeAcceptedExport(
  directory: string,
  entries: readonly ExportManifestEntry[],
  readBlob: ExportBlobRead,
): void {
  const attemptTemps: string[] = []
  try {
    mkdirSync(directory, { recursive: true })
    const written = new Set<string>()
    for (const entry of entries) {
      if (written.has(entry.sha256)) continue
      written.add(entry.sha256)
      const finalName = join(directory, hashFileName(entry.sha256, entry.mediaType))
      if (existsSync(finalName)) continue
      const { bytes } = readBlob(entry.sha256)
      const mediaType = mediaTypeFromBytes(bytes)
      if (!mediaType || mediaType !== entry.mediaType) throw new Error('media mismatch')
      if (digestOf(bytes) !== entry.sha256) throw new Error('checksum mismatch')
      const tempName = `${finalName}.tmp`
      writeFileSync(tempName, bytes)
      attemptTemps.push(tempName)
      renameSync(tempName, finalName)
      attemptTemps.pop()
    }
    const manifestPath = join(directory, 'manifest.json')
    const manifestTemp = `${manifestPath}.tmp`
    writeFileSync(manifestTemp, `${JSON.stringify(entries)}\n`, 'utf8')
    attemptTemps.push(manifestTemp)
    renameSync(manifestTemp, manifestPath)
    attemptTemps.pop()
  } catch {
    for (const temp of attemptTemps) {
      try {
        if (existsSync(temp)) unlinkSync(temp)
      } catch {
        // leave prior published files untouched
      }
    }
    throw new Error('export failed')
  }
}

function digestOf(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}