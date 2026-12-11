import { errorCodes, pngMediaType } from '@orchestrator/contracts'
import { BlobStoreError } from './blobs.ts'

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const
const jpegSignature = [0xff, 0xd8, 0xff] as const

export async function pngBytesForStore(input: {
  bytes: Uint8Array
  baseUrl: string
  fetchImpl: typeof fetch
}): Promise<Uint8Array> {
  if (hasSignature(input.bytes, pngSignature)) return input.bytes
  if (!hasSignature(input.bytes, jpegSignature)) {
    throw new BlobStoreError(errorCodes.invalidBlob, 'The image file is not a PNG or JPEG.')
  }
  const baseUrl = input.baseUrl.trim().replace(/\/$/, '')
  if (baseUrl === '') {
    throw new BlobStoreError(errorCodes.invalidBlob, 'The image file could not be converted to PNG.')
  }
  const body = new FormData()
  body.append('source', new Blob([Uint8Array.from(input.bytes)]), 'source.jpg')
  let response: Response
  try {
    response = await input.fetchImpl(`${baseUrl}/png`, { method: 'POST', body })
  } catch {
    throw new BlobStoreError(errorCodes.invalidBlob, 'The image file could not be converted to PNG.')
  }
  if (!response.ok) {
    throw new BlobStoreError(errorCodes.invalidBlob, 'The image file could not be converted to PNG.')
  }
  const contentType = response.headers.get('content-type') ?? ''
  const mediaType = contentType.split(';', 1)[0]?.trim().toLowerCase() ?? ''
  if (mediaType !== pngMediaType) {
    throw new BlobStoreError(errorCodes.invalidBlob, 'The image file could not be converted to PNG.')
  }
  const png = new Uint8Array(await response.arrayBuffer())
  if (!hasSignature(png, pngSignature)) {
    throw new BlobStoreError(errorCodes.invalidBlob, 'The image file could not be converted to PNG.')
  }
  return png
}

function hasSignature(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false
  for (let index = 0; index < signature.length; index += 1) {
    if (bytes[index] !== signature[index]) return false
  }
  return true
}
