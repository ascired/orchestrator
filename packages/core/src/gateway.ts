import type { GatewayRequest } from '@orchestrator/contracts'

export class GatewayError extends Error {
  readonly code: 'context-mismatch' | 'credential-missing' | 'route-unset' | 'blob-missing' | 'bad-result'

  constructor(
    code: 'context-mismatch' | 'credential-missing' | 'route-unset' | 'blob-missing' | 'bad-result',
    message: string,
  ) {
    super(message)
    this.name = 'GatewayError'
    this.code = code
  }
}

export type TextRoute =
  | { mode: 'local'; baseUrl: string; model: string }
  | { mode: 'openrouter'; model: string }
  | null

export type GatewaySuccess = {
  text: string
  sha256: string
  byteLength: number
  mode: 'local' | 'openrouter'
  amount: string
  currency: null
  tokenIn: number | null
  tokenOut: number | null
}

export type Gateway = {
  call(request: GatewayRequest): Promise<GatewaySuccess>
}

const openRouterUrl = 'https://openrouter.ai/api/v1/chat/completions'

export class CountedFailure extends Error {
  constructor() {
    super('The model call failed.')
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
  credential: string | null
}): Gateway {
  return {
    async call(request) {
      if (request.tier !== 'text' && request.tier !== 'vision') {
        throw new GatewayError('context-mismatch', 'The gateway context does not match.')
      }
      if (request.bibleSha256 !== options.bibleSha256) {
        throw new GatewayError('context-mismatch', 'The gateway context does not match.')
      }
      const exemplars = request.tier === 'vision' ? (options.pngExemplarSha256s ?? []) : options.exemplarSha256s
      if (!sameHashes(request.exemplarSha256s, exemplars)) {
        throw new GatewayError('context-mismatch', 'The gateway context does not match.')
      }
      const route = request.tier === 'vision' ? (options.visionRoute ?? null) : options.route
      if (!route) throw new GatewayError('route-unset', 'The text route is unset.')
      if (route.mode === 'openrouter' && (options.credential === null || options.credential === '')) {
        throw new GatewayError('credential-missing', 'OpenRouter credential is missing.')
      }
      const message =
        request.tier === 'vision'
          ? visionContent(request.parts, options.readBlob)
          : request.parts.map((part) => partText(part, options.readBlob)).join('\n\n')
      const payload = {
        model: route.model,
        messages: [{ role: 'user', content: message }],
      }
      const url = route.mode === 'local' ? localChatUrl(route.baseUrl) : openRouterUrl
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (route.mode === 'openrouter') headers.Authorization = `Bearer ${options.credential}`
      let response: Response
      try {
        response = await options.fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) })
      } catch {
        throw new GatewayError('bad-result', 'The model call failed.')
      }
      let body: unknown
      try {
        body = await response.json()
      } catch {
        throw new GatewayError('bad-result', 'The model call failed.')
      }
      if (!response.ok) throw new GatewayError('bad-result', 'The model call failed.')
      const content = messageContent(body)
      if (content === null) throw new GatewayError('bad-result', 'The model call failed.')
      const stored = options.writeBlob(new TextEncoder().encode(content))
      const usage = usageOf(body)
      return {
        text: content,
        sha256: stored.sha256,
        byteLength: stored.byteLength,
        mode: route.mode,
        amount: route.mode === 'local' ? '0' : decimal(usage.cost),
        currency: null,
        tokenIn: integerOrNull(usage.prompt),
        tokenOut: integerOrNull(usage.completion),
      }
    },
  }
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

function usageOf(body: unknown): { cost: unknown; prompt: unknown; completion: unknown } {
  if (!isRecord(body) || !isRecord(body.usage)) return { cost: undefined, prompt: undefined, completion: undefined }
  return {
    cost: body.usage.cost,
    prompt: body.usage.prompt_tokens,
    completion: body.usage.completion_tokens,
  }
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
