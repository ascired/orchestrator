export class DuplicateTypeIdError extends Error {
  readonly typeId: string

  constructor(typeId: string) {
    super(`Duplicate type id: ${typeId}`)
    this.name = 'DuplicateTypeIdError'
    this.typeId = typeId
  }
}

export type Registry = {
  register(typeId: string): void
  has(typeId: string): boolean
  list(): string[]
}

export function createRegistry(): Registry {
  const typeIds = new Set<string>()
  return {
    register(typeId: string) {
      if (typeIds.has(typeId)) throw new DuplicateTypeIdError(typeId)
      typeIds.add(typeId)
    },
    has(typeId: string) {
      return typeIds.has(typeId)
    },
    list() {
      return [...typeIds]
    },
  }
}
