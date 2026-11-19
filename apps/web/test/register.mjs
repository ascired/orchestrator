import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { transformSync } from 'rolldown/experimental'

registerHooks({
  load(url, context, nextLoad) {
    if (!url.startsWith('file:') || !url.endsWith('.tsx')) return nextLoad(url, context)
    const filename = fileURLToPath(url)
    const result = transformSync(filename, readFileSync(filename, 'utf8'), {
      lang: 'tsx',
      jsx: { runtime: 'automatic' },
    })
    if (result.errors.length > 0) {
      const message = result.errors.map((error) => error.message).join('\n')
      throw new Error(message)
    }
    return {
      format: 'module',
      source: result.code,
      shortCircuit: true,
    }
  },
})
