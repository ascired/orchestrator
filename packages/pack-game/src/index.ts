import {
  geometrySettingsSchema,
  pngMediaType,
  textMediaType,
  type ArtifactRef,
  type ExecutionContext,
  type GatewayPart,
} from '@orchestrator/contracts'

export type TypeRegistrar = {
  register(definition: {
    typeId: string
    configSchema: Record<string, unknown>
    ports: {
      id: string
      direction: 'in' | 'out'
      mediaType: 'text' | 'image'
      required: boolean
    }[]
    targetMediaType: 'text' | 'image' | null
    split?: (config: Record<string, unknown>) => {
      config: Record<string, unknown>
      meta: Record<string, string>
    }[]
    join?: (config: Record<string, unknown>) => boolean
  }): void
}

const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'

const portraitSchema = {
  $schema: schemaDialect,
  type: 'object',
  additionalProperties: false,
  required: ['character', 'emotions'],
  properties: {
    character: {
      type: 'string',
      minLength: 1,
      title: 'Character',
    },
    emotions: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'string',
        minLength: 1,
      },
      title: 'Emotions',
    },
  },
}

function splitPortrait(config: Record<string, unknown>): {
  config: Record<string, unknown>
  meta: Record<string, string>
}[] {
  const character = typeof config.character === 'string' ? config.character : ''
  const emotions = Array.isArray(config.emotions) ? config.emotions : []
  return emotions.map((emotion) => ({
    config: { character, emotions: [emotion] },
    meta: { character, emotion: typeof emotion === 'string' ? emotion : '' },
  }))
}

export function register(registrar: TypeRegistrar): void {
  registrar.register({
    typeId: 'game.text',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'instruction'],
      properties: {
        kind: {
          type: 'string',
          enum: ['lore', 'dialogue', 'corporate-letter'],
          title: 'Kind',
        },
        instruction: {
          type: 'string',
          title: 'Instruction',
        },
      },
    },
    ports: [
      { id: 'text', direction: 'in', mediaType: 'text', required: false },
      { id: 'text', direction: 'out', mediaType: 'text', required: true },
    ],
    targetMediaType: null,
  })

  registrar.register({
    typeId: 'game.icon',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['instruction'],
      properties: {
        instruction: {
          type: 'string',
          title: 'Instruction',
        },
      },
    },
    ports: [
      { id: 'image', direction: 'in', mediaType: 'image', required: false },
      { id: 'image', direction: 'out', mediaType: 'image', required: true },
    ],
    targetMediaType: null,
  })

  registrar.register({
    typeId: 'game.portrait',
    configSchema: portraitSchema,
    ports: [
      { id: 'image', direction: 'in', mediaType: 'image', required: false },
      { id: 'image', direction: 'out', mediaType: 'image', required: true },
    ],
    targetMediaType: null,
    split: splitPortrait,
  })

  registrar.register({
    typeId: 'game.pixel',
    configSchema: geometrySettingsSchema as unknown as Record<string, unknown>,
    ports: [
      { id: 'image', direction: 'in', mediaType: 'image', required: true },
      { id: 'image', direction: 'out', mediaType: 'image', required: true },
    ],
    targetMediaType: null,
    join: (config) => Object.hasOwn(config, 'atlas'),
  })

  registrar.register({
    typeId: 'game.image',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      properties: {
        sha256: {
          type: 'string',
          pattern: '^[0-9a-f]{64}$',
          title: 'Image',
          contentMediaType: pngMediaType,
        },
      },
    },
    ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
    targetMediaType: null,
  })
}

const textKinds = ['lore', 'dialogue', 'corporate-letter'] as const

export async function runGameText(context: ExecutionContext): Promise<ArtifactRef> {
  const kind = context.config.kind
  if (!isKind(kind)) throw new Error('The model result is not text.')
  const instruction = typeof context.config.instruction === 'string' ? context.config.instruction : ''
  const parts: GatewayPart[] = [{ text: instruction }]
  for (const input of context.inputs) parts.push({ sha256: input.sha256 })
  if (context.bible) parts.push({ sha256: context.bible.sha256 })
  for (const exemplar of context.exemplars) parts.push({ sha256: exemplar.sha256 })
  for (const miss of context.misses) parts.push({ text: `${miss.itemId}\n${miss.reason}` })
  const result = await context.callGateway({
    tier: 'text',
    bibleSha256: context.bible?.sha256 ?? null,
    exemplarSha256s: context.exemplars.map((exemplar) => exemplar.sha256),
    parts,
  })
  if (typeof result.text !== 'string') throw new Error('The model result is not text.')
  return {
    sha256: result.sha256,
    mediaType: textMediaType,
    byteLength: result.byteLength,
    meta: {
      kind,
      canonChecked: context.bible ? 'yes' : 'no',
    },
  }
}

function isKind(value: unknown): value is (typeof textKinds)[number] {
  return textKinds.some((kind) => kind === value)
}

async function runImageGateway(
  context: ExecutionContext,
  textParts: readonly string[],
  extraMeta: Record<string, string> = {},
): Promise<ArtifactRef> {
  const parts: GatewayPart[] = textParts.map((text) => ({ text }))
  if (context.bible) parts.push({ sha256: context.bible.sha256 })
  for (const exemplar of context.exemplars) parts.push({ sha256: exemplar.sha256 })
  for (const input of context.inputs) parts.push({ sha256: input.sha256 })
  for (const miss of context.misses) parts.push({ text: `${miss.itemId}\n${miss.reason}` })
  const result = await context.callGateway({
    tier: 'image',
    bibleSha256: context.bible?.sha256 ?? null,
    exemplarSha256s: context.exemplars.map((exemplar) => exemplar.sha256),
    parts,
  })
  return {
    sha256: result.sha256,
    mediaType: pngMediaType,
    byteLength: result.byteLength,
    meta: {
      ...extraMeta,
      canonChecked: context.bible ? 'yes' : 'no',
    },
  }
}

export async function runGameIcon(context: ExecutionContext): Promise<ArtifactRef> {
  const instruction = typeof context.config.instruction === 'string' ? context.config.instruction : ''
  return runImageGateway(context, [instruction])
}

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < pngSignature.length) return false
  for (let index = 0; index < pngSignature.length; index += 1) {
    if (bytes[index] !== pngSignature[index]) return false
  }
  return true
}

export async function runGameImage(context: ExecutionContext): Promise<ArtifactRef> {
  const sha256 = context.config.sha256
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) {
    throw new Error('The image file is missing.')
  }
  let bytes: Uint8Array
  try {
    bytes = await context.readBlob(sha256)
  } catch {
    throw new Error('The image file is missing.')
  }
  if (!isPng(bytes)) throw new Error('The image file is not a PNG.')
  return {
    sha256,
    mediaType: pngMediaType,
    byteLength: bytes.byteLength,
    meta: {},
  }
}

export async function runGamePortrait(context: ExecutionContext): Promise<ArtifactRef> {
  const character = typeof context.config.character === 'string' ? context.config.character : ''
  const emotion =
    Array.isArray(context.config.emotions) && typeof context.config.emotions[0] === 'string'
      ? context.config.emotions[0]
      : ''
  return runImageGateway(context, [character, emotion], { character, emotion })
}
