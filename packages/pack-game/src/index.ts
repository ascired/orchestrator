export type TypeRegistrar = {
  register(typeId: string): void
}

export function register(_registrar: TypeRegistrar): void {}
