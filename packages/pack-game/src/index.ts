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

export function register(_registrar: TypeRegistrar): void {}
