import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { ReactFlow, type Edge as FlowEdge, type Node as FlowNode, type NodeProps } from '@xyflow/react'
import type { GraphSave, GraphSummary, NodeTypeEntry } from '@orchestrator/contracts'
import { GraphRequestError, type GraphClient } from './api.ts'
import { listMessage, nameKey, renameBody, rowKey, saveBody, saveKey, type ListPhase } from './canvas-model.ts'

const emptyDocument: GraphSave = { schemaVersion: 1, nodes: [], edges: [] }

type Notice = { code: string; message: string }
type TypePhase = 'unread' | 'ready' | 'failed'
type CardData = { instruction: string }
type CardNode = FlowNode<CardData, 'card'>
type SchemaField =
  | { key: string; title: string; kind: 'enum'; options: string[] }
  | { key: string; title: string; kind: 'string' }

function GraphNode({ data }: NodeProps<CardNode>) {
  return (
    <>
      <p className="node-instruction">{data.instruction}</p>
      <p className="node-status">idle</p>
    </>
  )
}

const nodeTypes = { card: GraphNode }

export function Canvas({ client }: { client: GraphClient }) {
  const [document, setDocument] = useState<GraphSave>(emptyDocument)
  const [listOpen, setListOpen] = useState(false)
  const [listPhase, setListPhase] = useState<ListPhase>('unread')
  const [graphs, setGraphs] = useState<GraphSummary[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<Notice | null>(null)
  const [typePhase, setTypePhase] = useState<TypePhase>('unread')
  const [types, setTypes] = useState<NodeTypeEntry[]>([])
  const [typeDraft, setTypeDraft] = useState('')
  const [typeRefusal, setTypeRefusal] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const graphsButtonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listWasOpen = useRef(false)
  const saving = useRef(false)
  const focusFields = useRef(false)

  useEffect(() => {
    if (!listOpen) return
    const panel = panelRef.current
    if (!panel) return
    const row = panel.querySelector<HTMLElement>('[data-graph-row]')
    ;(row ?? panel).focus()
  }, [listOpen, listPhase])

  useEffect(() => {
    if (listWasOpen.current && !listOpen) graphsButtonRef.current?.focus()
    listWasOpen.current = listOpen
  }, [listOpen])

  useEffect(() => {
    let cancelled = false
    async function loadTypes() {
      try {
        const entries = await client.nodeTypes()
        if (cancelled) return
        setTypes(entries)
        setTypePhase('ready')
      } catch {
        if (cancelled) return
        setTypePhase('failed')
      }
    }
    void loadTypes()
    return () => {
      cancelled = true
    }
  }, [client])

  useEffect(() => {
    if (!focusFields.current) return
    focusFields.current = false
    globalThis.document.querySelector<HTMLElement>('.inspector .field-control')?.focus()
  }, [selectedId])

  async function save() {
    if (saving.current) return
    saving.current = true
    try {
      const saved = await client.save(saveBody(document))
      setDocument(saved)
      setNotice(null)
      remember({ id: saved.id, name: saved.name })
    } catch (error) {
      setNotice(noticeFrom(error))
    } finally {
      saving.current = false
    }
  }

  async function openList() {
    setListOpen(true)
    setListPhase('loading')
    try {
      const next = await client.list()
      setGraphs(next)
      setDrafts(Object.fromEntries(next.map((graph) => [graph.id, graph.name])))
      setListPhase('ready')
    } catch {
      setListPhase('failed')
    }
  }

  function closeList() {
    setListOpen(false)
  }

  async function reopen(id: string) {
    try {
      const opened = await client.open(id)
      setDocument(opened)
      setSelectedId(null)
      setNotice(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  async function rename(id: string) {
    try {
      const opened = await client.open(id)
      const saved = await client.save(renameBody(opened, drafts[id] ?? ''))
      remember({ id: saved.id, name: saved.name })
      setDocument((current) => (current.id === id ? saved : current))
      setNotice(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  function remember(summary: GraphSummary) {
    setGraphs((current) => {
      const next = current.filter((graph) => graph.id !== summary.id)
      next.push(summary)
      next.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      return next
    })
    setDrafts((current) => ({ ...current, [summary.id]: summary.name }))
  }

  function attemptPlace() {
    if (typePhase !== 'ready') return
    const typeId = typeDraft.trim()
    if (typeId === '') {
      setTypeRefusal(false)
      return
    }
    const entry = types.find((item) => item.typeId === typeId)
    if (!entry) {
      setTypeRefusal(true)
      return
    }
    const id = crypto.randomUUID().toLowerCase()
    setTypeRefusal(false)
    setSelectedId(id)
    setDocument((current) => ({
      ...current,
      nodes: [
        ...current.nodes,
        {
          id,
          typeId: entry.typeId,
          position: nextPosition(current.nodes),
          config: defaultConfig(entry.configSchema),
        },
      ],
    }))
  }

  function cancelRename(id: string) {
    const graph = graphs.find((item) => item.id === id)
    if (!graph) return
    setDrafts((current) => ({ ...current, [id]: graph.name }))
  }

  function openInspector(id: string) {
    if (selectedId === id) {
      globalThis.document.querySelector<HTMLElement>('.inspector .field-control')?.focus()
      return
    }
    focusFields.current = true
    setSelectedId(id)
  }

  function onFlowKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Enter') return
    const target = event.target
    if (!(target instanceof HTMLElement) || !target.classList.contains('react-flow__node')) return
    const id = target.getAttribute('data-id')
    if (!id) return
    event.preventDefault()
    openInspector(id)
  }

  function onFieldKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (selectedId) {
        globalThis.document.querySelector<HTMLElement>(`.react-flow__node[data-id="${selectedId}"]`)?.focus()
      }
      return
    }
    if (event.key !== 'Tab') return
    const fields = [...globalThis.document.querySelectorAll<HTMLElement>('.inspector .field-control')]
    const index = fields.indexOf(event.currentTarget)
    if (index < 0) return
    const next = fields[index + (event.shiftKey ? -1 : 1)]
    if (!next) return
    event.preventDefault()
    next.focus()
  }

  function changeField(key: string, value: string) {
    if (!selectedId) return
    setDocument((current) => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === selectedId ? { ...node, config: { ...node.config, [key]: value } } : node,
      ),
    }))
  }

  const message = listOpen ? listMessage(listPhase, graphs.length) : null
  const typeIds = types.map((entry) => entry.typeId)
  const selected = document.nodes.find((node) => node.id === selectedId) ?? null
  const selectedSchema = selected ? types.find((entry) => entry.typeId === selected.typeId)?.configSchema : undefined
  const fields = schemaFields(selectedSchema)
  const flowNodes: CardNode[] = document.nodes.map((node) => ({
    id: node.id,
    type: 'card',
    position: node.position,
    selected: node.id === selectedId,
    focusable: true,
    initialWidth: 180,
    initialHeight: 64,
    data: {
      instruction: instructionText(
        types.find((entry) => entry.typeId === node.typeId)?.configSchema,
        node.config,
      ),
    },
  }))
  const flowEdges: FlowEdge[] = document.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourcePort,
    targetHandle: edge.targetPort,
  }))

  return (
    <div className="shell">
      <section
        className="canvas"
        data-document-id={document.id ?? ''}
        data-node-count={document.nodes.length}
      >
        <div className="toolbar">
          <button
            type="button"
            className="save"
            onClick={() => void save()}
            onKeyDown={(event) => {
              if (saveKey(event.key) !== 'save') return
              event.preventDefault()
              void save()
            }}
          >
            Save
          </button>
          <button
            type="button"
            className="graphs-open"
            ref={graphsButtonRef}
            onClick={() => void openList()}
          >
            Graphs
          </button>
          {typePhase === 'ready' ? (
            <div className="node-type-offer">
              <label className="node-type-label">
                Node type
                <input
                  className="node-type-field"
                  value={typeDraft}
                  onChange={(event) => {
                    setTypeDraft(event.target.value)
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    attemptPlace()
                  }}
                />
              </label>
              <ul className="node-type-ids">
                {typeIds.map((typeId) => (
                  <li key={typeId}>{typeId}</li>
                ))}
              </ul>
              <button type="button" className="place" onClick={() => attemptPlace()}>
                Place
              </button>
            </div>
          ) : null}
        </div>
        {typePhase === 'failed' ? (
          <p className="notice" role="alert" data-type-list-error>Couldn't read the list.</p>
        ) : null}
        {typeRefusal ? (
          <p className="notice" role="alert" data-type-refusal>That Node type is not registered.</p>
        ) : null}
        {notice ? (
          <p className="notice" role="alert">
            {notice.code} {notice.message}
          </p>
        ) : null}
        {listOpen ? (
          <div
            className="graphs-panel"
            role="dialog"
            aria-label="Graphs"
            tabIndex={-1}
            ref={panelRef}
            data-list-phase={listPhase}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              if (event.target instanceof HTMLInputElement) return
              event.preventDefault()
              closeList()
            }}
          >
            {message ? <p className="graphs-message">{message}</p> : null}
            {listPhase === 'ready' && graphs.length > 0 ? (
              <ul className="graph-list">
                {graphs.map((graph) => (
                  <li className="graph-row" key={graph.id}>
                    <button
                      type="button"
                      className="row-open"
                      data-graph-row
                      onClick={() => void reopen(graph.id)}
                      onKeyDown={(event) => {
                        const action = rowKey(event.key)
                        if (action === 'reopen') {
                          event.preventDefault()
                          void reopen(graph.id)
                        }
                        if (action === 'close-list') {
                          event.preventDefault()
                          event.stopPropagation()
                          closeList()
                        }
                      }}
                    >
                      {graph.name}
                    </button>
                    <input
                      className="name-field"
                      aria-label={`Rename ${graph.name}`}
                      value={drafts[graph.id] ?? graph.name}
                      onChange={(event) => {
                        const value = event.target.value
                        setDrafts((current) => ({ ...current, [graph.id]: value }))
                      }}
                      onKeyDown={(event) => {
                        const action = nameKey(event.key)
                        if (action === 'rename') {
                          event.preventDefault()
                          event.stopPropagation()
                          void rename(graph.id)
                        }
                        if (action === 'cancel-rename') {
                          event.preventDefault()
                          event.stopPropagation()
                          cancelRename(graph.id)
                        }
                      }}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <div className="flow" data-flow-edge-ids={flowEdges.map((edge) => edge.id).join(' ')} onKeyDown={onFlowKeyDown}>
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            nodesFocusable
            onNodeClick={(_event, node) => {
              setSelectedId(node.id)
            }}
          />
        </div>
      </section>
      <aside className="inspector" aria-label="Inspector">
        {selected
          ? fields.map((field) => {
              const stored = selected.config[field.key]
              const value = typeof stored === 'string' ? stored : ''
              return (
                <label className="field-label" key={field.key}>
                  {field.title}
                  {field.kind === 'enum' ? (
                    <select
                      className="field-control"
                      value={value}
                      onChange={(event) => {
                        changeField(field.key, event.target.value)
                      }}
                      onKeyDown={onFieldKeyDown}
                    >
                      {field.options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <textarea
                      className="field-control"
                      value={value}
                      onChange={(event) => {
                        changeField(field.key, event.target.value)
                      }}
                      onKeyDown={onFieldKeyDown}
                    />
                  )}
                </label>
              )
            })
          : null}
      </aside>
    </div>
  )
}

function noticeFrom(error: unknown): Notice {
  if (error instanceof GraphRequestError) return { code: error.code, message: error.message }
  return { code: 'invalid-graph', message: 'The graph could not be saved.' }
}

function schemaFields(schema: Record<string, unknown> | undefined): SchemaField[] {
  if (!schema || !isRecord(schema.properties)) return []
  const fields: SchemaField[] = []
  for (const [key, value] of Object.entries(schema.properties)) {
    if (!isRecord(value)) continue
    const title = typeof value.title === 'string' ? value.title : key
    const options = stringEnum(value.enum)
    if (options) {
      fields.push({ key, title, kind: 'enum', options })
      continue
    }
    if (value.type === 'string') fields.push({ key, title, kind: 'string' })
  }
  return fields
}

function stringEnum(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || !value.every((item) => typeof item === 'string')) return null
  return value
}

function defaultConfig(schema: Record<string, unknown>): Record<string, unknown> {
  const config: Record<string, unknown> = {}
  for (const field of schemaFields(schema)) {
    config[field.key] = field.kind === 'enum' ? field.options[0] : ''
  }
  return config
}

function instructionText(schema: Record<string, unknown> | undefined, config: Record<string, unknown>): string {
  const field = schemaFields(schema).find((item) => item.kind === 'string')
  if (!field) return ''
  const value = config[field.key]
  return typeof value === 'string' ? value : ''
}

function nextPosition(nodes: { position: { x: number; y: number } }[]): { x: number; y: number } {
  const occupied = new Set(nodes.map((node) => `${node.position.x},${node.position.y}`))
  let x = 0
  let y = 0
  while (occupied.has(`${x},${y}`)) {
    x += 32
    y += 32
  }
  return { x, y }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
