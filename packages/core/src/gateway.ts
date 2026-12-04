import type { GatewayRequest } from '@orchestrator/contracts'

export class GatewayError extends Error {
  readonly code:
    | 'context-mismatch'
    | 'credential-missing'
    | 'route-unset'
    | 'blob-missing'
    | 'bad-result'
    | 'provider-rejected'

  constructor(
    code:
      | 'context-mismatch'
      | 'credential-missing'
      | 'route-unset'
      | 'blob-missing'
      | 'bad-result'
      | 'provider-rejected',
    message: string,
  ) {
    super(message)
    this.name = 'GatewayError'
    this.code = code
  }
}

export type TextRoute =
  | { mode: 'local'; baseUrl: string; model: string }
  | { mode: 'openrouter'; model: string; imageEndpoint?: 'images' | 'chat' }
  | null

export type GatewaySuccess = {
  text: string | null
  sha256: string
  byteLength: number
  mode: 'local' | 'openrouter'
  amount: string
  currency: string | null
  tokenIn: number | null
  tokenOut: number | null
}

export type Gateway = {
  call(request: GatewayRequest): Promise<GatewaySuccess>
}

const openRouterChatUrl = 'https://openrouter.ai/api/v1/chat/completions'
const openRouterImagesUrl = 'https://openrouter.ai/api/v1/images'
const providerMessageLimit = 300

export class CountedFailure extends Error {
  constructor(message = 'The model call failed.') {
    super(message)
    this.name = 'CountedFailure'
  }
}

export function createGateway(options: {
  fetch: typeof fetch
  readBlob: (sha256: string) => Uint8Array | null
  writeBlob: (bytes: Uint8Array) => { sha256: string; byteLength: number }
  bibleSha256: string | null
  exemplarSha256s: readonly string[]
  pngExemplarSha256s?: readonly string[]
  route: TextRoute
  visionRoute?: TextRoute
  imageRoute?: TextRoute
  credential: string | null
}): Gateway {
  return {
    async call(request) {
      if (request.tier !== 'text' && request.tier !== 'vision' && request.tier !== 'image') {
        throw new GatewayError('context-mismatch', 'The gateway context does not match.')
      }
      if (request.bibleSha256 !== options.bibleSha256) {
        throw new GatewayError('context-mismatch', 'The gateway context does not match.')
      }
      const exemplars =
        request.tier === 'vision' || request.tier === 'image'
          ? (options.pngExemplarSha256s ?? [])
          : options.exemplarSha256s
      if (!sameHashes(request.exemplarSha256s, exemplars)) {
        throw new GatewayError('context-mismatch', 'The gateway context does not match.')
      }
      const route =
        request.tier === 'vision'
          ? (options.visionRoute ?? null)
          : request.tier === 'image'
            ? (options.imageRoute ?? null)
            : options.route
      if (!route) throw new GatewayError('route-unset', 'The text route is unset.')
      if (route.mode === 'openrouter' && (options.credential === null || options.credential === '')) {
        throw new GatewayError('credential-missing', 'OpenRouter credential is missing.')
      }
      const hostedImage =
        request.tier === 'image' && route.mode === 'openrouter' && route.imageEndpoint !== 'chat'
      const message =
        request.tier === 'vision'
          ? visionContent(request.parts, options.readBlob)
          : request.tier === 'image'
            ? imageContent(request.parts, options.readBlob)
            : request.parts.map((part) => partText(part, options.readBlob)).join('\n\n')
      const payload = hostedImage
        ? openRouterImagePayload(route.model, message as ImageContent)
        : request.tier === 'image'
          ? { model: route.model, messages: [{ role: 'user', content: message }], modalities: ['image', 'text'] }
          : { model: route.model, messages: [{ role: 'user', content: message }] }
      const url = hostedImage
        ? openRouterImagesUrl
        : route.mode === 'local'
          ? localChatUrl(route.baseUrl)
          : openRouterChatUrl
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (route.mode === 'openrouter') headers.Authorization = `Bearer ${options.credential}`
      let response: Response
      try {
        response = await options.fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) })
      } catch {
        throw new GatewayError('bad-result', 'The model call failed.')
      }
      let raw = ''
      try {
        raw = await response.text()
      } catch {
        throw new GatewayError('bad-result', 'The model call failed.')
      }
      let body: unknown = raw
      if (raw !== '') {
        try {
          body = JSON.parse(raw) as unknown
        } catch {
          body = raw
        }
      }
      if (!response.ok) throw httpFailure(response.status, body)
      if (typeof body === 'string') throw new GatewayError('bad-result', 'The model call failed.')
      const usage = usageOf(body)
      if (request.tier === 'image') {
        const ref = extractImageRef(body)
        if (!ref) throw new GatewayError('bad-result', 'The model call failed.')
        const bytes = await resolveImageBytes(ref, options.fetch)
        if (!isPng(bytes)) throw new GatewayError('bad-result', 'The model call failed.')
        const stored = options.writeBlob(bytes)
        return {
          text: null,
          sha256: stored.sha256,
          byteLength: stored.byteLength,
          mode: route.mode,
          amount: route.mode === 'local' ? '0' : decimal(usage.cost),
          currency: route.mode === 'local' ? null : currencyOrNull(usage.currency),
          tokenIn: integerOrNull(usage.prompt),
          tokenOut: integerOrNull(usage.completion),
        }
      }
      const content = messageContent(body)
      if (content === null) throw new GatewayError('bad-result', 'The model call failed.')
      const stored = options.writeBlob(new TextEncoder().encode(content))
      return {
        text: content,
        sha256: stored.sha256,
        byteLength: stored.byteLength,
        mode: route.mode,
        amount: route.mode === 'local' ? '0' : decimal(usage.cost),
        currency: route.mode === 'local' ? null : currencyOrNull(usage.currency),
        tokenIn: integerOrNull(usage.prompt),
        tokenOut: integerOrNull(usage.completion),
      }
    },
  }
}

type ImageContent = ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[]

function openRouterImagePayload(model: string, content: ImageContent): Record<string, unknown> {
  const texts: string[] = []
  const references: { type: 'image_url'; image_url: { url: string } }[] = []
  for (const part of content) {
    if (part.type === 'text') texts.push(part.text)
    else references.push(part)
  }
  const payload: Record<string, unknown> = {
    model,
    prompt: texts.join('\n\n'),
    response_format: 'b64_json',
    output_format: 'png',
  }
  if (references.length > 0) payload.input_references = references
  return payload
}

function httpFailure(status: number, body: unknown): GatewayError {
  const message = clip(`${status}: ${providerDetail(body)}`, providerMessageLimit)
  const client = status === 400 || status === 401 || status === 403 || status === 404
  return new GatewayError(client ? 'provider-rejected' : 'bad-result', message)
}

function providerDetail(body: unknown): string {
  if (typeof body === 'string') {
    const trimmed = body.trim()
    return trimmed === '' ? 'The model call failed.' : trimmed
  }
  if (isRecord(body)) {
    if (isRecord(body.error) && typeof body.error.message === 'string' && body.error.message.trim() !== '') {
      return body.error.message.trim()
    }
    if (typeof body.message === 'string' && body.message.trim() !== '') return body.message.trim()
  }
  try {
    const encoded = JSON.stringify(body)
    return encoded === undefined || encoded === '' ? 'The model call failed.' : encoded
  } catch {
    return 'The model call failed.'
  }
}

function clip(value: string, limit: number): string {
  return value.length <= limit ? value : value.slice(0, limit)
}

function visionContent(
  parts: GatewayRequest['parts'],
  readBlob: (sha256: string) => Uint8Array | null,
): ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[] {
  const content: ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[] = []
  for (const part of parts) {
    const keys = Object.keys(part)
    if (keys.length !== 1) throw new GatewayError('bad-result', 'The model call failed.')
    if ('text' in part) {
      content.push({ type: 'text', text: part.text })
      continue
    }
    if (!('sha256' in part)) throw new GatewayError('bad-result', 'The model call failed.')
    const bytes = readBlob(part.sha256)
    if (!bytes) throw new GatewayError('blob-missing', 'The blob is missing.')
    content.push({ type: 'image_url', image_url: { url: `data:image/png;base64,${encodeBase64(bytes)}` } })
  }
  return content
}

function imageContent(
  parts: GatewayRequest['parts'],
  readBlob: (sha256: string) => Uint8Array | null,
): ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[] {
  const content: ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[] = []
  for (const part of parts) {
    const keys = Object.keys(part)
    if (keys.length !== 1) throw new GatewayError('bad-result', 'The model call failed.')
    if ('text' in part) {
      content.push({ type: 'text', text: part.text })
      continue
    }
    if (!('sha256' in part)) throw new GatewayError('bad-result', 'The model call failed.')
    const bytes = readBlob(part.sha256)
    if (!bytes) throw new GatewayError('blob-missing', 'The blob is missing.')
    if (isPng(bytes)) {
      content.push({ type: 'image_url', image_url: { url: `data:image/png;base64,${encodeBase64(bytes)}` } })
      continue
    }
    try {
      content.push({ type: 'text', text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) })
    } catch {
      throw new GatewayError('blob-missing', 'The blob is missing.')
    }
  }
  return content
}

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < 24) return false
  for (let index = 0; index < pngSignature.length; index += 1) {
    if (bytes[index] !== pngSignature[index]) return false
  }
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return false
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return view.getUint32(16, false) > 0 && view.getUint32(20, false) > 0
}

type ImageRef = { kind: 'b64'; data: string } | { kind: 'url'; url: string }

function imageRefFromEntry(entry: unknown): ImageRef | null {
  if (!isRecord(entry)) return null
  if (typeof entry.b64_json === 'string' && entry.b64_json !== '') return { kind: 'b64', data: entry.b64_json }
  if (isRecord(entry.image_url) && typeof entry.image_url.url === 'string' && entry.image_url.url !== '') {
    return { kind: 'url', url: entry.image_url.url }
  }
  if (typeof entry.url === 'string' && entry.url !== '') return { kind: 'url', url: entry.url }
  return null
}

function extractImageRef(body: unknown): ImageRef | null {
  if (!isRecord(body)) return null
  if (Array.isArray(body.choices)) {
    if (body.choices.length !== 1) return null
    const first = body.choices[0]
    if (!isRecord(first) || !isRecord(first.message)) return null
    const msg = first.message
    if (Array.isArray(msg.images)) {
      if (msg.images.length !== 1) return null
      return imageRefFromEntry(msg.images[0])
    }
    if (Array.isArray(msg.content)) {
      const imageParts = msg.content.filter(
        (part): part is { type: 'image_url'; image_url: { url: string } } =>
          isRecord(part) &&
          part.type === 'image_url' &&
          isRecord(part.image_url) &&
          typeof part.image_url.url === 'string' &&
          part.image_url.url !== '',
      )
      if (imageParts.length !== 1) return null
      return { kind: 'url', url: imageParts[0].image_url.url }
    }
    if (typeof msg.content === 'string' && msg.content.startsWith('data:image/')) {
      return { kind: 'url', url: msg.content }
    }
    return null
  }
  if (Array.isArray(body.data)) {
    if (body.data.length !== 1) return null
    return imageRefFromEntry(body.data[0])
  }
  return null
}

async function resolveImageBytes(ref: ImageRef, fetchImpl: typeof fetch): Promise<Uint8Array> {
  if (ref.kind === 'b64') return decodeBase64(ref.data)
  if (ref.url.startsWith('data:image/png;base64,')) {
    return decodeBase64(ref.url.slice('data:image/png;base64,'.length))
  }
  if (ref.url.startsWith('http://') || ref.url.startsWith('https://')) {
    let response: Response
    try {
      response = await fetchImpl(ref.url)
    } catch {
      throw new GatewayError('bad-result', 'The model call failed.')
    }
    if (!response.ok) throw new GatewayError('bad-result', 'The model call failed.')
    try {
      return new Uint8Array(await response.arrayBuffer())
    } catch {
      throw new GatewayError('bad-result', 'The model call failed.')
    }
  }
  throw new GatewayError('bad-result', 'The model call failed.')
}

function decodeBase64(value: string): Uint8Array {
  try {
    const binary = atob(value)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
    return bytes
  } catch {
    throw new GatewayError('bad-result', 'The model call failed.')
  }
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function partText(part: GatewayRequest['parts'][number], readBlob: (sha256: string) => Uint8Array | null): string {
  const keys = Object.keys(part)
  if (keys.length !== 1) throw new GatewayError('bad-result', 'The model call failed.')
  if ('text' in part) return part.text
  if (!('sha256' in part)) throw new GatewayError('bad-result', 'The model call failed.')
  const bytes = readBlob(part.sha256)
  if (!bytes) throw new GatewayError('blob-missing', 'The blob is missing.')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new GatewayError('blob-missing', 'The blob is missing.')
  }
}

function localChatUrl(base: string): string {
  const directory = base.endsWith('/') ? base : `${base}/`
  return new URL('chat/completions', directory).href
}

function sameHashes(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false
  }
  return true
}

function messageContent(body: unknown): string | null {
  if (!isRecord(body) || !Array.isArray(body.choices) || body.choices.length === 0) return null
  const first = body.choices[0]
  if (!isRecord(first) || !isRecord(first.message)) return null
  return typeof first.message.content === 'string' ? first.message.content : null
}

function usageOf(body: unknown): { cost: unknown; currency: unknown; prompt: unknown; completion: unknown } {
  if (!isRecord(body) || !isRecord(body.usage)) {
    return { cost: undefined, currency: undefined, prompt: undefined, completion: undefined }
  }
  return {
    cost: body.usage.cost,
    currency: body.usage.currency,
    prompt: body.usage.prompt_tokens,
    completion: body.usage.completion_tokens,
  }
}

function currencyOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function integerOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null
}

function decimal(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value === 0) return '0'
  const negative = value < 0
  const match = /^(\d+)(?:\.(\d+))?e([+-]?\d+)$/.exec(Math.abs(value).toExponential())
  if (!match) return '0'
  const digits = `${match[1] ?? ''}${match[2] ?? ''}`
  const point = (match[1] ?? '').length + Number(match[3])
  let plain: string
  if (point <= 0) plain = `0.${'0'.repeat(-point)}${digits}`
  else if (point >= digits.length) plain = `${digits}${'0'.repeat(point - digits.length)}`
  else plain = `${digits.slice(0, point)}.${digits.slice(point)}`
  return negative ? `-${plain}` : plain
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
