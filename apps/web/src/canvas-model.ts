import type { GraphDocument, GraphSave } from '@orchestrator/contracts'

export type ListPhase = 'unread' | 'loading' | 'ready' | 'failed'

export function listMessage(
  phase: ListPhase,
  count: number,
  empty: 'No saved Graphs.' | 'No prior Runs.' = 'No saved Graphs.',
): string | null {
  if (phase === 'failed') return "Couldn't read the list."
  if (phase === 'ready' && count === 0) return empty
  return null
}

export function saveBody(document: GraphSave): GraphSave {
  const body: GraphSave = {
    schemaVersion: 1,
    nodes: document.nodes,
    edges: document.edges,
  }
  if (document.id !== undefined) body.id = document.id
  if (document.name !== undefined) body.name = document.name
  return body
}

export function renameBody(document: GraphDocument, name: string): GraphSave {
  return {
    schemaVersion: document.schemaVersion,
    id: document.id,
    name,
    nodes: document.nodes,
    edges: document.edges,
  }
}

export function saveKey(key: string): 'save' | null {
  return key === 'Enter' ? 'save' : null
}

export function rowKey(key: string): 'reopen' | 'close-list' | null {
  if (key === 'Enter') return 'reopen'
  if (key === 'Escape') return 'close-list'
  return null
}

export function nameKey(key: string): 'rename' | 'cancel-rename' | null {
  if (key === 'Enter') return 'rename'
  if (key === 'Escape') return 'cancel-rename'
  return null
}
