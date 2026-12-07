import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { errorCodes, pngMediaType, textMediaType, type BibleVersion, type ExemplarRef } from '@orchestrator/contracts'
import Database from 'better-sqlite3'

type SqliteDatabase = InstanceType<typeof Database>

const cannotStore = 'That cannot be stored.'
const checksumMismatch = 'Checksum did not match.'
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex')

export class BlobStoreError extends Error {
  readonly code: typeof errorCodes.invalidBlob | typeof errorCodes.checksumMismatch

  constructor(code: typeof errorCodes.invalidBlob | typeof errorCodes.checksumMismatch, message: string) {
    super(message)
    this.name = 'BlobStoreError'
    this.code = code
  }
}

export type BlobStore = {
  storeBible(input: { label: string; text: string }): BibleVersion
  listBible(): BibleVersion[]
  bible(id: string): BibleVersion | null
  deleteBible(id: string): void
  storeExemplar(bytes: Uint8Array): ExemplarRef
  storeImage(bytes: Uint8Array): ExemplarRef
  listExemplars(): ExemplarRef[]
  exemplar(sha256: string): ExemplarRef | null
  writeText(text: string): { sha256: string; byteLength: number }
  writeBytes(bytes: Uint8Array): { sha256: string; byteLength: number }
  read(sha256: string): { bytes: Buffer; mediaType: string }
  delete(sha256: string): void
  removeExemplar(sha256: string): void
}

export function createBlobStore(db: SqliteDatabase, dataDir: string): BlobStore {
  db.exec(`CREATE TABLE IF NOT EXISTS bible_versions (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    sha256 TEXT NOT NULL
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS exemplars (
    sha256 TEXT PRIMARY KEY,
    media_type TEXT NOT NULL,
    byte_length INTEGER NOT NULL
  )`)

  const insertBible = db.prepare('INSERT INTO bible_versions (id, label, sha256) VALUES (?, ?, ?)')
  const listBibleRows = db.prepare('SELECT id, label, sha256 FROM bible_versions ORDER BY rowid DESC')
  const readExemplar = db.prepare(
    'SELECT sha256, media_type AS mediaType, byte_length AS byteLength FROM exemplars WHERE sha256 = ?',
  )
  const insertExemplar = db.prepare('INSERT INTO exemplars (sha256, media_type, byte_length) VALUES (?, ?, ?)')
  const listExemplarRows = db.prepare(
    'SELECT sha256, media_type AS mediaType, byte_length AS byteLength FROM exemplars ORDER BY rowid ASC',
  )
  const bibleHas = db.prepare('SELECT id, label, sha256 FROM bible_versions WHERE id = ?')
  const deleteBibleRow = db.prepare('DELETE FROM bible_versions WHERE id = ?')
  const deleteExemplarRow = db.prepare('DELETE FROM exemplars WHERE sha256 = ?')

  return {
    storeBible(input) {
      if (input.label.trim() === '') throw new BlobStoreError(errorCodes.invalidBlob, cannotStore)
      const bytes = Buffer.from(input.text, 'utf8')
      const sha256 = digestOf(bytes)
      writeOnce(dataDir, sha256, bytes)
      const id = randomUUID()
      insertBible.run(id, input.label, sha256)
      return { id, label: input.label, sha256 }
    },
    listBible() {
      return listBibleRows.all() as BibleVersion[]
    },
    bible(id) {
      return (bibleHas.get(id) as BibleVersion | undefined) ?? null
    },
    deleteBible(id) {
      deleteBibleRow.run(id)
    },
    storeExemplar(bytes) {
      const body = Buffer.from(bytes)
      const mediaType = mediaTypeOf(body)
      if (!mediaType) throw new BlobStoreError(errorCodes.invalidBlob, cannotStore)
      const sha256 = digestOf(body)
      const existing = readExemplar.get(sha256) as ExemplarRef | undefined
      if (existing) return existing
      writeOnce(dataDir, sha256, body)
      insertExemplar.run(sha256, mediaType, body.length)
      return { sha256, mediaType, byteLength: body.length }
    },
    listExemplars() {
      return listExemplarRows.all() as ExemplarRef[]
    },
    exemplar(sha256) {
      return (readExemplar.get(sha256) as ExemplarRef | undefined) ?? null
    },
    storeImage(bytes) {
      const body = Buffer.from(bytes)
      if (mediaTypeOf(body) !== pngMediaType) {
        throw new BlobStoreError(errorCodes.invalidBlob, 'The image file is not a PNG.')
      }
      const sha256 = digestOf(body)
      writeOnce(dataDir, sha256, body)
      return { sha256, mediaType: pngMediaType, byteLength: body.length }
    },
    writeText(text) {
      const bytes = Buffer.from(text, 'utf8')
      const sha256 = digestOf(bytes)
      writeOnce(dataDir, sha256, bytes)
      return { sha256, byteLength: bytes.length }
    },
    writeBytes(bytes) {
      const body = Buffer.from(bytes)
      const sha256 = digestOf(body)
      writeOnce(dataDir, sha256, body)
      return { sha256, byteLength: body.length }
    },
    read(sha256) {
      if (!/^[0-9a-f]{64}$/.test(sha256)) throw new BlobStoreError(errorCodes.checksumMismatch, checksumMismatch)
      const file = join(dataDir, 'blobs', sha256)
      if (!existsSync(file)) throw new BlobStoreError(errorCodes.checksumMismatch, checksumMismatch)
      const bytes = readFileSync(file)
      if (digestOf(bytes) !== sha256) throw new BlobStoreError(errorCodes.checksumMismatch, checksumMismatch)
      const exemplar = readExemplar.get(sha256) as ExemplarRef | undefined
      const detected =
        bytes.length >= pngSignature.length && bytes.subarray(0, pngSignature.length).equals(pngSignature)
          ? pngMediaType
          : textMediaType
      return { bytes, mediaType: exemplar?.mediaType ?? detected }
    },
    delete(sha256) {
      if (!/^[0-9a-f]{64}$/.test(sha256)) return
      const file = join(dataDir, 'blobs', sha256)
      if (!existsSync(file)) return
      unlinkSync(file)
    },
    removeExemplar(sha256) {
      if (!/^[0-9a-f]{64}$/.test(sha256)) return
      deleteExemplarRow.run(sha256)
      const file = join(dataDir, 'blobs', sha256)
      if (!existsSync(file)) return
      unlinkSync(file)
    },
  }
}

function digestOf(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

function mediaTypeOf(bytes: Buffer): typeof textMediaType | typeof pngMediaType | null {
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

function writeOnce(dataDir: string, sha256: string, bytes: Buffer): void {
  const file = join(dataDir, 'blobs', sha256)
  if (existsSync(file)) return
  mkdirSync(join(dataDir, 'blobs'), { recursive: true })
  if (!existsSync(file)) writeFileSync(file, bytes)
}
