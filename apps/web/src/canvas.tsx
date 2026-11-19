import { useEffect, useRef, useState } from 'react'
import { ReactFlow, type Edge as FlowEdge, type Node as FlowNode } from '@xyflow/react'
import type { GraphSave, GraphSummary } from '@orchestrator/contracts'
import { GraphRequestError, type GraphClient } from './api.ts'
import { listMessage, nameKey, renameBody, rowKey, saveBody, saveKey, type ListPhase } from './canvas-model.ts'

const emptyDocument: GraphSave = { schemaVersion: 1, nodes: [], edges: [] }

type Notice = { code: string; message: string }
type TypePhase = 'unread' | 'ready' | 'failed'

export function Canvas({ client }: { client: GraphClient }) {
  const [document, setDocument] = useState<GraphSave>(emptyDocument)
  const [listOpen, setListOpen] = useState(false)
  const [listPhase, setListPhase] = useState<ListPhase>('unread')
  const [graphs, setGraphs] = useState<GraphSummary[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<Notice | null>(null)
  const [typePhase, setTypePhase] = useState<TypePhase>('unread')
  const [typeIds, setTypeIds] = useState<string[]>([])
  const [typeDraft, setTypeDraft] = useState('')
  const [typeRefusal, setTypeRefusal] = useState(false)
  const graphsButtonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listWasOpen = useRef(false)
  const saving = useRef(false)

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
        setTypeIds(entries.map((entry) => entry.typeId))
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
    setTypeRefusal(!typeIds.includes(typeId))
  }

  function cancelRename(id: string) {
    const graph = graphs.find((item) => item.id === id)
    if (!graph) return
    setDrafts((current) => ({ ...current, [id]: graph.name }))
  }

  const message = listOpen ? listMessage(listPhase, graphs.length) : null
  const flowNodes: FlowNode[] = document.nodes.map((node) => ({
    id: node.id,
    position: node.position,
    data: { label: node.typeId },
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
        <div className="flow" data-flow-edge-ids={flowEdges.map((edge) => edge.id).join(' ')}>
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
          />
        </div>
      </section>
      <aside className="inspector" aria-label="Inspector" />
    </div>
  )
}

function noticeFrom(error: unknown): Notice {
  if (error instanceof GraphRequestError) return { code: error.code, message: error.message }
  return { code: 'invalid-graph', message: 'The graph could not be saved.' }
}
