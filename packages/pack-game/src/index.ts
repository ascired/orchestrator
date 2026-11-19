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
  }): void
}

const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'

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
}
