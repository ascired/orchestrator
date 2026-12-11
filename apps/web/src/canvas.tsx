import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  ViewportPortal,
  type Edge as FlowEdge,
  type Node as FlowNode,
  type NodeProps,
  type OnNodesChange,
} from '@xyflow/react'
import {
  aggregateExecutionStatus,
  errorCodes,
  pngMediaType,
  refusedCriticTarget,
  refusedDataEdge,
  textMediaType,
  tierNames,
  type ArtifactRef,
  type BibleVersion,
  type ChecklistRow,
  type ExemplarRef,
  type ExecutionStatus,
  type GraphSave,
  type GraphSummary,
  type NodeTypeEntry,
  type OpenRunRecord,
  type OpenRunResult,
  type RunSummary,
  type StatusEvent,
  type TierName,
  type TierRoute,
} from '@orchestrator/contracts'
import { GraphRequestError, type GraphClient } from './api.ts'
import { applyTheme, readAppliedTheme, type ColorTheme } from './theme.ts'
import { listMessage, nameKey, renameBody, rowKey, saveBody, saveKey, type ListPhase } from './canvas-model.ts'

const emptyDocument: GraphSave = { schemaVersion: 1, nodes: [], edges: [] }

function biblePinKey(id: string): string {
  return `graph-bible:${id}`
}

function readStoredPin(id: string): string | null {
  try {
    return localStorage.getItem(biblePinKey(id))
  } catch {
    return null
  }
}

function writeStoredPin(id: string, pin: string) {
  try {
    localStorage.setItem(biblePinKey(id), pin)
  } catch {
    // The open graph still shows the choice when storage is blocked.
  }
}
const nodeA11yDescription = 'Press Enter to open the node. Press Tab to move to another node.'
const cardWidth = 240
const cardHeight = 64

type Notice = { code: string; message: string }
type LogFilter = 'all' | 'decisions' | 'errors'
type RunTone = 'primary' | 'warning' | 'danger'
type TypePhase = 'unread' | 'ready' | 'failed'
type BiblePhase = 'unread' | 'ready' | 'failed'
type StylePreview =
  | { sha256: string; mediaType: typeof textMediaType; text: string }
  | { sha256: string; mediaType: typeof pngMediaType; url: string | null; error: string | null }
type RoutesPhase = 'unread' | 'loading' | 'ready' | 'failed'
type ImageDraftEndpoint = 'images' | 'chat' | 'comfy'
type TierDraft = {
  mode: '' | 'local' | 'openrouter'
  target: string
  concurrency: string
  model: string
  imageEndpoint: ImageDraftEndpoint
}
type PortView = { id: string; direction: 'in' | 'out' }

const imageZoomSteps = [
  { factor: 1, label: 'original' },
  { factor: 2, label: '2x' },
  { factor: 4, label: '4x' },
  { factor: 8, label: '8x' },
] as const
type NodeRun = {
  executionId: string
  graphNodeId: string
  status: ExecutionStatus
  delta: string | null
  tokenIn: number | null
  tokenOut: number | null
  artifact: ArtifactRef | null
}
type OpenArtifact = {
  executionId: string
  nodeId: string
  sha256: string
  mediaType: 'text' | 'image'
  text: string
  url: string | null
  width: number
  height: number
  refused: boolean
  canonChecked: 'yes' | 'no'
}
type FieldError = { nodeId: string; field: 'checklist' | 'bound'; message: string }
type GateActionTarget = {
  targetExecutionId: string
  criticExecutionId: string
  targetConfig: Record<string, unknown>
  checklist: ChecklistItem[]
  bound: number | undefined
  sha256: string | null
}
type GateDraft = GateActionTarget & {
  targetTypeId: string
  siblings: GateActionTarget[]
}
type ChecklistRound = {
  seq: number
  rows: ChecklistRow[] | null
  rawSha256: string | null
}
type PortraitGateChild = GateActionTarget & {
  index: number
  emotion: string
  status: ExecutionStatus
  criticStatus: ExecutionStatus | null
  checklistRows: ChecklistRow[]
  canonChecked: 'yes' | 'no'
  url: string | null
  width: number
  height: number
  refused: boolean
}
type PortraitGateState = {
  nodeId: string
  children: PortraitGateChild[]
}
type CardData = {
  executionId: string
  typeId: string
  name: string
  instruction: string
  emotions: string[]
  ports: PortView[]
  aim: boolean
  status: ExecutionStatus
  statusLabel: string
  delta: string | null
  tokenIn: number | null
  tokenOut: number | null
  artifact: ArtifactRef | null
  onSourceClick: (nodeId: string, portId: string) => void
  onTargetClick: (nodeId: string, portId: string) => void
  onOpenArtifact: (executionId: string) => void
}
type CardNode = FlowNode<CardData, 'card'>
type SchemaField =
  | { key: string; title: string; kind: 'enum'; options: string[] }
  | { key: string; title: string; kind: 'string' }
  | { key: string; title: string; kind: 'integer' }
  | { key: string; title: string; kind: 'checklist' }
  | { key: string; title: string; kind: 'string-array' }
  | { key: string; title: string; kind: 'boolean' }
  | { key: string; title: string; kind: 'image-file' }
  | { key: string; title: string; kind: 'integer-object'; properties: { key: string; title: string }[] }
type ChecklistItem = { itemId: string; text: string }
type ArmedPort = { nodeId: string; portId: string }

function latestGateDecisionForExport(
  records: readonly OpenRunRecord[],
  sha256: string,
): 'accept' | 'reject' | null {
  let action: 'accept' | 'reject' | null = null
  for (const record of records) {
    if (record.kind !== 'gate-decision' || !record.sha256s.includes(sha256)) continue
    if (record.action === 'accept' || record.action === 'reject') action = record.action
  }
  return action
}

function hasExportableAccept(records: readonly OpenRunRecord[]): boolean {
  const hashes = new Set<string>()
  for (const record of records) {
    if (record.kind !== 'gate-decision') continue
    for (const sha256 of record.sha256s) hashes.add(sha256)
  }
  for (const sha256 of hashes) {
    if (latestGateDecisionForExport(records, sha256) === 'accept') return true
  }
  return false
}

function GraphNode({ id, data }: NodeProps<CardNode>) {
  return (
    <>
      {data.ports
        .filter((port) => port.direction === 'in')
        .map((port) => (
          <Handle
            key={`in-${port.id}`}
            id={port.id}
            type="target"
            position={Position.Left}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation()
              data.onTargetClick(id, port.id)
            }}
          />
        ))}
      <p className="node-type">{data.typeId}</p>
      <p className="node-name">{data.name}</p>
      <p className="node-instruction">{data.instruction}</p>
      {data.emotions.length > 0 ? (
        <ul className="node-emotions">
          {data.emotions.map((emotion, index) => (
            <li key={`${index}-${emotion}`}>{emotion}</li>
          ))}
        </ul>
      ) : null}
      <div className="node-live" aria-live={data.status === 'failed' ? 'assertive' : 'polite'}>
      <p className="node-status" data-status={data.statusLabel}>
        {data.statusLabel}
      </p>
        {data.status === 'cached' ? (
          <p className="node-delta">Cached. No model call.</p>
        ) : data.delta ? (
          <p className="node-delta">{data.delta}</p>
        ) : null}
        {data.status === 'cached' ? (
          <p className="node-tokens">Hosted cost 0.</p>
        ) : tokenText(data.tokenIn, data.tokenOut) ? (
          <p className="node-tokens">{tokenText(data.tokenIn, data.tokenOut)}</p>
        ) : null}
      </div>
      {data.artifact ? (
        <button
          type="button"
          className="node-artifact"
          onClick={(event) => {
            event.stopPropagation()
            data.onOpenArtifact(data.executionId)
          }}
        >
          {data.artifact.sha256}
        </button>
      ) : null}
      {data.ports
        .filter((port) => port.direction === 'out')
        .map((port) => (
          <Handle
            key={`out-${port.id}`}
            id={port.id}
            type="source"
            position={Position.Right}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation()
              data.onSourceClick(id, port.id)
            }}
          />
        ))}
      {data.aim ? (
        <Handle
          id="aim"
          type="source"
          position={Position.Bottom}
          tabIndex={-1}
          onClick={(event) => {
            event.stopPropagation()
            data.onSourceClick(id, 'aim')
          }}
        />
      ) : null}
    </>
  )
}

const nodeTypes = { card: GraphNode }
const edgeTypes = {}

function ThemeIcon({ theme }: { theme: ColorTheme }) {
  if (theme === 'dark') {
    return (
      <svg className="theme-toggle-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.75" />
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"
        />
      </svg>
    )
  }
  return (
    <svg className="theme-toggle-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        d="M20 14.5A7.5 7.5 0 0 1 9.5 4 7 7 0 1 0 20 14.5z"
      />
    </svg>
  )
}

export function Canvas({ client }: { client: GraphClient }) {
  const [theme, setTheme] = useState<ColorTheme>(readAppliedTheme)
  const [document, setDocument] = useState<GraphSave>(emptyDocument)
  const [adoptedDocument, setAdoptedDocument] = useState<GraphSave | null>(null)
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<CardNode>([])
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<FlowEdge>([])
  const [listOpen, setListOpen] = useState(false)
  const [listPhase, setListPhase] = useState<ListPhase>('unread')
  const [graphs, setGraphs] = useState<GraphSummary[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [notice, setNoticeState] = useState<Notice | null>(null)
  const [typePhase, setTypePhase] = useState<TypePhase>('unread')
  const [types, setTypes] = useState<NodeTypeEntry[]>([])
  const [typeDraft, setTypeDraft] = useState('')
  const [typeRefusal, setTypeRefusal] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [inspectorPane, setInspectorPane] = useState<'node' | 'exemplar'>('exemplar')
  const [editGeneration, setEditGeneration] = useState(0)
  const [biblePhase, setBiblePhase] = useState<BiblePhase>('unread')
  const [versions, setVersions] = useState<BibleVersion[]>([])
  const [pinnedId, setPinnedId] = useState('')
  const [bibleLabel, setBibleLabel] = useState('')
  const [bibleText, setBibleText] = useState('')
  const [exemplarPhase, setExemplarPhase] = useState<BiblePhase>('unread')
  const [exemplars, setExemplars] = useState<ExemplarRef[]>([])
  const [shown, setShown] = useState<string[]>([])
  const [previews, setPreviews] = useState<StylePreview[]>([])
  const [nodeImagePreview, setNodeImagePreview] = useState<{ sha256: string; url: string } | null>(null)
  const [imageZoom, setImageZoom] = useState<number>(1)
  const [routesOpen, setRoutesOpen] = useState(false)
  const [routesPhase, setRoutesPhase] = useState<RoutesPhase>('unread')
  const [tierDrafts, setTierDrafts] = useState<Record<TierName, TierDraft>>(blankTierDrafts())
  const [credentialPresent, setCredentialPresent] = useState<boolean | null>(null)
  const [credentialDraft, setCredentialDraft] = useState('')
  const [nodeRuns, setNodeRuns] = useState<Record<string, NodeRun>>({})
  const [checklistRows, setChecklistRows] = useState<ChecklistRow[]>([])
  const [checklistRounds, setChecklistRounds] = useState<ChecklistRound[]>([])
  const [acceptedKeys, setAcceptedKeys] = useState<Set<string>>(() => new Set())
  const [acceptedCriticIds, setAcceptedCriticIds] = useState<Set<string>>(() => new Set())
  const [gateDraft, setGateDraft] = useState<GateDraft | null>(null)
  const [portraitGate, setPortraitGate] = useState<PortraitGateState | null>(null)
  const [portraitZoom, setPortraitZoom] = useState<Record<string, number>>({})
  const [opened, setOpened] = useState<OpenArtifact | null>(null)
  const [fieldError, setFieldError] = useState<FieldError | null>(null)
  const [startNotice, setStartNotice] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportPath, setExportPath] = useState('')
  const [exportFailure, setExportFailure] = useState<string | null>(null)
  const [exportConfirming, setExportConfirming] = useState(false)
  const [priorRunsOpen, setPriorRunsOpen] = useState(false)
  const [priorRunsPhase, setPriorRunsPhase] = useState<ListPhase>('unread')
  const [priorRuns, setPriorRuns] = useState<RunSummary[]>([])
  const [historySheet, setHistorySheet] = useState<OpenRunResult | null>(null)
  const [historyRunId, setHistoryRunId] = useState<string | null>(null)
  const [priorRunOutcomes, setPriorRunOutcomes] = useState<Map<string, ExecutionStatus>>(() => new Map())
  const [logFilter, setLogFilter] = useState<LogFilter>('all')
  const [logCollapsed, setLogCollapsed] = useState(false)
  const [openChecklistSeqs, setOpenChecklistSeqs] = useState<Set<number>>(() => new Set())
  const exportButtonRef = useRef<HTMLButtonElement>(null)
  const exportPanelRef = useRef<HTMLDivElement>(null)
  const exportWasOpen = useRef(false)
  const exportRunId = useRef<string | null>(null)
  const graphsButtonRef = useRef<HTMLButtonElement>(null)
  const priorRunsButtonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const priorRunsPanelRef = useRef<HTMLDivElement>(null)
  const historySheetRef = useRef<HTMLDivElement>(null)
  const listWasOpen = useRef(false)
  const priorRunsWasOpen = useRef(false)
  const historySheetWasOpen = useRef(false)
  const stashedNodeRuns = useRef<Record<string, NodeRun> | null>(null)
  const tierRoutesButtonRef = useRef<HTMLButtonElement>(null)
  const routesPanelRef = useRef<HTMLDivElement>(null)
  const routesWasOpen = useRef(false)
  const tierDraftsRef = useRef(tierDrafts)
  const routesOpenRef = useRef(routesOpen)
  const routesPhaseRef = useRef(routesPhase)
  const noticeRef = useRef(notice)
  const credentialDraftRef = useRef(credentialDraft)
  const routesPersist = useRef<Promise<boolean> | null>(null)
  const saving = useRef(false)
  const starting = useRef(false)
  const stopRun = useRef<(() => void) | null>(null)
  const activeRunId = useRef<string | null>(null)
  const pendingRetries = useRef(new Set<string>())
  const pendingGate = useRef(false)
  const artifactRequest = useRef(0)
  const bibleReadRequest = useRef(0)
  const focusFields = useRef(false)
  const placeFocusId = useRef<string | null>(null)
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId
  const documentRef = useRef(document)
  const persistedKey = useRef<string | null>(null)
  const versionsRef = useRef(versions)
  versionsRef.current = versions
  const sourceClickRef = useRef<(nodeId: string, portId: string) => void>(() => {})
  const targetClickRef = useRef<(nodeId: string, portId: string) => void>(() => {})
  const openArtifactRef = useRef<(executionId: string) => void>(() => {})
  const emitSourceClick = useCallback((nodeId: string, portId: string) => {
    sourceClickRef.current(nodeId, portId)
  }, [])
  const emitTargetClick = useCallback((nodeId: string, portId: string) => {
    targetClickRef.current(nodeId, portId)
  }, [])
  const emitOpenArtifact = useCallback((executionId: string) => {
    openArtifactRef.current(executionId)
  }, [])
  const flowRef = useRef<HTMLDivElement>(null)
  const dragFrom = useRef<ArmedPort | null>(null)
  const armed = useRef<ArmedPort | null>(null)
  const justAimed = useRef(false)
  const gestureAimed = useRef(false)
  const recentConnection = useRef('')
  const tierOwnedNotice = useRef(false)
  function setNotice(next: Notice | null | ((current: Notice | null) => Notice | null)) {
    tierOwnedNotice.current = false
    setNoticeState(next)
  }
  documentRef.current = document
  tierDraftsRef.current = tierDrafts
  routesOpenRef.current = routesOpen
  routesPhaseRef.current = routesPhase
  noticeRef.current = notice
  credentialDraftRef.current = credentialDraft

  useEffect(() => {
    function release(event: MouseEvent) {
      const flow = flowRef.current
      if (flow && event.target instanceof Node && flow.contains(event.target)) return
      dragFrom.current = null
    }
    window.addEventListener('mouseup', release)
    return () => window.removeEventListener('mouseup', release)
  }, [])

  useEffect(() => {
    if (!listOpen && !priorRunsOpen) return
    function onPointerDown(event: MouseEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (listOpen) {
        if (panelRef.current?.contains(target) || graphsButtonRef.current?.contains(target)) return
        setListOpen(false)
      }
      if (priorRunsOpen) {
        if (priorRunsPanelRef.current?.contains(target) || priorRunsButtonRef.current?.contains(target)) return
        setPriorRunsOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    return () => window.removeEventListener('mousedown', onPointerDown)
  }, [listOpen, priorRunsOpen])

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
    if (!priorRunsOpen) return
    const panel = priorRunsPanelRef.current
    if (!panel) return
    const row = panel.querySelector<HTMLElement>('[data-prior-run-row]')
    ;(row ?? panel).focus()
  }, [priorRunsOpen, priorRunsPhase])

  useEffect(() => {
    if (priorRunsWasOpen.current && !priorRunsOpen) priorRunsButtonRef.current?.focus()
    priorRunsWasOpen.current = priorRunsOpen
  }, [priorRunsOpen])

  useEffect(() => {
    if (!historySheet) return
    historySheetRef.current?.focus()
  }, [historySheet])

  useEffect(() => {
    if (historySheetWasOpen.current && !historySheet) priorRunsButtonRef.current?.focus()
    historySheetWasOpen.current = historySheet !== null
  }, [historySheet])

  useEffect(() => {
    if (!routesOpen) return
    const panel = routesPanelRef.current
    if (!panel) return
    const text = panel.querySelector<HTMLElement>('[data-tier="text"]')
    ;(text ?? panel).focus()
  }, [routesOpen, routesPhase])

  useEffect(() => {
    if (routesWasOpen.current && !routesOpen) tierRoutesButtonRef.current?.focus()
    routesWasOpen.current = routesOpen
  }, [routesOpen])

  useEffect(() => {
    if (!exportOpen) return
    const panel = exportPanelRef.current
    if (!panel) return
    const field = panel.querySelector<HTMLElement>('.export-path')
    ;(field ?? panel).focus()
  }, [exportOpen])

  useEffect(() => {
    if (exportWasOpen.current && !exportOpen) exportButtonRef.current?.focus()
    exportWasOpen.current = exportOpen
  }, [exportOpen])

  useEffect(() => {
    return () => {
      activeRunId.current = null
      artifactRequest.current += 1
      stopRun.current?.()
    }
  }, [])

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
    let cancelled = false
    async function loadBible() {
      try {
        const next = await client.listBibleVersions()
        if (cancelled) return
        setVersions(next)
        setBiblePhase('ready')
      } catch {
        if (cancelled) return
        setBiblePhase('failed')
      }
    }
    async function loadExemplars() {
      try {
        const next = await client.listExemplars()
        if (cancelled) return
        setExemplars(next)
        setExemplarPhase('ready')
      } catch {
        if (cancelled) return
        setExemplarPhase('failed')
      }
    }
    void loadBible()
    void loadExemplars()
    return () => {
      cancelled = true
    }
  }, [client])

  useEffect(() => {
    const node = documentRef.current.nodes.find((item) => item.id === selectedId)
    const imageOutput = node ? isImageOutputNode(types, node.typeId) : false
    const textNode = node?.typeId === 'game.text'
    const listing = inspectorPane === 'exemplar'
    if (!listing && !textNode && !imageOutput) {
      setPreviews([])
      return
    }
    const wanted = new Map<string, typeof textMediaType | typeof pngMediaType>()
    for (const item of exemplars) {
      const sha256 = item.sha256
      if (!shown.includes(sha256)) continue
      if (listing) {
        if (item.mediaType === textMediaType || item.mediaType === pngMediaType) wanted.set(sha256, item.mediaType)
      } else if (imageOutput && item.mediaType === pngMediaType) {
        wanted.set(sha256, pngMediaType)
      } else if (textNode && item.mediaType === textMediaType) {
        wanted.set(sha256, textMediaType)
      }
    }
    const ids = [...wanted.keys()]
    if (ids.length === 0) {
      setPreviews([])
      return
    }
    setPreviews((current) =>
      current.filter((preview) => ids.includes(preview.sha256) && preview.mediaType === wanted.get(preview.sha256)),
    )
    let cancelled = false
    async function loadPreviews() {
      const next: StylePreview[] = []
      for (const sha256 of ids) {
        const mediaType = wanted.get(sha256)
        try {
          const bytes = await client.readBlob(sha256)
          if (mediaType === pngMediaType) {
            const hash = await digestHex(bytes)
            const dims = pngDimensions(bytes)
            if (hash !== sha256 || !dims) {
              next.push({ sha256, mediaType: pngMediaType, url: null, error: 'Checksum did not match.' })
            } else {
              next.push({ sha256, mediaType: pngMediaType, url: pngDataUrl(bytes), error: null })
            }
          } else {
            next.push({
              sha256,
              mediaType: textMediaType,
              text: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
            })
          }
        } catch {
          if (mediaType === pngMediaType) {
            next.push({ sha256, mediaType: pngMediaType, url: null, error: 'Checksum did not match.' })
          } else {
            next.push({ sha256, mediaType: textMediaType, text: 'Checksum did not match.' })
          }
        }
      }
      if (!cancelled) setPreviews(next)
    }
    void loadPreviews()
    return () => {
      cancelled = true
    }
  }, [client, selectedId, shown, exemplars, types, inspectorPane])

  useEffect(() => {
    setShown((current) => {
      const live = current.filter((sha256) => exemplars.some((item) => item.sha256 === sha256))
      return live.length === current.length ? current : live
    })
  }, [exemplars])

  useEffect(() => {
    if (!focusFields.current) return
    focusFields.current = false
    globalThis.document.querySelector<HTMLElement>('.inspector .field-control')?.focus()
  }, [selectedId])

  useEffect(() => {
    const id = placeFocusId.current
    if (!id) return
    const timer = setTimeout(() => {
      if (placeFocusId.current !== id) return
      placeFocusId.current = null
      if (selectedIdRef.current !== id) return
      const node = globalThis.document.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)
      node?.focus({ preventScroll: true, focusVisible: false })
    }, 0)
    return () => clearTimeout(timer)
  }, [rfNodes])

  async function startGraph(cache?: { bypassCache?: boolean; bypassNodeIds?: string[] }) {
    if (starting.current) return
    starting.current = true
    try {
      setFieldError(null)
      let current = documentRef.current
      if (!current.id || graphFingerprint(current) !== persistedKey.current) {
        const saved = await persistDocument()
        if (!saved?.id) {
          if (saved) setStartNotice('The graph is not saved.')
          return
        }
        current = saved
      }
      const graphId = current.id
      if (!graphId) {
        setStartNotice('The graph is not saved.')
        return
      }
      setStartNotice(null)
      try {
        const started = await client.startRun({
          graphId,
          bibleVersionId: pinnedId === '' ? null : pinnedId,
          exemplarSha256s: exemplars.map((item) => item.sha256),
          ...(cache?.bypassCache === true ? { bypassCache: true } : {}),
          ...(cache?.bypassNodeIds && cache.bypassNodeIds.length > 0 ? { bypassNodeIds: cache.bypassNodeIds } : {}),
        })
        stopRun.current?.()
        activeRunId.current = started.runId
        artifactRequest.current += 1
        pendingRetries.current.clear()
        setNodeRuns({})
        setAcceptedKeys(new Set())
        setAcceptedCriticIds(new Set())
        setPortraitGate(null)
        setPortraitZoom({})
        setOpened(null)
        stopRun.current = client.subscribeRun(started.runId, (event) => {
          applyStatus(event)
        })
      } catch (error) {
        if (error instanceof GraphRequestError && error.nodeId) {
          if (error.nodeId !== selectedId) armed.current = null
          setSelectedId(error.nodeId)
          setInspectorPane('node')
          setFieldError({
            nodeId: error.nodeId,
            field: error.code === errorCodes.boundMissing ? 'bound' : 'checklist',
            message: error.message,
          })
          return
        }
        setNotice(noticeFrom(error))
      }
    } finally {
      starting.current = false
    }
  }

  function applyStatus(event: StatusEvent) {
    if (event.runId !== activeRunId.current) return
    if (event.status !== 'failed') pendingRetries.current.delete(event.executionId)
    setNodeRuns((current) => ({
      ...current,
      [event.executionId]: {
        executionId: event.executionId,
        graphNodeId: event.graphNodeId,
        status: event.status,
        delta: event.delta,
        tokenIn: event.tokenIn,
        tokenOut: event.tokenOut,
        artifact: event.artifacts.length === 1 ? event.artifacts[0] : null,
      },
    }))
  }

  async function admitRetry(executionId: string) {
    const runId = activeRunId.current
    if (!runId || pendingRetries.current.has(executionId)) return
    pendingRetries.current.add(executionId)
    try {
      await client.retryExecution(runId, executionId)
      setNotice(null)
      if (activeRunId.current !== runId) return
      stopRun.current?.()
      stopRun.current = client.subscribeRun(runId, (event) => {
        applyStatus(event)
      })
    } catch (error) {
      pendingRetries.current.delete(executionId)
      setNotice(noticeFrom(error))
    }
  }

  function resubscribe(runId: string) {
    stopRun.current?.()
    stopRun.current = client.subscribeRun(runId, (event) => {
      applyStatus(event)
    })
  }

  async function admitAccept(target: GateActionTarget | null = gateDraft) {
    const runId = activeRunId.current
    if (!runId || !target || pendingGate.current) return
    const batch = target === gateDraft ? [target, ...gateDraft.siblings] : [target]
    const ready = batch.filter((item): item is GateActionTarget & { sha256: string } => item.sha256 !== null)
    if (ready.length === 0) {
      setStartNotice('That decision is not ready.')
      return
    }
    pendingGate.current = true
    try {
      for (const item of ready) {
        await client.decide(runId, {
          executionId: item.targetExecutionId,
          sha256: item.sha256,
          action: 'accept',
        })
      }
      setNotice(null)
      setStartNotice('Accepted. Ready to export.')
      setAcceptedKeys((current) => {
        const next = new Set(current)
        for (const item of ready) next.add(`${item.targetExecutionId}:${item.sha256}`)
        return next
      })
      setAcceptedCriticIds((current) => {
        const next = new Set(current)
        for (const item of ready) next.add(item.criticExecutionId)
        return next
      })
      if (activeRunId.current !== runId) return
      resubscribe(runId)
    } catch (error) {
      setNotice(noticeFrom(error))
    } finally {
      pendingGate.current = false
    }
  }

  async function admitReject(target: GateActionTarget | null = gateDraft, clearDraft = true) {
    const runId = activeRunId.current
    if (!runId || !target || pendingGate.current) return
    if (!target.sha256) {
      setStartNotice('That decision is not ready.')
      return
    }
    pendingGate.current = true
    try {
      await client.decide(runId, {
        executionId: target.targetExecutionId,
        sha256: target.sha256,
        action: 'reject',
      })
      setNotice(null)
      setStartNotice('Returned to idle.')
      setAcceptedKeys((current) => {
        const key = `${target.targetExecutionId}:${target.sha256 ?? ''}`
        if (!current.has(key)) return current
        const next = new Set(current)
        next.delete(key)
        return next
      })
      setAcceptedCriticIds((current) => {
        if (!current.has(target.criticExecutionId)) return current
        const next = new Set(current)
        next.delete(target.criticExecutionId)
        return next
      })
      if (clearDraft) setGateDraft(null)
      if (activeRunId.current !== runId) return
      resubscribe(runId)
    } catch (error) {
      setNotice(noticeFrom(error))
    } finally {
      pendingGate.current = false
    }
  }

  async function admitEditAndRerun(target: GateActionTarget | null = gateDraft, clearDraft = true) {
    const runId = activeRunId.current
    if (!runId || !target || pendingGate.current) return
    pendingGate.current = true
    try {
      await client.editAndRerun(runId, {
        executionId: target.targetExecutionId,
        config: target.targetConfig,
        checklist: target.checklist,
      })
      setNotice(null)
      setStartNotice(null)
      if (clearDraft) setGateDraft(null)
      if (activeRunId.current !== runId) return
      resubscribe(runId)
    } catch (error) {
      setNotice(noticeFrom(error))
    } finally {
      pendingGate.current = false
    }
  }

  async function admitRaiseBound(target: GateActionTarget | null = gateDraft, clearDraft = true) {
    const runId = activeRunId.current
    if (!runId || !target || pendingGate.current) return
    if (target.bound === undefined) {
      setStartNotice('That decision is not ready.')
      return
    }
    pendingGate.current = true
    try {
      await client.raiseTheBound(runId, {
        executionId: target.criticExecutionId,
        bound: target.bound,
      })
      setNotice(null)
      setStartNotice(null)
      if (clearDraft) setGateDraft(null)
      if (activeRunId.current !== runId) return
      resubscribe(runId)
    } catch (error) {
      setNotice(noticeFrom(error))
    } finally {
      pendingGate.current = false
    }
  }

  async function openArtifact(executionId: string) {
    const run = nodeRuns[executionId]
    const artifact = run?.artifact
    if (!artifact || !run) return
    await publishArtifact({
      executionId,
      nodeId: run.graphNodeId,
      sha256: artifact.sha256,
      mediaType: artifact.mediaType,
      canonChecked: artifact.meta.canonChecked === 'yes' ? 'yes' : 'no',
    })
  }

  async function publishArtifact(input: {
    executionId: string
    nodeId: string
    sha256: string
    mediaType?: string
    canonChecked: 'yes' | 'no'
  }) {
    const request = ++artifactRequest.current
    if (input.nodeId !== selectedId) armed.current = null
    if (input.nodeId) {
      setSelectedId(input.nodeId)
      setInspectorPane('node')
    }
    setOpened(null)
    const publish = (patch: {
      mediaType: 'text' | 'image'
      text: string
      url: string | null
      width: number
      height: number
      refused: boolean
    }) => {
      if (request !== artifactRequest.current) return
      setOpened({
        executionId: input.executionId,
        nodeId: input.nodeId,
        sha256: input.sha256,
        canonChecked: input.canonChecked,
        ...patch,
      })
    }
    const publishRefused = () =>
      publish({ mediaType: 'text', text: '', url: null, width: 0, height: 0, refused: true })
    try {
      const bytes = await client.readBlob(input.sha256)
      const hash = await digestHex(bytes)
      if (hash !== input.sha256) {
        publishRefused()
        return
      }
      const dims = pngDimensions(bytes)
      if (input.mediaType === pngMediaType) {
        if (!dims) {
          publishRefused()
          return
        }
        publish({
          mediaType: 'image',
          text: '',
          url: pngDataUrl(bytes),
          width: dims.width,
          height: dims.height,
          refused: false,
        })
        return
      }
      if (dims && input.mediaType !== textMediaType) {
        publish({
          mediaType: 'image',
          text: '',
          url: pngDataUrl(bytes),
          width: dims.width,
          height: dims.height,
          refused: false,
        })
        return
      }
      publish({
        mediaType: 'text',
        text: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
        url: null,
        width: 0,
        height: 0,
        refused: false,
      })
    } catch {
      publishRefused()
    }
  }

  async function openCriticOutput(sha256: string) {
    await publishArtifact({
      executionId: gateDraft?.criticExecutionId ?? selectedRuns.at(-1)?.executionId ?? '',
      nodeId: selected?.id ?? '',
      sha256,
      canonChecked: pinnedId !== '' ? 'yes' : 'no',
    })
  }

  async function openSheetArtifact(sha256: string) {
    if (!historySheet) return
    const record = historySheet.records.find((entry) => entry.sha256s.includes(sha256))
    const execution = record?.executionId
      ? historySheet.executions.find((item) => item.id === record.executionId)
      : undefined
    const pin = historySheet.records.find((entry) => entry.kind === 'pin')
    const canonChecked: 'yes' | 'no' = pin?.bibleVersionId ? 'yes' : 'no'
    await publishArtifact({
      executionId: record?.executionId ?? '',
      nodeId: execution?.graphNodeId ?? selectedId ?? '',
      sha256,
      canonChecked,
    })
  }

  async function deleteOpenedArtifact() {
    if (!opened?.sha256) return
    const sha256 = opened.sha256
    try {
      await client.deleteArtifact(sha256)
      setOpened(null)
      setNodeRuns((current) => {
        let changed = false
        const next: Record<string, NodeRun> = {}
        for (const [id, run] of Object.entries(current)) {
          if (run.artifact?.sha256 === sha256) {
            next[id] = { ...run, artifact: null }
            changed = true
          } else {
            next[id] = run
          }
        }
        return changed ? next : current
      })
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  async function persistDocument(): Promise<GraphSave | null> {
    try {
      const saved = await client.save(saveBody(documentRef.current))
      documentRef.current = saved
      persistedKey.current = graphFingerprint(saved)
      setAdoptedDocument(saved)
      setDocument(saved)
      setNotice(null)
      setStartNotice(null)
      remember({ id: saved.id, name: saved.name })
      writeStoredPin(saved.id, pinnedId)
      return saved
    } catch (error) {
      setNotice(noticeFrom(error))
      return null
    }
  }

  async function save() {
    if (saving.current) return
    saving.current = true
    try {
      await persistDocument()
    } finally {
      saving.current = false
    }
  }

  async function openList() {
    if (!(await persistSetTiers())) return
    setPriorRunsOpen(false)
    setRoutesOpen(false)
    setExportOpen(false)
    setRenamingId(null)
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
    setRenamingId(null)
    setListOpen(false)
  }

  async function deleteSavedGraph(id: string) {
    try {
      await client.deleteGraph(id)
      setGraphs((current) => current.filter((graph) => graph.id !== id))
      setDrafts((current) => {
        const next = { ...current }
        delete next[id]
        return next
      })
      if (renamingId === id) setRenamingId(null)
      if (documentRef.current.id === id) {
        activeRunId.current = null
        stashedNodeRuns.current = null
        documentRef.current = emptyDocument
        persistedKey.current = null
        setDocument(emptyDocument)
        setAdoptedDocument(emptyDocument)
        setSelectedId(null)
        setPriorRuns([])
        setPriorRunsPhase('unread')
        setHistorySheet(null)
        setHistoryRunId(null)
        setPriorRunOutcomes(new Map())
        setNodeRuns({})
        setOpened(null)
        setGateDraft(null)
        setPortraitGate(null)
      }
      setNotice(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  async function deletePriorRun(runId: string) {
    try {
      await client.deleteRun(runId)
      setPriorRuns((current) => current.filter((run) => run.id !== runId))
      if (activeRunId.current === runId) {
        activeRunId.current = null
        setNodeRuns({})
        setOpened(null)
        setGateDraft(null)
        setPortraitGate(null)
      }
      setNotice(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  async function openPriorRuns() {
    const graphId = documentRef.current.id
    if (!graphId) return
    if (!(await persistSetTiers())) return
    setListOpen(false)
    setRoutesOpen(false)
    setExportOpen(false)
    setPriorRunsOpen(true)
    setPriorRunsPhase('loading')
    try {
      const next = await client.listRuns(graphId)
      setPriorRuns(next)
      setPriorRunsPhase('ready')
    } catch {
      setPriorRunsPhase('failed')
    }
  }

  function closePriorRuns() {
    setPriorRunsOpen(false)
  }

  async function openPriorRun(runId: string) {
    const liveRuns = nodeRuns
    try {
      const result = await client.openRun(runId)
      stashedNodeRuns.current = liveRuns
      setHistorySheet(result)
      setHistoryRunId(runId)
      setLogFilter('all')
      setLogCollapsed(false)
      setOpenChecklistSeqs(new Set())
      setPriorRunOutcomes((current) => {
        const next = new Map(current)
        next.set(
          runId,
          aggregateExecutionStatus(result.executions.map((item) => item.status)),
        )
        return next
      })
      setPriorRunsOpen(false)
      setNodeRuns(nodeRunsFromOpenRun(result))
      setOpened(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  function closeHistorySheet() {
    if (stashedNodeRuns.current !== null) {
      setNodeRuns(stashedNodeRuns.current)
      stashedNodeRuns.current = null
    }
    setHistorySheet(null)
  }

  async function openRoutes() {
    setListOpen(false)
    setPriorRunsOpen(false)
    setExportOpen(false)
    setRoutesOpen(true)
    setRoutesPhase('loading')
    setCredentialPresent(null)
    setCredentialDraft('')
    try {
      const next = await client.listTierRoutes()
      setTierDrafts(draftsFromRoutes(next.routes))
      setCredentialPresent(next.credentialPresent)
      setCredentialDraft('')
      setRoutesPhase('ready')
    } catch {
      setRoutesPhase('failed')
    }
  }

  async function closeRoutes() {
    if (!(await persistSetTiers())) return
    setRoutesOpen(false)
  }

  async function openExport() {
    if (!(await persistSetTiers())) return
    const runId = activeRunId.current
    if (!runId) return
    try {
      const result = await client.openRun(runId)
      if (!hasExportableAccept(result.records)) return
      setListOpen(false)
      setPriorRunsOpen(false)
      setRoutesOpen(false)
      setExportFailure(null)
      setExportPath('')
      setExportConfirming(false)
      exportRunId.current = runId
      setExportOpen(true)
    } catch {
      // withhold the dialog when the record cannot be read
    }
  }

  function closeExport() {
    setExportOpen(false)
    setExportFailure(null)
    setExportConfirming(false)
    exportRunId.current = null
  }

  async function confirmExport() {
    if (exportConfirming) return
    const directory = exportPath.trim()
    if (directory === '') {
      setExportFailure('Nothing was copied.')
      return
    }
    const runId = exportRunId.current
    if (!runId) return
    setExportFailure(null)
    setExportConfirming(true)
    try {
      await client.exportRun(runId, { runId, directory })
      closeExport()
    } catch (error) {
      if (error instanceof GraphRequestError && error.code === errorCodes.exportFailed) {
        setExportFailure('Nothing was copied.')
        return
      }
      setExportFailure('Nothing was copied.')
    } finally {
      setExportConfirming(false)
    }
  }

  function onExportKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeExport()
      return
    }
    if (exportConfirming) return
    if (event.key !== 'Enter') return
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (target.classList.contains('export-confirm') || target.classList.contains('export-path')) {
      event.preventDefault()
      void confirmExport()
    }
  }

  function onRoutesKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      void closeRoutes()
      return
    }
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (event.key === 'Tab') {
      const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('.tier-stop')]
      const current = target.closest<HTMLElement>('.tier-stop')
      const index = current ? stops.indexOf(current) : -1
      if (index < 0) return
      const next = stops[index + (event.shiftKey ? -1 : 1)]
      if (!next) return
      event.preventDefault()
      next.focus()
      return
    }
    if (event.key !== 'Enter') return
    if (target instanceof HTMLSelectElement) return
    if (target.closest('[data-credential]')) {
      event.preventDefault()
      void storeCredential()
      return
    }
    if (target.closest('[data-clear-credential]')) {
      event.preventDefault()
      void clearCredential()
      return
    }
    const tier = target.closest<HTMLElement>('[data-tier-row]')?.getAttribute('data-tier-row')
    if (!isTierName(tier)) return
    event.preventDefault()
    void sendTier(tier)
  }

  function setRouteNotice(next: Notice | null) {
    tierOwnedNotice.current = next !== null
    setNoticeState(next)
  }

  function tierInput(
    tier: TierName,
    draft: TierDraft,
  ): {
    tier: TierName
    mode: string
    target: string
    concurrency?: number
    model?: string
    imageEndpoint?: ImageDraftEndpoint
  } | null {
    if (draft.mode === '') return null
    const input: {
      tier: TierName
      mode: string
      target: string
      concurrency?: number
      model?: string
      imageEndpoint?: ImageDraftEndpoint
    } = {
      tier,
      mode: draft.mode,
      target: draft.target,
    }
    if (draft.mode === 'local' && draft.model.trim() !== '') input.model = draft.model
    if (draft.mode === 'local' && draft.concurrency.trim() !== '') {
      const concurrency = Number(draft.concurrency)
      if (!Number.isInteger(concurrency) || concurrency < 1) return null
      input.concurrency = concurrency
    }
    if (tier === 'image') input.imageEndpoint = savedImageEndpoint(draft.mode, draft.imageEndpoint)
    return input
  }

  function rememberTier(saved: TierRoute) {
    setTierDrafts((current) => ({
      ...current,
      [saved.tier]: {
        mode: saved.mode,
        target: saved.target,
        concurrency: saved.concurrency === null ? '' : String(saved.concurrency),
        model: saved.model ?? '',
        imageEndpoint: draftImageEndpoint(saved),
      },
    }))
  }

  async function sendTier(
    tier: TierName,
    draft = tierDraftsRef.current[tier],
    keepNotice = false,
  ): Promise<boolean> {
    if (draft.mode === 'local' && routeDraftRefused(draft)) {
      setRouteNotice({ code: errorCodes.invalidRoute, message: 'That route cannot be stored.' })
      return false
    }
    const input = tierInput(tier, draft)
    if (!input) {
      setRouteNotice({ code: errorCodes.invalidRoute, message: 'That route cannot be stored.' })
      return false
    }
    try {
      const saved = await client.setTierRoute(input)
      rememberTier(saved)
      if (!keepNotice) setRouteNotice(null)
      return true
    } catch (error) {
      setRouteNotice(noticeFrom(error))
      return false
    }
  }

  function routeDraftRefused(draft: TierDraft): boolean {
    if (draft.mode !== 'local' || draft.concurrency.trim() === '') return false
    const concurrency = Number(draft.concurrency)
    return !Number.isInteger(concurrency) || concurrency < 1
  }

  function tierDraftKey(): string {
    return JSON.stringify({ drafts: tierDraftsRef.current, secret: credentialDraftRef.current })
  }

  async function writeTierDrafts(): Promise<'saved' | 'retry' | 'failed'> {
    if (!routesOpenRef.current || routesPhaseRef.current !== 'ready') return 'saved'
    const snapshot = tierDraftKey()
    const drafts = tierDraftsRef.current
    if (tierNames.some((tier) => drafts[tier].mode !== '' && routeDraftRefused(drafts[tier]))) {
      setRouteNotice({ code: errorCodes.invalidRoute, message: 'That route cannot be stored.' })
      return 'failed'
    }
    const inputs = tierNames.flatMap((tier) => {
      const input = tierInput(tier, drafts[tier])
      return input ? [input] : []
    })
    if (inputs.length > 0) {
      try {
        const saved = await client.setTierRoutes(inputs)
        if (tierDraftKey() !== snapshot) return 'retry'
        for (const route of saved) rememberTier(route)
      } catch (error) {
        setRouteNotice(noticeFrom(error))
        return tierDraftKey() !== snapshot ? 'retry' : 'failed'
      }
    } else if (tierDraftKey() !== snapshot) return 'retry'
    const secret = credentialDraftRef.current
    if (secret.trim() !== '') {
      const stored = await storeCredential(secret, false, true)
      if (!stored) {
        if (credentialDraftRef.current !== secret && credentialDraftRef.current.trim() !== '') return 'retry'
        return 'failed'
      }
      if (credentialDraftRef.current.trim() !== '') return 'retry'
    }
    return 'saved'
  }

  async function writeSetTiers(): Promise<boolean> {
    if (!routesOpenRef.current || routesPhaseRef.current !== 'ready') return true
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const result = await writeTierDrafts()
      if (result === 'retry') continue
      if (result === 'failed') return false
      if (tierOwnedNotice.current && noticeRef.current && routePanelNotice(noticeRef.current)) setRouteNotice(null)
      return true
    }
    return false
  }

  async function persistSetTiers(): Promise<boolean> {
    if (routesPersist.current) return routesPersist.current
    const run = writeSetTiers()
    routesPersist.current = run
    try {
      return await run
    } finally {
      if (routesPersist.current === run) routesPersist.current = null
    }
  }

  async function storeCredential(
    secret = credentialDraftRef.current,
    emptyIsError = true,
    keepNotice = false,
  ): Promise<boolean> {
    if (secret.trim() === '') {
      if (!emptyIsError) return true
      setRouteNotice({ code: errorCodes.invalidCredential, message: 'That credential cannot be stored.' })
      return false
    }
    try {
      await client.setOpenRouterCredential(secret)
      if (credentialDraftRef.current === secret) {
        credentialDraftRef.current = ''
        setCredentialDraft('')
      }
      setCredentialPresent(true)
      if (!keepNotice) setRouteNotice(null)
      return true
    } catch (error) {
      setRouteNotice(noticeFrom(error))
      return false
    }
  }

  async function clearCredential() {
    try {
      await client.clearOpenRouterCredential()
      setCredentialPresent(false)
      setCredentialDraft('')
      setRouteNotice(null)
    } catch (error) {
      setRouteNotice(noticeFrom(error))
    }
  }

  function changeTierDraft(tier: TierName, patch: Partial<TierDraft>) {
    setTierDrafts((current) => ({ ...current, [tier]: { ...current[tier], ...patch } }))
  }

  async function reopen(id: string) {
    try {
      const opened = await client.open(id)
      documentRef.current = opened
      persistedKey.current = graphFingerprint(opened)
      setAdoptedDocument(opened)
      dragFrom.current = null
      armed.current = null
      setDocument(opened)
      setSelectedId(null)
      setNotice(null)
      await restoreBible(id)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  async function restoreBible(graphId: string) {
    let known = versionsRef.current
    try {
      const next = await client.listBibleVersions()
      const same =
        known.length === next.length &&
        known.every(
          (item, index) =>
            item.id === next[index]?.id && item.label === next[index]?.label && item.sha256 === next[index]?.sha256,
        )
      if (!same) {
        known = next
        versionsRef.current = known
        setVersions(known)
        setBiblePhase('ready')
      }
    } catch {
      // Keep the versions already on screen.
    }
    const stored = readStoredPin(graphId)
    if (stored !== null && (stored === '' || known.some((item) => item.id === stored))) {
      await selectBibleVersion(stored)
      return
    }
    try {
      const runs = await client.listRuns(graphId)
      for (const run of runs) {
        const opened = await client.openRun(run.id)
        const pin = opened.records.find((entry) => entry.kind === 'pin')
        const id = pin?.bibleVersionId ?? null
        if (id && known.some((item) => item.id === id)) {
          await selectBibleVersion(id)
          return
        }
      }
      await selectBibleVersion('')
    } catch {
      // Leave the selection already on the canvas.
    }
  }

  async function rename(id: string) {
    try {
      const opened = await client.open(id)
      const saved = await client.save(renameBody(opened, drafts[id] ?? ''))
      remember({ id: saved.id, name: saved.name })
      if (documentRef.current.id === id) {
        documentRef.current = saved
        persistedKey.current = graphFingerprint(saved)
        setAdoptedDocument(saved)
        setDocument(saved)
      }
      setRenamingId(null)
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
    if (id !== selectedId) armed.current = null
    placeFocusId.current = id
    setSelectedId(id)
    setInspectorPane('node')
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
    setInspectorPane('node')
    if (selectedId === id) {
      globalThis.document.querySelector<HTMLElement>('.inspector .field-control')?.focus()
      return
    }
    focusFields.current = true
    if (id !== selectedId) armed.current = null
    setSelectedId(id)
    setInspectorPane('node')
  }

  function onFlowKeyDownCapture(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown' && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    event.stopPropagation()
  }

  function onFlowKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter') recentConnection.current = ''
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    const node = target.classList.contains('react-flow__node')
      ? target
      : target.closest('.react-flow__handle')?.closest('.react-flow__node')
    if (!(node instanceof HTMLElement)) return
    const id = node.getAttribute('data-id')
    if (!id) return
    if (event.key === 'Tab') {
      const nodes = [...globalThis.document.querySelectorAll<HTMLElement>('.react-flow__node')]
      const index = nodes.indexOf(node)
      const next = nodes[index + (event.shiftKey ? -1 : 1)]
      if (index < 0 || !next) return
      event.preventDefault()
      next.focus()
      return
    }
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (!selectedId || selectedId === id) {
      openInspector(id)
      return
    }
    if (isCriticNode(selectedId)) {
      const stored = aimCritic(selectedId, id)
      if (stored) armed.current = null
      return
    }
    const source = documentRef.current.nodes.find((item) => item.id === selectedId)
    const destination = documentRef.current.nodes.find((item) => item.id === id)
    const stored = storeEdge(selectedId, portId(source?.typeId, 'out'), id, portId(destination?.typeId, 'in'))
    if (stored) armed.current = null
  }

  function onFlowPointerDown() {
    recentConnection.current = ''
  }

  function onFlowMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    const handle = handleFrom(event.target)
    if (!handle?.classList.contains('source')) return
    const nodeId = handle.getAttribute('data-nodeid')
    const port = handle.getAttribute('data-handleid')
    if (!nodeId || port === null) return
    dragFrom.current = { nodeId, portId: port }
  }

  function onFlowMouseUp(event: ReactMouseEvent<HTMLDivElement>) {
    const from = dragFrom.current
    dragFrom.current = null
    if (!from) return
    if (isCriticNode(from.nodeId)) {
      const nodeId = nodeIdFrom(event.target)
      if (!nodeId || nodeId === from.nodeId) return
      gestureAimed.current = true
      queueMicrotask(() => {
        gestureAimed.current = false
      })
      armed.current = null
      aimCritic(from.nodeId, nodeId)
      return
    }
    const handle = handleFrom(event.target)
    if (!handle?.classList.contains('target')) return
    const nodeId = handle.getAttribute('data-nodeid')
    const port = handle.getAttribute('data-handleid')
    if (!nodeId || port === null) return
    armed.current = null
    storeEdge(from.nodeId, from.portId, nodeId, port)
  }

  const onFlowNodesChange: OnNodesChange<CardNode> = (changes) => {
    onNodesChange(changes)
    const settled = changes.getByType('position').flatMap((change) => {
      if (change.dragging !== false || !change.position) return []
      return [{ id: change.id, position: change.position }]
    })
    if (settled.length === 0) return
    writePositions(settled)
  }

  function onNodeDragStop(_event: MouseEvent | TouchEvent, _node: CardNode, nodes: CardNode[]) {
    writePositions(nodes.map((node) => ({ id: node.id, position: node.position })))
  }

  function writePositions(movedNodes: readonly { id: string; position: { x: number; y: number } }[]) {
    const moved = new Map(movedNodes.map((node) => [node.id, node.position]))
    const current = documentRef.current
    let changed = false
    const nextNodes = current.nodes.map((node) => {
      const position = moved.get(node.id)
      if (!position || (position.x === node.position.x && position.y === node.position.y)) return node
      changed = true
      return { ...node, position: { x: position.x, y: position.y } }
    })
    if (!changed) return
    const next = { ...current, nodes: nextNodes }
    documentRef.current = next
    setDocument(next)
  }

  function onSourceClick(nodeId: string, portId: string) {
    if (justAimed.current) return
    const from = armed.current
    if (from && from.nodeId !== nodeId && isCriticNode(from.nodeId)) {
      armed.current = null
      aimCritic(from.nodeId, nodeId)
      return
    }
    armed.current = { nodeId, portId }
    setSelectedId(nodeId)
    setInspectorPane('node')
  }

  function onTargetClick(nodeId: string, portId: string) {
    if (justAimed.current) return
    const from = armed.current
    if (!from) return
    armed.current = null
    if (isCriticNode(from.nodeId)) {
      aimCritic(from.nodeId, nodeId)
      return
    }
    storeEdge(from.nodeId, from.portId, nodeId, portId)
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

  function portId(typeId: string | undefined, direction: 'in' | 'out'): string {
    if (!typeId) return ''
    return types.find((entry) => entry.typeId === typeId)?.ports.find((port) => port.direction === direction)?.id ?? ''
  }

  function clearEdgeNotice() {
    setNoticeState((current) => {
      if (current?.code !== errorCodes.edgeRefused) return current
      tierOwnedNotice.current = false
      return null
    })
  }

  function isCriticNode(nodeId: string): boolean {
    const node = documentRef.current.nodes.find((item) => item.id === nodeId)
    if (!node) return false
    const entry = types.find((item) => item.typeId === node.typeId)
    return entry != null && entry.targetMediaType !== null
  }

  function aimCritic(criticId: string, targetId: string): boolean {
    const current = documentRef.current
    const critic = current.nodes.find((node) => node.id === criticId)
    if (!critic) return false
    const nodes = current.nodes.map((node) =>
      node.id === criticId ? { ...node, config: { ...node.config, targetNodeId: targetId } } : node,
    )
    const message = refusedCriticTarget(nodes, types)
    if (message) {
      setNotice({ code: errorCodes.edgeRefused, message })
      return false
    }
    justAimed.current = true
    queueMicrotask(() => {
      justAimed.current = false
    })
    const next = { ...current, nodes }
    documentRef.current = next
    setDocument(next)
    if (targetId !== selectedId) armed.current = null
    setSelectedId(targetId)
    setInspectorPane('node')
    clearEdgeNotice()
    return true
  }

  function storeEdge(sourceId: string, sourcePort: string, targetId: string, targetPort: string): boolean {
    const key = `${sourceId}\0${sourcePort}\0${targetId}\0${targetPort}`
    if (recentConnection.current === key) return true
    const current = documentRef.current
    const edge = {
      id: crypto.randomUUID().toLowerCase(),
      source: sourceId,
      sourcePort,
      target: targetId,
      targetPort,
    }
    const message = refusedDataEdge(current.nodes, [...current.edges, edge], types)
    if (message) {
      setNotice({ code: errorCodes.edgeRefused, message })
      return false
    }
    recentConnection.current = key
    const next = { ...current, edges: [...current.edges, edge] }
    documentRef.current = next
    setDocument(next)
    if (targetId !== selectedId) armed.current = null
    setSelectedId(targetId)
    setInspectorPane('node')
    clearEdgeNotice()
    return true
  }

  async function storeVersion() {
    try {
      await client.storeBibleVersion({ label: bibleLabel, text: bibleText })
      const next = await client.listBibleVersions()
      setVersions(next)
      setBiblePhase('ready')
      setNotice(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  async function deleteBibleVersion() {
    if (!pinnedId) return
    try {
      await client.deleteBibleVersion(pinnedId)
      const next = await client.listBibleVersions()
      setVersions(next)
      setBiblePhase('ready')
      setPinnedId('')
      setBibleLabel('')
      setBibleText('')
      if (documentRef.current.id) writeStoredPin(documentRef.current.id, '')
      setNotice(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  function deleteSelectedNode() {
    if (!selectedId) return
    const targetId = selectedId
    const current = documentRef.current
    const nextNodes = current.nodes
      .filter((node) => node.id !== targetId)
      .map((node) => {
        if (node.config.targetNodeId !== targetId) return node
        const config = { ...node.config }
        delete config.targetNodeId
        return { ...node, config }
      })
    const nextEdges = current.edges.filter((edge) => edge.source !== targetId && edge.target !== targetId)
    const next = { ...current, nodes: nextNodes, edges: nextEdges }
    documentRef.current = next
    setDocument(next)
    armed.current = null
    setSelectedId(null)
    setGateDraft(null)
    if (opened?.nodeId === targetId) setOpened(null)
    clearEdgeNotice()
  }

  async function selectBibleVersion(nextId: string, remember = false) {
    const known = versionsRef.current
    const resolved = nextId !== '' && !known.some((item) => item.id === nextId) ? '' : nextId
    setPinnedId(resolved)
    const graphId = documentRef.current.id
    if (remember && graphId) writeStoredPin(graphId, resolved)
    const request = ++bibleReadRequest.current
    if (resolved === '') {
      setBibleLabel('')
      setBibleText('')
      return
    }
    const version = known.find((item) => item.id === resolved)
    if (!version) return
    setBibleLabel(version.label)
    try {
      const bytes = await client.readBlob(version.sha256)
      if (request !== bibleReadRequest.current) return
      setBibleText(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    } catch {
      if (request !== bibleReadRequest.current) return
      setBibleText('')
    }
  }

  async function uploadNodeImage(nodeId: string, file: File) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (!hasPngSignature(bytes) && !hasJpegSignature(bytes)) {
        setNotice({ code: errorCodes.invalidBlob, message: 'The image file is not a PNG or JPEG.' })
        return
      }
      const stored = await client.storeImage(bytes)
      const node = documentRef.current.nodes.find((item) => item.id === nodeId)
      if (!node) return
      commitConfig(nodeId, { ...node.config, sha256: stored.sha256 })
      if (hasPngSignature(bytes)) {
        setNodeImagePreview({ sha256: stored.sha256, url: pngDataUrl(bytes) })
      }
      setNotice(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  function clearNodeImage(nodeId: string) {
    const node = documentRef.current.nodes.find((item) => item.id === nodeId)
    if (!node) return
    const config = { ...node.config }
    delete config.sha256
    commitConfig(nodeId, config)
    setNodeImagePreview(null)
  }

  async function uploadExemplar(file: File) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      await client.storeExemplar(bytes)
      const next = await client.listExemplars()
      setExemplars(next)
      setExemplarPhase('ready')
      setNotice(null)
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  function toggleExemplar(sha256: string) {
    if (shown.includes(sha256)) {
      setShown((current) => current.filter((item) => item !== sha256))
      return
    }
    setInspectorPane('exemplar')
    setShown((current) => (current.includes(sha256) ? current : [...current, sha256]))
  }

  async function removeExemplar(sha256: string) {
    try {
      await client.deleteExemplar(sha256)
      setExemplars((current) => current.filter((item) => item.sha256 !== sha256))
      setPreviews((current) => current.filter((preview) => preview.sha256 !== sha256))
    } catch (error) {
      setNotice(noticeFrom(error))
    }
  }

  function commitConfig(nodeId: string, config: Record<string, unknown>) {
    const current = documentRef.current
    const nodes = current.nodes.map((node) => (node.id === nodeId ? { ...node, config } : node))
    const message = refusedCriticTarget(nodes, types)
    if (message) {
      setNotice({ code: errorCodes.edgeRefused, message })
      return
    }
    const next = { ...current, nodes }
    documentRef.current = next
    setDocument(next)
    clearEdgeNotice()
  }

  function changeField(key: string, value: string) {
    if (gateDraft) {
      if (key === 'checklist' || key === 'bound' || key === 'targetNodeId') return
      setGateDraft({ ...gateDraft, targetConfig: { ...gateDraft.targetConfig, [key]: value } })
      return
    }
    if (!selectedId) return
    const node = documentRef.current.nodes.find((item) => item.id === selectedId)
    if (!node) return
    commitConfig(selectedId, { ...node.config, [key]: value })
  }

  function changeBound(text: string) {
    if (text !== '' && text !== '0' && !/^[1-9]\d*$/.test(text)) {
      setEditGeneration((generation) => generation + 1)
      return
    }
    if (gateDraft) {
      setGateDraft({
        ...gateDraft,
        bound: text === '' ? undefined : Number(text),
      })
      return
    }
    if (!selectedId) return
    const node = documentRef.current.nodes.find((item) => item.id === selectedId)
    if (!node) return
    const config = { ...node.config }
    if (text === '') delete config.bound
    else config.bound = Number(text)
    commitConfig(selectedId, config)
  }

  function writeChecklist(items: ChecklistItem[]) {
    if (selectedId) {
      const node = documentRef.current.nodes.find((item) => item.id === selectedId)
      if (node) commitConfig(selectedId, { ...node.config, checklist: items })
    }
    if (gateDraft) setGateDraft({ ...gateDraft, checklist: items })
  }

  function writeStringArray(key: string, items: string[]) {
    if (gateDraft) {
      setGateDraft({ ...gateDraft, targetConfig: { ...gateDraft.targetConfig, [key]: items } })
      return
    }
    if (!selectedId) return
    const node = documentRef.current.nodes.find((item) => item.id === selectedId)
    if (!node) return
    const schema = types.find((entry) => entry.typeId === node.typeId)?.configSchema
    const required = Array.isArray(schema?.required) ? schema.required : []
    const next = { ...node.config }
    if (items.length === 0 && !required.includes(key)) delete next[key]
    else next[key] = items
    commitConfig(selectedId, next)
  }

  function writeBoolean(key: string, checked: boolean) {
    const apply = (config: Record<string, unknown>) => {
      const next = { ...config }
      if (checked) next[key] = true
      else delete next[key]
      return next
    }
    if (gateDraft) {
      setGateDraft({ ...gateDraft, targetConfig: apply(gateDraft.targetConfig) })
      return
    }
    if (!selectedId) return
    const node = documentRef.current.nodes.find((item) => item.id === selectedId)
    if (!node) return
    commitConfig(selectedId, apply(node.config))
  }

  function writeIntegerProperty(key: string, property: string, text: string, properties: readonly string[]) {
    if (text !== '' && text !== '0' && !/^-?(?:0|[1-9]\d*)$/.test(text)) {
      setEditGeneration((generation) => generation + 1)
      return
    }
    const apply = (config: Record<string, unknown>) => {
      const current = isRecord(config[key]) ? { ...config[key] } : {}
      if (text === '') delete current[property]
      else current[property] = Number(text)
      const next = { ...config }
      if (properties.some((name) => Object.hasOwn(current, name))) next[key] = current
      else delete next[key]
      return next
    }
    if (gateDraft) {
      setGateDraft({ ...gateDraft, targetConfig: apply(gateDraft.targetConfig) })
      return
    }
    if (!selectedId) return
    const node = documentRef.current.nodes.find((item) => item.id === selectedId)
    if (!node) return
    commitConfig(selectedId, apply(node.config))
  }

  const message = listOpen ? listMessage(listPhase, graphs.length) : null
  const priorRunsMessage = priorRunsOpen
    ? listMessage(priorRunsPhase, priorRuns.length, 'No prior Runs.')
    : null
  const historyPin = historySheet?.records.find((entry) => entry.kind === 'pin') ?? null
  const historyBible =
    historyPin?.bibleVersionId != null
      ? versions.find((version) => version.id === historyPin.bibleVersionId) ?? null
      : null
  const typeIds = types.map((entry) => entry.typeId)
  const selected = document.nodes.find((node) => node.id === selectedId) ?? null
  const selectedImageSha =
    selected?.typeId === 'game.image' && typeof selected.config.sha256 === 'string' ? selected.config.sha256 : ''
  useEffect(() => {
    if (!/^[0-9a-f]{64}$/.test(selectedImageSha)) {
      setNodeImagePreview(null)
      return
    }
    let cancelled = false
    void client
      .readBlob(selectedImageSha)
      .then((bytes) => {
        if (cancelled || !hasPngSignature(bytes)) return
        setNodeImagePreview({ sha256: selectedImageSha, url: pngDataUrl(bytes) })
      })
      .catch(() => {
        if (!cancelled) setNodeImagePreview(null)
      })
    return () => {
      cancelled = true
    }
  }, [client, selectedImageSha])
  const selectedIsImageOutput = selected !== null && isImageOutputNode(types, selected.typeId)
  const runsByNode = new Map<string, NodeRun[]>()
  for (const run of Object.values(nodeRuns)) {
    const runs = runsByNode.get(run.graphNodeId)
    if (runs) runs.push(run)
    else runsByNode.set(run.graphNodeId, [run])
  }
  const selectedRuns = selected ? runsByNode.get(selected.id) ?? [] : []
  const selectedType = selected ? types.find((entry) => entry.typeId === selected.typeId) : undefined
  const canRerollSelected = selectedType != null && selectedType.targetMediaType == null && rerollablePorts(selectedType)
  const selectedStatus = aggregateExecutionStatus(selectedRuns.map((run) => run.status))
  const selectedGate =
    selectedType?.targetMediaType != null &&
    (selectedStatus === 'waiting for approval' || selectedStatus === 'needs decision')
  const selectedWaitingApproval =
    selectedType?.targetMediaType != null && selectedStatus === 'waiting for approval'
  const selectedNeedsDecision =
    selectedType?.targetMediaType != null && selectedStatus === 'needs decision'
  const selectedIdleAfterReject =
    selectedType?.targetMediaType != null && selectedStatus === 'idle' && gateDraft !== null
  const selectedRunKey = selectedRuns.map((run) => `${run.executionId}:${run.status}`).join('|')
  const shouldLoadGateDraft =
    selectedGate || (selectedType?.targetMediaType != null && selectedStatus === 'idle')
  useEffect(() => {
    if (!shouldLoadGateDraft) {
      setChecklistRows((current) => (current.length === 0 ? current : []))
      setChecklistRounds((current) => (current.length === 0 ? current : []))
      setGateDraft((current) => (current === null ? current : null))
      return
    }
    const runId = activeRunId.current
    if (!runId) return
    let cancelled = false
    const ids = new Set(
      selectedRuns.filter((run) => run.status === selectedStatus).map((run) => run.executionId),
    )
    void client
      .openRun(runId)
      .then((result) => {
        if (cancelled) return
        if (selectedGate) {
          const rounds = buildChecklistRounds(result.records, ids)
          setChecklistRounds(rounds)
          const lastParsed = [...rounds].reverse().find((round) => round.rows !== null)
          setChecklistRows(lastParsed?.rows ?? [])
        } else {
          setChecklistRounds([])
          setChecklistRows([])
        }
        const refuseGateDraft = () => {
          setGateDraft(null)
          if (selectedStatus === 'needs decision' || selectedStatus === 'waiting for approval') {
            setStartNotice('Decision controls could not be loaded.')
          }
        }
        const plan = planFromSnapshot(result.snapshot)
        const parentId = selected?.id ?? ''
        const criticIds = [...ids].sort(
          (a, b) => executionChildIndex(a, parentId) - executionChildIndex(b, parentId),
        )
        const built: GateDraft[] = []
        for (const criticId of criticIds) {
          const critic = plan?.find((execution) => execution.id === criticId)
          if (!critic) continue
          const targetKey = critic.config.targetNodeId
          if (typeof targetKey !== 'string' || targetKey === '') continue
          const target =
            plan?.find((execution) => execution.id === targetKey) ??
            plan?.find((execution) => execution.graphNodeId === targetKey)
          if (!target) continue
          const finished = result.records
            .filter(
              (record) =>
                (record.kind === 'node-finished' || record.kind === 'cache-hit') &&
                record.executionId === target.id,
            )
            .at(-1)
          const sha256 = finished?.sha256s.length === 1 ? finished.sha256s[0] ?? null : null
          const graphCritic = documentRef.current.nodes.find((node) => node.id === critic.graphNodeId)
          const liveChecklist = graphCritic ? checklistItems(graphCritic.config.checklist) : []
          built.push({
            targetExecutionId: target.id,
            criticExecutionId: critic.id,
            targetConfig: { ...target.config },
            checklist: liveChecklist.length > 0 ? liveChecklist : checklistItems(critic.config.checklist),
            bound: typeof critic.config.bound === 'number' ? critic.config.bound : undefined,
            sha256,
            targetTypeId: target.typeId,
            siblings: [],
          })
        }
        const first = built[0]
        if (!first) {
          refuseGateDraft()
          return
        }
        if (selectedStatus === 'idle') {
          if (!first.sha256) {
            setGateDraft(null)
            return
          }
          const latestGate = result.records
            .filter(
              (record) =>
                record.kind === 'gate-decision' && first.sha256 !== null && record.sha256s.includes(first.sha256),
            )
            .at(-1)
          if (latestGate?.action !== 'reject') {
            setGateDraft(null)
            return
          }
        }
        if (selectedStatus === 'waiting for approval') {
          setAcceptedKeys((current) => {
            const next = new Set(current)
            let changed = false
            for (const item of built) {
              if (!item.sha256) continue
              const latest = result.records
                .filter(
                  (record) => record.kind === 'gate-decision' && record.sha256s.includes(item.sha256 ?? ''),
                )
                .at(-1)
              if (latest?.action !== 'accept') continue
              const key = `${item.targetExecutionId}:${item.sha256}`
              if (next.has(key)) continue
              next.add(key)
              changed = true
            }
            return changed ? next : current
          })
          setAcceptedCriticIds((current) => {
            const next = new Set(current)
            let changed = false
            for (const item of built) {
              if (!item.sha256) continue
              const latest = result.records
                .filter(
                  (record) => record.kind === 'gate-decision' && record.sha256s.includes(item.sha256 ?? ''),
                )
                .at(-1)
              if (latest?.action !== 'accept') continue
              if (next.has(item.criticExecutionId)) continue
              next.add(item.criticExecutionId)
              changed = true
            }
            return changed ? next : current
          })
        }
        setStartNotice((current) =>
          current === 'Decision controls could not be loaded.' ? null : current,
        )
        setGateDraft({ ...first, siblings: built.slice(1) })
      })
      .catch(() => {
        if (!cancelled) {
          setChecklistRounds([])
          setChecklistRows([])
          setGateDraft(null)
          if (selectedStatus === 'needs decision' || selectedStatus === 'waiting for approval') {
            setStartNotice('Decision controls could not be loaded.')
          }
        }
      })
    return () => {
      cancelled = true
    }
  }, [client, selectedGate, selectedRunKey, selectedStatus, shouldLoadGateDraft])
  const selectedSchema = selectedType?.configSchema
  const fields = inspectorFields(selected?.typeId, selectedSchema)
  const gateTargetType = gateDraft ? types.find((entry) => entry.typeId === gateDraft.targetTypeId) : undefined
  const gateTargetFields = schemaFields(gateTargetType?.configSchema)
  const portraitCriticNodeIds =
    selected?.typeId === 'game.portrait'
      ? new Set(
          document.nodes
            .filter((node) => {
              const entry = types.find((item) => item.typeId === node.typeId)
              return entry?.targetMediaType != null && node.config.targetNodeId === selected.id
            })
            .map((node) => node.id),
        )
      : new Set<string>()
  const portraitCriticRuns =
    portraitCriticNodeIds.size > 0
      ? Object.values(nodeRuns).filter((run) => portraitCriticNodeIds.has(run.graphNodeId))
      : []
  const portraitGateActive =
    selected?.typeId === 'game.portrait' &&
    portraitCriticRuns.some((run) => run.status === 'waiting for approval' || run.status === 'needs decision')
  const portraitGateKey =
    selected?.typeId === 'game.portrait'
      ? [
          selected.id,
          ...selectedRuns.map((run) => `${run.executionId}:${run.status}:${run.artifact?.sha256 ?? ''}`),
          ...portraitCriticRuns.map((run) => `${run.executionId}:${run.status}:${run.delta ?? ''}`),
        ].join('|')
      : ''
  useEffect(() => {
    if (!portraitGateActive || !selected) {
      setPortraitGate((current) => (current === null ? current : null))
      return
    }
    const runId = activeRunId.current
    if (!runId) {
      setPortraitGate(null)
      return
    }
    const parentNode = selected
    let cancelled = false
    void client
      .openRun(runId)
      .then(async (result) => {
        if (cancelled) return
        const plan = planFromSnapshot(result.snapshot) ?? []
        const planById = new Map(plan.map((item) => [item.id, item]))
        const execById = new Map(result.executions.map((item) => [item.id, item]))
        const childIdSet = new Set<string>()
        for (const item of plan) {
          if (item.graphNodeId === parentNode.id) childIdSet.add(item.id)
        }
        for (const run of runsFor(nodeRuns, parentNode.id)) {
          childIdSet.add(run.executionId)
        }
        for (const exec of result.executions) {
          if (exec.graphNodeId === parentNode.id) childIdSet.add(exec.id)
        }
        const sortedIds = [...childIdSet].sort(
          (a, b) => executionChildIndex(a, parentNode.id) - executionChildIndex(b, parentNode.id),
        )
        const pin = result.records.find((record) => record.kind === 'pin')
        const defaultCanon: 'yes' | 'no' = pin?.bibleVersionId ? 'yes' : 'no'
        const configuredEmotions = Array.isArray(parentNode.config.emotions)
          ? parentNode.config.emotions.filter((item): item is string => typeof item === 'string')
          : []
        const children: PortraitGateChild[] = await Promise.all(
          sortedIds.map(async (childId) => {
            const index = executionChildIndex(childId, parentNode.id)
            const planChild = planById.get(childId)
            const liveRun = nodeRuns[childId]
            const openExec = execById.get(childId)
            const status = liveRun?.status ?? openExec?.status ?? 'idle'
            const finished = result.records
              .filter(
                (record) =>
                  (record.kind === 'node-finished' || record.kind === 'cache-hit') &&
                  record.executionId === childId,
              )
              .at(-1)
            const sha256 =
              liveRun?.artifact?.sha256 ??
              (finished?.sha256s.length === 1 ? finished.sha256s[0] ?? null : null)
            const canonChecked: 'yes' | 'no' = liveRun?.artifact
              ? liveRun.artifact.meta.canonChecked === 'yes'
                ? 'yes'
                : 'no'
              : defaultCanon
            const metaEmotion = liveRun?.artifact?.meta.emotion
            const emotion =
              typeof metaEmotion === 'string' && metaEmotion !== ''
                ? metaEmotion
                : typeof planChild?.meta.emotion === 'string' && planChild.meta.emotion !== ''
                  ? planChild.meta.emotion
                  : typeof planChild?.config.emotion === 'string' && planChild.config.emotion !== ''
                    ? planChild.config.emotion
                    : configuredEmotions[index] ??
                      (index === Number.MAX_SAFE_INTEGER ? childId : String(index))
            const critic = plan.find(
              (item) =>
                types.some((entry) => entry.typeId === item.typeId && entry.targetMediaType != null) &&
                item.config.targetNodeId === childId,
            )
            const criticLive = critic ? nodeRuns[critic.id] : undefined
            const criticOpen = critic ? execById.get(critic.id) : undefined
            const criticStatus = criticLive?.status ?? criticOpen?.status ?? null
            const checklistMatch = critic
              ? result.records
                  .filter((record) => record.kind === 'checklist-result' && record.executionId === critic.id)
                  .at(-1)
              : undefined
            const verified = sha256 ? await verifyPortraitPng(client, sha256) : null
            return {
              index,
              emotion,
              status,
              targetExecutionId: childId,
              criticExecutionId: critic?.id ?? '',
              targetConfig: planChild ? { ...planChild.config } : {},
              checklist: critic ? checklistItems(critic.config.checklist) : [],
              bound: critic && typeof critic.config.bound === 'number' ? critic.config.bound : undefined,
              criticStatus,
              checklistRows: checklistMatch?.rows ?? [],
              sha256,
              canonChecked,
              url: verified?.url ?? null,
              width: verified?.width ?? 0,
              height: verified?.height ?? 0,
              refused: sha256 !== null && verified === null,
            }
          }),
        )
        if (!cancelled) {
          setStartNotice((current) =>
            current === 'Decision controls could not be loaded.' ? null : current,
          )
          setPortraitGate({ nodeId: parentNode.id, children })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPortraitGate(null)
          setStartNotice('Decision controls could not be loaded.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [client, portraitGateActive, portraitGateKey])
  sourceClickRef.current = onSourceClick
  targetClickRef.current = onTargetClick
  openArtifactRef.current = (executionId) => {
    void openArtifact(executionId)
  }
  useEffect(() => {
    const adopt = adoptedDocument === document
    setRfNodes((existing) =>
      mergeFlowNodes(
        existing,
        document.nodes.map((node) =>
          cardNode(
            node,
            runsFor(nodeRuns, node.id),
            types,
            node.id === selectedId,
            emitSourceClick,
            emitTargetClick,
            emitOpenArtifact,
            acceptedCriticIds,
          ),
        ),
        adopt,
      ),
    )
    if (adopt) setAdoptedDocument(null)
  }, [acceptedCriticIds, adoptedDocument, document, emitOpenArtifact, emitSourceClick, emitTargetClick, nodeRuns, selectedId, setRfNodes, types])
  useEffect(() => {
    setRfEdges((existing) => mergeFlowEdges(existing, document.edges))
  }, [document.edges, setRfEdges])
  const returnStrokes = document.nodes.flatMap((node) => {
    const entry = types.find((item) => item.typeId === node.typeId)
    const targetId = node.config.targetNodeId
    if (!entry || entry.targetMediaType === null || typeof targetId !== 'string' || targetId === '') return []
    const target = document.nodes.find((item) => item.id === targetId)
    if (!target) return []
    const critic = rfNodes.find((item) => item.id === node.id)
    const criticX = critic?.position.x ?? node.position.x
    const criticY = critic?.position.y ?? node.position.y
    const criticWidth = critic?.measured?.width ?? cardWidth
    const criticHeight = critic?.measured?.height ?? cardHeight
    const aimed = rfNodes.find((item) => item.id === target.id)
    const aimedX = aimed?.position.x ?? target.position.x
    const aimedY = aimed?.position.y ?? target.position.y
    const aimedWidth = aimed?.measured?.width ?? cardWidth
    const aimedHeight = aimed?.measured?.height ?? cardHeight
    return [
      {
        id: node.id,
        targetId,
        x1: criticX + criticWidth / 2,
        y1: criticY + criticHeight,
        x2: aimedX + aimedWidth / 2,
        y2: aimedY + aimedHeight / 2,
      },
    ]
  })

  return (
    <div className="shell">
      {/* ── Top Bar ─────────────────────────────────────────────── */}
      <header className="topbar toolbar">
        <span className="save-badge" data-document-id={document.id ?? ''}>
          {document.id ? document.name ?? document.id.slice(0, 8) : 'Unsaved'}
        </span>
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
        <div className="topbar-popover-anchor">
          <button
            type="button"
            className="graphs-open"
            ref={graphsButtonRef}
            aria-expanded={listOpen}
            onClick={() => (listOpen ? closeList() : void openList())}
          >
            Graphs
          </button>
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
              <div className="panel-header">
                <span className="panel-title">Graphs</span>
                <button
                  type="button"
                  className="panel-close"
                  aria-label="Close"
                  onClick={() => closeList()}
                >
                  ×
                </button>
              </div>
              {message ? <p className="graphs-message">{message}</p> : null}
              {listPhase === 'ready' && graphs.length > 0 ? (
                <ul className="graph-list">
                  {graphs.map((graph) => {
                    const isRenaming = renamingId === graph.id
                    return (
                      <li className="graph-row" key={graph.id}>
                        {isRenaming ? (
                          <>
                            <input
                              className="name-field"
                              aria-label={`Rename ${graph.name}`}
                              placeholder="Graph name"
                              autoFocus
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
                                  setRenamingId(null)
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="row-rename-confirm"
                              data-graph-rename-confirm
                              aria-label={`Confirm rename ${graph.name}`}
                              onClick={() => void rename(graph.id)}
                            >
                              ✓
                            </button>
                          </>
                        ) : (
                          <>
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
                            <button
                              type="button"
                              className="row-rename-open"
                              data-graph-rename
                              aria-label={`Rename ${graph.name}`}
                              onClick={() => setRenamingId(graph.id)}
                            >
                              ✎
                            </button>
                            <button
                              type="button"
                              className="row-delete"
                              data-graph-delete
                              aria-label={`Delete ${graph.name}`}
                              onClick={() => void deleteSavedGraph(graph.id)}
                            >
                              ×
                            </button>
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="topbar-popover-anchor">
          <button
            type="button"
            className="prior-runs-open"
            ref={priorRunsButtonRef}
            aria-expanded={priorRunsOpen}
            disabled={!document.id}
            onClick={() => (priorRunsOpen ? closePriorRuns() : void openPriorRuns())}
          >
            Prior runs
          </button>
          {priorRunsOpen ? (
            <div
              className="prior-runs-panel"
              role="dialog"
              aria-label="Prior runs"
              tabIndex={-1}
              ref={priorRunsPanelRef}
              data-list-phase={priorRunsPhase}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.preventDefault()
                closePriorRuns()
              }}
            >
              <div className="panel-header">
                <span className="panel-title">Prior runs</span>
                <button
                  type="button"
                  className="panel-close"
                  aria-label="Close"
                  onClick={() => closePriorRuns()}
                >
                  ×
                </button>
              </div>
              {priorRunsMessage ? <p className="graphs-message">{priorRunsMessage}</p> : null}
              {priorRunsPhase === 'ready' && priorRuns.length > 0 ? (
                <ul className="prior-run-list">
                  {priorRuns.map((run) => {
                    const fullTitle = priorRunTitle(run)
                    const tone = priorRunTone(priorRunOutcomes.get(run.id))
                    const active = run.id === historyRunId
                    return (
                      <li className={active ? 'prior-run-row is-active' : 'prior-run-row'} key={run.id}>
                        <button
                          type="button"
                          className="row-open"
                          data-prior-run-row
                          title={fullTitle}
                          aria-label={fullTitle}
                          aria-current={active ? 'true' : undefined}
                          onClick={() => void openPriorRun(run.id)}
                          onKeyDown={(event) => {
                            const action = rowKey(event.key)
                            if (action === 'reopen') {
                              event.preventDefault()
                              void openPriorRun(run.id)
                            }
                            if (action === 'close-list') {
                              event.preventDefault()
                              event.stopPropagation()
                              closePriorRuns()
                            }
                          }}
                        >
                          <span className={`prior-run-status is-${tone}`} data-tone={tone} aria-hidden="true" />
                          <span className="prior-run-body">
                            <span className="prior-run-line">
                              <span className="prior-run-title">
                                <span className="prior-run-id">{run.id.slice(0, 8)}</span>
                                <span className="prior-run-time">{readableRunTime(run.at)}</span>
                              </span>
                              <span className="prior-run-cost">{formatHostedCost(run.hostedCost)}</span>
                            </span>
                            <span className="prior-run-badges">
                              {routeBadges(run.routes).map((badge) => (
                                <span className="prior-run-badge" key={`${badge.tier}:${badge.mode}`}>
                                  {`${badge.tier}: ${badge.mode}`}
                                </span>
                              ))}
                              {run.cacheBypassed === true ? (
                                <span className="prior-run-bypass">Run without cache</span>
                              ) : null}
                              {run.bypassedNodeIds && run.bypassedNodeIds.length > 0 ? (
                                <span className="prior-run-bypass">
                                  {`Rerolled ${run.bypassedNodeIds.map((id) => id.slice(0, 8)).join(', ')}`}
                                </span>
                              ) : null}
                            </span>
                            <span className="u-clip">{fullTitle}</span>
                            <span className="u-clip">{run.routes}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="row-delete"
                          data-prior-run-delete
                          aria-label={`Delete run ${run.id.slice(0, 8)}`}
                          onClick={() => void deletePriorRun(run.id)}
                        >
                          ×
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="tier-routes-open"
          ref={tierRoutesButtonRef}
          aria-expanded={routesOpen}
          onClick={() => (routesOpen ? void closeRoutes() : void openRoutes())}
        >
          Tier routes
        </button>
        <div className="topbar-spacer" />
        <button
          type="button"
          className="theme-toggle"
          aria-label="Toggle color theme"
          aria-pressed={theme === 'dark'}
          onClick={() => {
            const next = theme === 'dark' ? 'light' : 'dark'
            applyTheme(next)
            setTheme(next)
          }}
        >
          <ThemeIcon theme={theme} />
        </button>
        <button
          type="button"
          className="export-open"
          ref={exportButtonRef}
          aria-expanded={exportOpen}
          onClick={() => (exportOpen ? closeExport() : void openExport())}
        >
          Export
        </button>
        <button
          type="button"
          className="run-without-cache"
          onClick={() => void startGraph({ bypassCache: true })}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            void startGraph({ bypassCache: true })
          }}
        >
          Run without cache
        </button>
        <button
          type="button"
          className="start"
          onClick={() => void startGraph()}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            void startGraph()
          }}
        >
          Start
        </button>
      </header>

      {/* ── Main 3-column area ──────────────────────────────────── */}
      <div className="main">
        {/* ── Left sidebar ────────────────────────────────────────── */}
        <nav className="sidebar">
          {/* Section 1: Nodes */}
          <div className="sidebar-section">
            <span className="sidebar-heading">Nodes</span>
            {typePhase === 'failed' ? (
              <p className="notice" role="alert" data-type-list-error>Couldn't read the list.</p>
            ) : null}
            {typeRefusal ? (
              <p className="notice" role="alert" data-type-refusal>That Node type is not registered.</p>
            ) : null}
            {typePhase === 'ready' ? (
              <div className="node-type-offer">
                <label className="node-type-label">
                  Node type
                  <input
                    className="node-type-field"
                    placeholder="game.text"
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
                <button type="button" className="place" onClick={() => attemptPlace()}>
                  Place
                </button>
              </div>
            ) : null}
            {typePhase === 'ready' ? (
              <ul className="node-type-ids">
                {typeIds.map((typeId) => (
                  <li key={typeId} onClick={() => setTypeDraft(typeId)}>{typeId}</li>
                ))}
              </ul>
            ) : null}
          </div>

          {/* Section 2: World Bible */}
          <div className="sidebar-section">
            <span className="sidebar-heading">World Bible</span>
            <div className="bible-control" data-bible-phase={biblePhase}>
              {biblePhase === 'ready' ? (
                <label className="bible-label">
                  World Bible
                  <div className="bible-select-row">
                    <select
                      className="bible-version"
                      value={pinnedId}
                      onChange={(event) => {
                        void selectBibleVersion(event.target.value, true)
                      }}
                    >
                      <option value="">None</option>
                      {versions.map((version) => (
                        <option key={version.id} value={version.id}>
                          {version.label}
                        </option>
                      ))}
                    </select>
                    {pinnedId !== '' ? (
                      <button
                        type="button"
                        className="bible-delete"
                        aria-label="Delete World Bible version"
                        onClick={() => void deleteBibleVersion()}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </label>
              ) : null}
              {biblePhase === 'failed' ? (
                <p className="notice" role="alert" data-bible-list-error>
                  Couldn't read the list.
                </p>
              ) : null}
              {biblePhase === 'ready' ? (
                <>
                  <input
                    className="bible-label-field"
                    aria-label="Version label"
                    placeholder="Version name"
                    value={bibleLabel}
                    onChange={(event) => {
                      setBibleLabel(event.target.value)
                    }}
                  />
                  <textarea
                    className="bible-text"
                    aria-label="Version text"
                    placeholder="Canon text stored with this version"
                    value={bibleText}
                    onChange={(event) => {
                      setBibleText(event.target.value)
                    }}
                  />
                  <button type="button" className="bible-store" onClick={() => void storeVersion()}>
                    Store
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {/* Section 3: Letter Exemplars */}
          <div className="sidebar-section">
            <span className="sidebar-heading">Letter Exemplars</span>
            <div className="exemplar-control" data-exemplar-phase={exemplarPhase}>
              {exemplarPhase === 'failed' ? (
                <p className="notice" role="alert" data-exemplar-list-error>
                  Couldn't read the list.
                </p>
              ) : null}
              {exemplarPhase === 'ready' ? (
                <>
                  <input
                    className="exemplar-file"
                    type="file"
                    aria-label="Exemplar"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (file) void uploadExemplar(file)
                    }}
                  />
                  <ul className="exemplar-list">
                    {exemplars.map((exemplar) => {
                      return (
                        <li key={exemplar.sha256}>
                          <span className="exemplar-choose" data-sha256={exemplar.sha256}>
                            {exemplar.mediaType} {exemplar.byteLength}
                          </span>
                          <button
                            type="button"
                            className="exemplar-eye"
                            data-sha256={exemplar.sha256}
                            aria-pressed={shown.includes(exemplar.sha256)}
                            aria-label={`Show ${exemplar.mediaType}`}
                            onClick={() => {
                              toggleExemplar(exemplar.sha256)
                            }}
                          >
                            <svg className="exemplar-eye-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                              <path
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.75"
                                d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"
                              />
                              <circle cx="12" cy="12" r="2.25" fill="currentColor" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="exemplar-remove"
                            onClick={() => {
                              removeExemplar(exemplar.sha256)
                            }}
                          >
                            Remove
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : null}
            </div>
          </div>
        </nav>

        {/* ── Center canvas ───────────────────────────────────────── */}
        <section
          className="canvas"
          data-document-id={document.id ?? ''}
          data-node-count={document.nodes.length}
          data-exemplar-order={exemplars.map((item) => item.sha256).join(' ')}
        >
          {/* Floating notices */}
          <div className="canvas-notices">
            {startNotice ? (
              <p className="notice" aria-live="polite">
                {startNotice}
              </p>
            ) : null}
            {notice && !(routesOpen && tierOwnedNotice.current && routePanelNotice(notice)) ? (
              <p className="notice" role="alert">
                {notice.code} {notice.message}
              </p>
            ) : null}
          </div>

          {/* React Flow canvas */}
          <div
            className="flow"
            ref={flowRef}
            data-flow-edge-ids={rfEdges.map((edge) => edge.id).join(' ')}
            data-return-ids={returnStrokes.map((stroke) => stroke.targetId).join(' ')}
            onKeyDown={onFlowKeyDown}
            onKeyDownCapture={onFlowKeyDownCapture}
            onPointerDown={onFlowPointerDown}
            onMouseDown={onFlowMouseDown}
            onMouseUp={onFlowMouseUp}
          >
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              nodesDraggable
              nodesConnectable
              ariaLabelConfig={{
                'node.a11yDescription.default': nodeA11yDescription,
                'node.a11yDescription.keyboardDisabled': nodeA11yDescription,
              }}
              onNodesChange={onFlowNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeDragStop={onNodeDragStop}
              deleteKeyCode={null}
              elementsSelectable={false}
              nodesFocusable
              edgesFocusable={false}
              onConnect={(connection) => {
                if (!connection.source || !connection.target) return
                if (isCriticNode(connection.source)) {
                  if (gestureAimed.current) return
                  aimCritic(connection.source, connection.target)
                  return
                }
                storeEdge(connection.source, connection.sourceHandle ?? '', connection.target, connection.targetHandle ?? '')
              }}
              onNodeClick={(event, node) => {
                if (justAimed.current) return
                if (event.target instanceof Element && event.target.closest('.react-flow__handle')) return
                const from = armed.current
                if (from && from.nodeId !== node.id && isCriticNode(from.nodeId)) {
                  armed.current = null
                  aimCritic(from.nodeId, node.id)
                  return
                }
                if (node.id !== selectedId) armed.current = null
                setSelectedId(node.id)
                setInspectorPane('node')
              }}
              onPaneClick={() => {
                setSelectedId(null)
                setInspectorPane('exemplar')
              }}
            >
              <Background variant={BackgroundVariant.Dots} />
              <Controls showInteractive={false} />
              <ViewportPortal>
                <svg className="return-layer">
                  {returnStrokes.map((stroke) => (
                    <path
                      key={stroke.id}
                      className="return-stroke"
                      d={`M${stroke.x1},${stroke.y1} L${stroke.x2},${stroke.y2}`}
                      fill="none"
                      style={{ stroke: '#767C88', strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                  ))}
                </svg>
              </ViewportPortal>
            </ReactFlow>
          </div>

          {/* Bottom Drawer: Prior run history sheet */}
          {historySheet ? (
            <div
              className={logCollapsed ? 'run-record is-collapsed' : 'run-record'}
              role="dialog"
              aria-label="Prior run"
              tabIndex={-1}
              ref={historySheetRef}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.preventDefault()
                closeHistorySheet()
              }}
            >
              <div className="run-log-header">
                <span className="run-log-heading">RUN LOG</span>
                {historyRunId ? <span className="run-log-id">{historyRunId.slice(0, 8)}</span> : null}
                <div className="run-log-filters" role="group" aria-label="Run log filter">
                  {(['all', 'decisions', 'errors'] as const).map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      className={logFilter === filter ? 'run-log-filter is-on' : 'run-log-filter'}
                      aria-pressed={logFilter === filter}
                      onClick={() => setLogFilter(filter)}
                    >
                      {filter === 'all' ? 'All' : filter === 'decisions' ? 'Decisions' : 'Errors'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="run-log-collapse"
                  aria-expanded={!logCollapsed}
                  aria-label={logCollapsed ? 'Expand run log' : 'Collapse run log'}
                  onClick={() => setLogCollapsed((current) => !current)}
                >
                  {logCollapsed ? '▸' : '▾'}
                </button>
                <button
                  type="button"
                  className="panel-close"
                  aria-label="Close"
                  onClick={() => closeHistorySheet()}
                >
                  ×
                </button>
              </div>
              <div className="run-log-body">
                {historyPin ? (
                  <p className="run-record-line">
                    {historyPin.bibleVersionId == null
                      ? 'Not canon-checked.'
                      : `Bible ${historyBible?.label ?? ''} ${historyPin.bibleVersionId}`.trim()}
                  </p>
                ) : null}
                {historyPin?.exemplarSha256s?.map((sha256) => (
                  <p className="run-record-line run-record-muted" key={sha256}>
                    style exemplar {sha256}
                  </p>
                ))}
                {historySheet.records.map((record) =>
                  record.kind === 'pin' || !recordMatchesFilter(record, logFilter) ? null : (
                    <RunLogEntry
                      key={`${record.seq}-${record.kind}`}
                      record={record}
                      snapshot={historySheet.snapshot}
                      checklistOpen={openChecklistSeqs.has(record.seq)}
                      onToggleChecklist={() =>
                        setOpenChecklistSeqs((current) => {
                          const next = new Set(current)
                          if (next.has(record.seq)) next.delete(record.seq)
                          else next.add(record.seq)
                          return next
                        })
                      }
                      onOpenArtifact={(sha256) => void openSheetArtifact(sha256)}
                    />
                  ),
                )}
              </div>
            </div>
          ) : null}

          {/* Centered Modals: Export & Tier routes */}
          {exportOpen ? (
            <div
              className="modal-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) closeExport()
              }}
            >
              <div
                className="export-dialog"
                role="dialog"
                aria-label="Export"
                tabIndex={-1}
                ref={exportPanelRef}
                onKeyDown={onExportKeyDown}
              >
                <div className="panel-header">
                  <span className="panel-title">Export</span>
                  <button
                    type="button"
                    className="panel-close"
                    aria-label="Close"
                    onClick={() => closeExport()}
                  >
                    ×
                  </button>
                </div>
                <label className="export-label">
                  Directory
                  <input
                    className="export-path field-control"
                    aria-label="Export directory"
                    placeholder="Folder on this machine"
                    value={exportPath}
                    onChange={(event) => {
                      setExportPath(event.target.value)
                    }}
                  />
                </label>
                {exportFailure ? <p className="export-failure">{exportFailure}</p> : null}
                <button
                  type="button"
                  className="export-confirm"
                  disabled={exportConfirming}
                  onClick={() => void confirmExport()}
                >
                  Confirm
                </button>
              </div>
            </div>
          ) : null}
          {routesOpen ? (
            <div
              className="modal-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) void closeRoutes()
              }}
            >
              <div
                className="tier-routes-panel"
                role="dialog"
                aria-label="Tier routes"
                tabIndex={-1}
                ref={routesPanelRef}
                data-routes-phase={routesPhase}
                onKeyDown={onRoutesKeyDown}
              >
                <div className="panel-header">
                  <span className="panel-title">Tier routes</span>
                  <button
                    type="button"
                    className="panel-close"
                    aria-label="Close"
                    onClick={() => void closeRoutes()}
                  >
                    ×
                  </button>
                </div>
                {routesPhase === 'failed' ? <p className="tier-routes-message">Couldn't read the list.</p> : null}
                {routesPhase === 'ready'
                  ? tierNames.map((tier) => {
                      const draft = tierDrafts[tier]
                      return (
                        <div className="tier-row" data-tier-row={tier} key={tier}>
                          <span className="field-label">{tier}</span>
                          <span className={routeWordClass(draft.mode)}>{routeWord(draft.mode)}</span>
                          <select
                            className="field-control"
                            aria-label={`${tier} mode`}
                            tabIndex={-1}
                            value={draft.mode}
                            onChange={(event) => {
                              const mode = event.target.value
                              changeTierDraft(tier, { mode: mode === 'local' || mode === 'openrouter' ? mode : '' })
                            }}
                          >
                            <option value="">unset</option>
                            <option value="local">local</option>
                            <option value="openrouter">OpenRouter</option>
                          </select>
                          <input
                            className="field-control tier-stop"
                            data-tier={tier}
                            aria-label={`${tier} target`}
                            placeholder={tierTargetPlaceholder(draft.mode, tier, draft.imageEndpoint)}
                            value={draft.target}
                            onChange={(event) => {
                              changeTierDraft(tier, { target: event.target.value })
                            }}
                          />
                          {tier === 'image' && (draft.mode === 'local' || draft.mode === 'openrouter') ? (
                            <select
                              className="field-control tier-stop"
                              aria-label="image endpoint"
                              value={shownImageEndpoint(draft.mode, draft.imageEndpoint)}
                              onChange={(event) => {
                                const next = applyImageEndpoint(draft.mode, draft.imageEndpoint, event.target.value)
                                if (next) changeTierDraft(tier, { imageEndpoint: next })
                              }}
                            >
                              {draft.mode === 'local' ? (
                                <>
                                  <option value="chat">chat</option>
                                  <option value="comfy">comfy</option>
                                </>
                              ) : (
                                <>
                                  <option value="images">images</option>
                                  <option value="chat">chat</option>
                                </>
                              )}
                            </select>
                          ) : null}
                          {draft.mode === 'local' ? (
                            <input
                              className="field-control"
                              aria-label={`${tier} model`}
                              placeholder="Local model name"
                              value={draft.model}
                              onChange={(event) => {
                                changeTierDraft(tier, { model: event.target.value })
                              }}
                            />
                          ) : null}
                          {draft.mode === 'local' ? (
                            <input
                              className="field-control"
                              aria-label={`${tier} concurrency`}
                              placeholder="Jobs at once, 1 or more"
                              tabIndex={-1}
                              value={draft.concurrency}
                              onChange={(event) => {
                                changeTierDraft(tier, { concurrency: event.target.value })
                              }}
                            />
                          ) : null}
                        </div>
                      )
                    })
                  : null}
                {routesPhase === 'ready' ? (
                  <>
                    <button
                      type="button"
                      className="tier-clear tier-stop"
                      data-clear-credential
                      onClick={() => {
                        void clearCredential()
                      }}
                    >
                      Clear credential
                    </button>
                    <label className="field-label">
                      OpenRouter credential
                      <input
                        className="field-control tier-stop"
                        type="password"
                        data-credential
                        aria-label="OpenRouter credential"
                        placeholder={credentialPresent ? 'Replace the stored key' : 'OpenRouter API key'}
                        autoComplete="off"
                        value={credentialDraft}
                        onChange={(event) => {
                          setCredentialDraft(event.target.value)
                        }}
                      />
                    </label>
                    {credentialPresent === false ? (
                      <p className="tier-credential-missing" aria-live="assertive">
                        OpenRouter credential is missing. Local Tiers are still running.
                      </p>
                    ) : null}
                    {notice && tierOwnedNotice.current && routePanelNotice(notice) ? (
                      <p className="tier-routes-message" role="alert">
                        {notice.code} {notice.message}
                      </p>
                    ) : null}
                    <button type="button" className="tier-save tier-stop" onClick={() => void closeRoutes()}>
                      Save
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>

        {/* ── Right inspector ─────────────────────────────────────── */}
        <aside
          className="inspector"
          aria-label="Inspector"
          data-edit-generation={editGeneration}
          data-gate={
            selectedGate || (portraitGateActive && portraitGate !== null && portraitGate.nodeId === selected?.id)
              ? 'yes'
              : 'no'
          }
          data-gate-wide={
            (selectedGate && selectedType?.targetMediaType === 'image') ||
            (portraitGateActive && portraitGate !== null && portraitGate.nodeId === selected?.id)
              ? 'yes'
              : 'no'
          }
        >
          {selected && inspectorPane === 'node' ? (
            <div className="inspector-header">
              <span className="inspector-node-type">{selected.typeId}</span>
              <span className="node-status" data-status={shownStatus(selectedRuns, acceptedCriticIds)}>
                {shownStatus(selectedRuns, acceptedCriticIds)}
              </span>
              {(() => {
                const latest = selectedRuns.at(-1)
                const tokens = latest ? tokenText(latest.tokenIn, latest.tokenOut) : ''
                return tokens ? <span className="inspector-cost">{tokens}</span> : null
              })()}
              <div className="inspector-header-actions">
                {canRerollSelected ? (
                  <button
                    type="button"
                    className="inspector-reroll"
                    onClick={() => void startGraph({ bypassNodeIds: [selected.id] })}
                  >
                    Reroll
                  </button>
                ) : null}
                <button
                  type="button"
                  className="inspector-node-delete"
                  aria-label="Delete node"
                  onClick={() => deleteSelectedNode()}
                >
                  Delete node
                </button>
              </div>
            </div>
          ) : null}
          {/* Inspector body — scrollable */}
          <div className="inspector-body">
            {inspectorPane === 'exemplar' ? renderStyleExemplars(previews) : null}
            {(selectedNeedsDecision || selectedIdleAfterReject) && gateDraft
              ? gateTargetFields.map((field) => {
                  const stored = gateDraft.targetConfig[field.key]
                  const value = typeof stored === 'string' ? stored : ''
                  if (field.kind === 'enum') {
                    return (
                      <label className="field-label" key={`gate-target-${field.key}`}>
                        {field.title}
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
                      </label>
                    )
                  }
                  if (field.kind === 'string') {
                    return (
                      <label className="field-label" key={`gate-target-${field.key}`}>
                        {field.title}
                        <textarea
                          className={field.key === 'instruction' ? 'field-control inspector-instruction' : 'field-control'}
                          placeholder={controlPlaceholder(field.key, field.title, 'string')}
                          value={value}
                          onChange={(event) => {
                            changeField(field.key, event.target.value)
                          }}
                          onKeyDown={onFieldKeyDown}
                        />
                      </label>
                    )
                  }
                  return null
                })
              : null}
            {inspectorPane === 'node' && selected
              ? fields.map((field) => {
                  const editingGate = (selectedNeedsDecision || selectedIdleAfterReject) && gateDraft
                  if (editingGate && field.key === 'targetNodeId') return null
                  const stored = editingGate && field.key === 'bound' ? gateDraft.bound : selected.config[field.key]
                  const value = typeof stored === 'string' ? stored : ''
                  if (field.kind === 'checklist') {
                    const items = checklistItems(stored)
                    return (
                      <div className="field-label" key={field.key}>
                        {field.title}
                        {items.length === 0 ? (
                          <p className="field-hint">{controlPlaceholder(field.key, field.title, 'checklist')}</p>
                        ) : null}
                        {fieldError && selected?.id === fieldError.nodeId && fieldError.field === 'checklist' ? (
                          <p className="field-error">{fieldError.message}</p>
                        ) : null}
                        {items.map((item) => (
                          <div className="checklist-row" key={item.itemId}>
                            <textarea
                              className="field-control"
                              aria-label={field.title}
                              placeholder={controlPlaceholder(field.key, field.title, 'checklist')}
                              value={item.text}
                              onChange={(event) => {
                                writeChecklist(items.map((row) => (row.itemId === item.itemId ? { ...row, text: event.target.value } : row)))
                              }}
                              onKeyDown={onFieldKeyDown}
                            />
                            <button
                              type="button"
                              className="checklist-remove"
                              onClick={() => {
                                writeChecklist(items.filter((row) => row.itemId !== item.itemId))
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="checklist-add"
                          onClick={() => {
                            writeChecklist([...items, { itemId: crypto.randomUUID().toLowerCase(), text: '' }])
                          }}
                        >
                          Add
                        </button>
                      </div>
                    )
                  }
                  if (field.kind === 'boolean') {
                    return (
                      <label className="field-label field-check" key={field.key}>
                        {field.title}
                        <input
                          className="field-control"
                          type="checkbox"
                          aria-label={field.title}
                          checked={stored === true}
                          onChange={(event) => {
                            writeBoolean(field.key, event.target.checked)
                          }}
                        />
                      </label>
                    )
                  }
                  if (field.kind === 'integer-object') {
                    const record = isRecord(stored) ? stored : {}
                    const paired = pairedGeometryKeys.has(field.key)
                    const properties = field.properties.map((property) => {
                      const current = record[property.key]
                      const span = field.key === 'atlas' && property.key === 'columns'
                      return (
                        <label className={span ? 'field-label field-span' : 'field-label'} key={property.key}>
                          {property.title}
                          <input
                            className="field-control"
                            aria-label={`${field.title} ${property.title}`}
                            placeholder={controlPlaceholder(property.key, property.title, 'integer-property')}
                            value={typeof current === 'number' ? String(current) : ''}
                            onChange={(event) => {
                              writeIntegerProperty(
                                field.key,
                                property.key,
                                event.target.value,
                                field.properties.map((item) => item.key),
                              )
                            }}
                            onKeyDown={onFieldKeyDown}
                          />
                        </label>
                      )
                    })
                    return (
                      <div className="field-label" key={field.key}>
                        {field.title}
                        {paired ? <div className="field-pair-grid">{properties}</div> : properties}
                      </div>
                    )
                  }
                  if (field.kind === 'integer') {
                    const boundValue = typeof stored === 'number' ? String(stored) : ''
                    return (
                      <label className="field-label" key={field.key}>
                        {field.title}
                        {field.key === 'bound' && fieldError && selected?.id === fieldError.nodeId && fieldError.field === 'bound' ? (
                          <p className="field-error">{fieldError.message}</p>
                        ) : null}
                        <input
                          className="field-control"
                          placeholder={controlPlaceholder(field.key, field.title, 'integer')}
                          value={boundValue}
                          onChange={(event) => {
                            changeBound(event.target.value)
                          }}
                          onKeyDown={onFieldKeyDown}
                        />
                      </label>
                    )
                  }
                  if (editingGate) return null
                  if (field.kind === 'image-file') {
                    const sha = typeof stored === 'string' ? stored : ''
                    const preview = sha !== '' && nodeImagePreview?.sha256 === sha ? nodeImagePreview.url : null
                    return (
                      <div className="field-label" key={field.key}>
                        {field.title}
                        <p className="field-hint">PNG or JPEG file. JPEG is saved as PNG. Connect the output to pixel or portrait.</p>
                        <input
                          className="node-image-file"
                          type="file"
                          accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                          aria-label="Image file"
                          onChange={(event) => {
                            const file = event.target.files?.[0]
                            event.target.value = ''
                            if (file && selected) void uploadNodeImage(selected.id, file)
                          }}
                        />
                        {preview ? <img className="node-image-preview" alt="Uploaded image" src={preview} /> : null}
                        {sha !== '' ? (
                          <button
                            type="button"
                            className="checklist-remove"
                            onClick={() => {
                              if (selected) clearNodeImage(selected.id)
                            }}
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    )
                  }
                  if (field.kind === 'string-array') {
                    const items = Array.isArray(stored)
                      ? stored.filter((entry): entry is string => typeof entry === 'string')
                      : []
                    return (
                      <div className="field-label" key={field.key}>
                        {field.title}
                        {items.length === 0 ? (
                          <p className="field-hint">{controlPlaceholder(field.key, field.title, 'string-array')}</p>
                        ) : null}
                        {items.map((item, index) => (
                          <div className="checklist-row" key={index}>
                            <input
                              className="field-control"
                              aria-label={field.title}
                              placeholder={controlPlaceholder(field.key, field.title, 'string-array')}
                              value={item}
                              onChange={(event) => {
                                writeStringArray(
                                  field.key,
                                  items.map((row, rowIndex) => (rowIndex === index ? event.target.value : row)),
                                )
                              }}
                              onKeyDown={onFieldKeyDown}
                            />
                            <button
                              type="button"
                              className="checklist-remove"
                              onClick={() => {
                                writeStringArray(
                                  field.key,
                                  items.filter((_, rowIndex) => rowIndex !== index),
                                )
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="checklist-add"
                          onClick={() => {
                            writeStringArray(field.key, [...items, ''])
                          }}
                        >
                          Add
                        </button>
                      </div>
                    )
                  }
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
                          className={field.key === 'instruction' ? 'field-control inspector-instruction' : 'field-control'}
                          placeholder={controlPlaceholder(field.key, field.title, 'string')}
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
            {selectedRuns.length > 0 ? (
              <ol className="execution-list">
                {selectedRuns.map((run) => (
                  <li className="execution-row" data-execution-id={run.executionId} key={run.executionId}>
                    <span className="execution-id">{run.executionId}</span>
                    <span className="execution-status" data-status={executionLabel(run, acceptedCriticIds)}>
                      {executionLabel(run, acceptedCriticIds)}
                    </span>
                    {run.artifact ? (
                      <button
                        type="button"
                        className="execution-artifact"
                        onClick={() => void openArtifact(run.executionId)}
                      >
                        {run.artifact.sha256}
                      </button>
                    ) : null}
                    {run.status === 'failed' && run.delta ? <p className="execution-error">{run.delta}</p> : null}
                    {run.status === 'failed' ? (
                      <button
                        type="button"
                        className="execution-retry"
                        onClick={() => void admitRetry(run.executionId)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return
                          event.preventDefault()
                          void admitRetry(run.executionId)
                        }}
                      >
                        Run this Node again
                      </button>
                    ) : null}
                    {opened?.sha256 && opened.executionId === run.executionId ? (
                      <button
                        type="button"
                        className="artifact-delete"
                        onClick={() => void deleteOpenedArtifact()}
                      >
                        Delete
                      </button>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : null}
            {inspectorPane === 'node' &&
            selected &&
            selected.typeId !== 'game.image' &&
            (selected.typeId === 'game.text' ||
              (selectedIsImageOutput &&
                opened?.mediaType !== 'image' &&
                !(portraitGateActive && portraitGate && portraitGate.nodeId === selected.id)))
              ? renderStyleExemplars(previews)
              : null}
            {selectedGate ? (() => {
              const items = gateDraft?.checklist ?? checklistItems(selected?.config.checklist)
              const labelById = new Map(items.map((item) => [item.itemId, item.text]))
              const latestDelta = [...selectedRuns].reverse().find((run) => run.delta)?.delta ?? null
              const renderChecklistList = (rows: ChecklistRow[]) => (
                <ol className="checklist-result">
                  {rows.map((row) => {
                    const itemText = labelById.get(row.itemId)
                    return (
                      <li key={row.itemId}>
                        <span className="checklist-item-id">{row.itemId}</span>
                        {itemText ? <span className="checklist-item-text">{itemText}</span> : null}
                        <span className="checklist-item-result">{row.result}</span>
                        <span className="checklist-item-reason">{row.reason ?? ''}</span>
                      </li>
                    )
                  })}
                </ol>
              )
              if (checklistRounds.length === 0) {
                return latestDelta ? <p className="checklist-decision-note">{latestDelta}</p> : null
              }
              if (checklistRounds.length === 1) {
                const only = checklistRounds[0]!
                if (only.rows) return renderChecklistList(only.rows)
                return (
                  <div className="checklist-round">
                    <p className="checklist-decision-note">
                      {latestDelta ?? 'Critic response could not be parsed as checklist JSON.'}
                    </p>
                    {only.rawSha256 ? (
                      <button
                        type="button"
                        className="run-record-artifact"
                        onClick={() => void openCriticOutput(only.rawSha256!)}
                      >
                        View critic output
                      </button>
                    ) : null}
                  </div>
                )
              }
              return (
                <div className="checklist-rounds">
                  {checklistRounds.map((round, index) => (
                    <div className="checklist-round" key={round.seq}>
                      <p className="checklist-round-title">{`Run ${index + 1} of ${checklistRounds.length}`}</p>
                      {round.rows ? (
                        renderChecklistList(round.rows)
                      ) : (
                        <>
                          <p className="checklist-decision-note">
                            {latestDelta ?? 'Critic response could not be parsed as checklist JSON.'}
                          </p>
                          {round.rawSha256 ? (
                            <button
                              type="button"
                              className="run-record-artifact"
                              onClick={() => void openCriticOutput(round.rawSha256!)}
                            >
                              View critic output
                            </button>
                          ) : null}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )
            })() : null}
            {portraitGateActive && portraitGate && selected && portraitGate.nodeId === selected.id ? (
              <div className="portrait-gate-sheet">
                <p className="portrait-gate-note">Same person is your call.</p>
                {previews.length > 0 ? (
                  <div className="image-compare-exemplars">
                    {previews.map((preview) =>
                      preview.mediaType === pngMediaType ? (
                        preview.url ? (
                          <img
                            key={preview.sha256}
                            className="style-exemplar style-exemplar-image"
                            aria-label="style exemplar"
                            alt="style exemplar"
                            src={preview.url}
                          />
                        ) : (
                          <p key={preview.sha256} className="style-exemplar" aria-label="style exemplar">
                            {preview.error}
                          </p>
                        )
                      ) : null,
                    )}
                  </div>
                ) : null}
                {portraitGate.children.map((child) => {
                  const childZoom = portraitZoom[child.targetExecutionId] ?? 1
                  return (
                    <section
                      key={child.targetExecutionId}
                      className="portrait-gate-child"
                      aria-label={`${child.emotion} artifact`}
                    >
                      <div className="portrait-gate-child-header">
                        <span className="portrait-gate-emotion">{child.emotion}</span>
                        <span className="node-status" data-status={child.status}>
                          {child.status}
                        </span>
                      </div>
                      {child.sha256 === null ? null : child.refused ? (
                        <p className="artifact-read">Checksum did not match.</p>
                      ) : child.url ? (
                        <div className="image-compare-stage" data-media-type="image">
                          <div className="image-compare">
                            <div className="image-compare-header">
                              <span className="image-native-size">
                                {child.width} × {child.height}
                              </span>
                              <div className="image-zoom-controls" role="group" aria-label="Magnification">
                                {imageZoomSteps.map((step) => (
                                  <button
                                    key={step.factor}
                                    type="button"
                                    className="image-zoom-button"
                                    aria-pressed={childZoom === step.factor}
                                    onClick={() =>
                                      setPortraitZoom((current) => ({
                                        ...current,
                                        [child.targetExecutionId]: step.factor,
                                      }))
                                    }
                                  >
                                    {step.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <img
                              className="image-compare-view"
                              src={child.url}
                              width={child.width * childZoom}
                              height={child.height * childZoom}
                              alt={
                                childZoom === 1
                                  ? `${child.emotion} generated image at native size`
                                  : `${child.emotion} generated image magnified ${childZoom}x`
                              }
                            />
                          </div>
                          {child.canonChecked === 'no' ? <p className="canon-note">Not canon-checked.</p> : null}
                        </div>
                      ) : null}
                      {child.criticStatus === 'waiting for approval' || child.criticStatus === 'needs decision' ? (
                        <ol className="checklist-result">
                          {child.checklistRows.map((row) => (
                            <li key={row.itemId}>
                              <span className="checklist-item-id">{row.itemId}</span>
                              <span className="checklist-item-result">{row.result}</span>
                              <span className="checklist-item-reason">{row.reason ?? ''}</span>
                            </li>
                          ))}
                        </ol>
                      ) : null}
                      {child.criticStatus === 'waiting for approval' ? (
                        <div className="decision-cluster" role="group" aria-label={`Waiting for approval: ${child.emotion}`}>
                          {!child.refused && child.sha256 !== null ? (
                            <button
                              type="button"
                              className="decision-accept"
                              onClick={() => void admitAccept(child)}
                              onKeyDown={(event) => {
                                if (event.key !== 'Enter') return
                                event.preventDefault()
                                void admitAccept(child)
                              }}
                            >
                              Accept
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="decision-action"
                            onClick={() => void admitReject(child, false)}
                            onKeyDown={(event) => {
                              if (event.key !== 'Enter') return
                              event.preventDefault()
                              void admitReject(child, false)
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : null}
                      {child.criticStatus === 'needs decision' ? (
                        <div className="decision-cluster" role="group" aria-label={`Needs decision: ${child.emotion}`}>
                          <button
                            type="button"
                            className="decision-action"
                            onClick={() => void admitReject(child, false)}
                            onKeyDown={(event) => {
                              if (event.key !== 'Enter') return
                              event.preventDefault()
                              void admitReject(child, false)
                            }}
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            className="decision-action"
                            onClick={() => void admitEditAndRerun(child, false)}
                            onKeyDown={(event) => {
                              if (event.key !== 'Enter') return
                              event.preventDefault()
                              void admitEditAndRerun(child, false)
                            }}
                          >
                            Edit and rerun
                          </button>
                          <button
                            type="button"
                            className="decision-action"
                            onClick={() => void admitRaiseBound(child, false)}
                            onKeyDown={(event) => {
                              if (event.key !== 'Enter') return
                              event.preventDefault()
                              void admitRaiseBound(child, false)
                            }}
                          >
                            Raise the bound
                          </button>
                        </div>
                      ) : null}
                    </section>
                  )
                })}
              </div>
            ) : null}
            {!portraitGateActive &&
            opened &&
            (historySheet || !opened.nodeId || (selected && opened.nodeId === selected.id)) ? (
              <>
                {opened.refused ? (
                  <p className="artifact-read">Checksum did not match.</p>
                ) : opened.mediaType === 'image' ? (
                  <div className="image-compare-stage" data-media-type="image">
                    <div className="image-compare">
                      <div className="image-compare-header">
                        <span className="image-native-size">
                          {opened.width} × {opened.height}
                        </span>
                        <div className="image-zoom-controls" role="group" aria-label="Magnification">
                          {imageZoomSteps.map((step) => (
                            <button
                              key={step.factor}
                              type="button"
                              className="image-zoom-button"
                              aria-pressed={imageZoom === step.factor}
                              onClick={() => setImageZoom(step.factor)}
                            >
                              {step.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <img
                        className="image-compare-view"
                        src={opened.url ?? ''}
                        width={opened.width * imageZoom}
                        height={opened.height * imageZoom}
                        alt={
                          imageZoom === 1
                            ? 'Generated image at native size'
                            : `Generated image magnified ${imageZoom}x`
                        }
                      />
                    </div>
                    {selectedIsImageOutput && previews.length > 0 ? (
                      <div className="image-compare-exemplars">
                        {previews.map((preview) =>
                          preview.mediaType === pngMediaType ? (
                            preview.url ? (
                              <img
                                key={preview.sha256}
                                className="style-exemplar style-exemplar-image"
                                aria-label="style exemplar"
                                alt="style exemplar"
                                src={preview.url}
                              />
                            ) : (
                              <p key={preview.sha256} className="style-exemplar" aria-label="style exemplar">
                                {preview.error}
                              </p>
                            )
                          ) : null,
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="artifact-text">{opened.text}</p>
                )}
                {opened.canonChecked === 'no' ? <p className="canon-note">Not canon-checked.</p> : null}
                {opened.sha256 &&
                (historySheet ||
                  !selectedRuns.some((run) => run.executionId === opened.executionId)) ? (
                  <button
                    type="button"
                    className="artifact-delete"
                    onClick={() => void deleteOpenedArtifact()}
                  >
                    Delete
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
          {/* Inspector footer — sticky decision buttons */}
          {inspectorPane === 'node' &&
          (selectedWaitingApproval || selectedNeedsDecision || selectedIdleAfterReject) &&
          gateDraft ? (
            <div className="inspector-footer">
              {selectedWaitingApproval ? (
                <div className="decision-cluster" role="group" aria-label="Waiting for approval">
                  {(() => {
                    const batch = [gateDraft, ...gateDraft.siblings]
                    const accepted = batch.every(
                      (item) => item.sha256 !== null && acceptedKeys.has(`${item.targetExecutionId}:${item.sha256}`),
                    )
                    return (
                      <button
                        type="button"
                        className="decision-accept"
                        disabled={accepted}
                        onClick={() => void admitAccept()}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return
                          event.preventDefault()
                          void admitAccept()
                        }}
                      >
                        {accepted ? 'Accepted ✓' : 'Accept'}
                      </button>
                    )
                  })()}
                  <button
                    type="button"
                    className="decision-action"
                    onClick={() => void admitReject()}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      void admitReject()
                    }}
                  >
                    Reject
                  </button>
                </div>
              ) : null}
              {selectedNeedsDecision ? (
                <div className="decision-cluster" role="group" aria-label="Needs decision">
                  <button
                    type="button"
                    className="decision-action"
                    onClick={() => void admitReject()}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      void admitReject()
                    }}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="decision-action"
                    onClick={() => void admitEditAndRerun()}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      void admitEditAndRerun()
                    }}
                  >
                    Edit and rerun
                  </button>
                  <button
                    type="button"
                    className="decision-action"
                    onClick={() => void admitRaiseBound()}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      void admitRaiseBound()
                    }}
                  >
                    Raise the bound
                  </button>
                </div>
              ) : null}
              {selectedIdleAfterReject ? (
                <div className="decision-cluster" role="group" aria-label="Edit after reject">
                  <button
                    type="button"
                    className="decision-action"
                    onClick={() => void admitEditAndRerun()}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      void admitEditAndRerun()
                    }}
                  >
                    Edit and rerun
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

function priorRunTitle(run: RunSummary): string {
  return `${run.id.slice(0, 8)} ${run.at}`
}

const RUN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function readableRunTime(at: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(at)
  if (!match) return at
  const month = RUN_MONTHS[Number(match[2]) - 1]
  if (!month) return at
  return `${month} ${Number(match[3])}, ${match[4]}:${match[5]}`
}

function formatHostedCost(amount: string | undefined): string {
  if (!amount || /^0(?:\.0+)?$/.test(amount)) return 'local'
  return amount.startsWith('$') ? amount : `$${amount}`
}

function routeBadges(routes: string): { tier: string; mode: string }[] {
  if (routes.trim() === '') return []
  const badges: { tier: string; mode: string }[] = []
  for (const part of routes.split(' · ')) {
    const splitAt = part.indexOf(' ')
    if (splitAt <= 0) continue
    const tier = part.slice(0, splitAt)
    const mode = part.slice(splitAt + 1).trim()
    if (tier === '' || mode === '') continue
    badges.push({ tier, mode })
  }
  return badges
}

function priorRunTone(status: ExecutionStatus | undefined): RunTone {
  if (status === 'failed') return 'danger'
  if (
    status === 'needs decision' ||
    status === 'waiting for approval' ||
    status === 'retrying' ||
    status === 'validating' ||
    status === 'running' ||
    status === 'queued'
  ) {
    return 'warning'
  }
  return 'primary'
}

function recordMatchesFilter(record: OpenRunRecord, filter: LogFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'decisions') return record.kind === 'gate-decision' || record.kind === 'checklist-result'
  return Boolean(record.errorMessage)
}

function copyHash(value: string) {
  try {
    const clipboard = navigator.clipboard
    if (!clipboard || typeof clipboard.writeText !== 'function') return
    void Promise.resolve(clipboard.writeText(value)).catch(() => {})
  } catch {
    // Copy is optional. Opening the artifact still runs.
  }
}

type EventBadge = 'MODEL' | 'CRITIC' | 'ACCEPT' | 'REJECT' | 'ERROR'

function eventBadge(record: OpenRunRecord, nodeType: string | undefined): EventBadge | null {
  if (record.errorMessage || (record.kind === 'node-finished' && record.errorMessage)) return 'ERROR'
  if (record.kind === 'gate-decision') {
    if (record.action === 'accept') return 'ACCEPT'
    if (record.action === 'reject') return 'REJECT'
    return null
  }
  if (record.kind === 'checklist-result') return 'CRITIC'
  if (record.kind === 'model-call' || record.kind === 'cache-hit') {
    return nodeType?.includes('critic') ? 'CRITIC' : 'MODEL'
  }
  return null
}

function checklistTone(rows: readonly ChecklistRow[]): RunTone {
  if (rows.length === 0) return 'warning'
  const met = rows.filter((row) => row.result === 'met').length
  if (met === rows.length) return 'primary'
  if (met === 0) return 'danger'
  return 'warning'
}

function RunLogEntry({
  record,
  snapshot,
  checklistOpen,
  onToggleChecklist,
  onOpenArtifact,
}: {
  record: OpenRunRecord
  snapshot: unknown
  checklistOpen: boolean
  onToggleChecklist: () => void
  onOpenArtifact: (sha256: string) => void
}) {
  const { typeByExecutionId, checklistTextById } = snapshotLookup(snapshot)
  const nodeType = record.executionId ? typeByExecutionId.get(record.executionId) : undefined
  const badge = eventBadge(record, nodeType)
  const name = nodeType || (record.executionId ? record.executionId.slice(0, 8) : record.kind)
  const rows = record.kind === 'checklist-result' ? (record.rows ?? []) : []
  const met = rows.filter((row) => row.result === 'met').length
  const tone = checklistTone(rows)
  const cost =
    record.kind === 'model-call' || record.kind === 'cache-hit' ? formatHostedCost(record.amount ?? '0') : ''
  return (
    <div className="run-record-entry run-log-event">
      <div className="run-log-event-line">
        {badge ? (
          <span className={`run-log-badge is-${badge.toLowerCase()}`}>{badge}</span>
        ) : (
          <span className="run-log-badge is-plain">{record.kind}</span>
        )}
        <span className="run-log-name">{name}</span>
        {record.kind !== 'pin'
          ? record.sha256s.map((sha256) => (
              <button
                type="button"
                className="run-record-artifact run-log-hash"
                key={sha256}
                title={sha256}
                onClick={() => {
                  copyHash(sha256)
                  onOpenArtifact(sha256)
                }}
              >
                {sha256.slice(0, 8)}
              </button>
            ))
          : null}
        {cost ? <span className="run-log-cost">{cost}</span> : null}
      </div>
      {rows.length > 0 ? (
        <div className="run-log-check">
          <button
            type="button"
            className={`run-log-check-summary is-${tone}`}
            aria-expanded={checklistOpen}
            onClick={onToggleChecklist}
          >
            {`${met}/${rows.length} met`}
          </button>
          {checklistOpen ? (
            <ul className="run-log-check-list">
              {rows.map((row) => {
                const itemLabel = checklistTextById.get(row.itemId) || row.itemId
                const unmet = row.result !== 'met'
                return (
                  <li key={row.itemId} className={unmet ? 'is-unmet' : 'is-met'}>
                    <span className={unmet ? 'run-log-mark is-unmet' : 'run-log-mark is-met'}>
                      {unmet ? 'unmet' : 'met'}
                    </span>
                    <span className="run-log-check-text">{itemLabel}</span>
                    {row.reason ? <span className="run-log-check-reason">{row.reason}</span> : null}
                  </li>
                )
              })}
            </ul>
          ) : null}
        </div>
      ) : null}
      {record.errorMessage ? <p className="run-log-error">{record.errorMessage}</p> : null}
      <div className="u-clip">
        {recordLines(record, snapshot).map((line, index) => (
          <p
            className={line.muted ? 'run-record-line run-record-muted' : 'run-record-line'}
            key={`${record.seq}-${index}`}
          >
            {line.text}
          </p>
        ))}
      </div>
    </div>
  )
}

function nodeRunsFromOpenRun(result: OpenRunResult): Record<string, NodeRun> {
  const deltaByExecution = new Map<string, string | null>()
  for (const record of result.records) {
    if (!record.executionId) continue
    if (record.kind === 'node-finished') {
      deltaByExecution.set(record.executionId, record.errorMessage ?? null)
    }
    if (record.kind === 'checklist-result') {
      const missed = record.rows?.find((row) => row.result === 'missed')
      deltaByExecution.set(record.executionId, missed?.reason ?? null)
    }
  }
  const next: Record<string, NodeRun> = {}
  for (const execution of result.executions) {
    next[execution.id] = {
      executionId: execution.id,
      graphNodeId: execution.graphNodeId,
      status: execution.status,
      delta: deltaByExecution.get(execution.id) ?? null,
      tokenIn: null,
      tokenOut: null,
      artifact: null,
    }
  }
  return next
}

function buildChecklistRounds(
  records: readonly OpenRunRecord[],
  criticExecutionIds: ReadonlySet<string>,
): ChecklistRound[] {
  const rounds: ChecklistRound[] = []
  let pendingCall: OpenRunRecord | null = null
  for (const record of records) {
    if (record.executionId === null || !criticExecutionIds.has(record.executionId)) continue
    if (record.kind === 'model-call') {
      if (pendingCall) {
        rounds.push({ seq: pendingCall.seq, rows: null, rawSha256: pendingCall.sha256s[0] ?? null })
      }
      pendingCall = record
      continue
    }
    if (record.kind === 'checklist-result') {
      rounds.push({
        seq: record.seq,
        rows: record.rows ?? [],
        rawSha256: pendingCall?.sha256s[0] ?? null,
      })
      pendingCall = null
    }
  }
  if (pendingCall) {
    rounds.push({ seq: pendingCall.seq, rows: null, rawSha256: pendingCall.sha256s[0] ?? null })
  }
  return rounds
}

function snapshotLookup(snapshot: unknown): {
  typeByExecutionId: Map<string, string>
  checklistTextById: Map<string, string>
} {
  const typeByExecutionId = new Map<string, string>()
  const checklistTextById = new Map<string, string>()
  const plan = planFromSnapshot(snapshot)
  if (!plan) return { typeByExecutionId, checklistTextById }
  for (const execution of plan) {
    typeByExecutionId.set(execution.id, execution.typeId)
    for (const item of checklistItems(execution.config.checklist)) {
      checklistTextById.set(item.itemId, item.text)
    }
  }
  return { typeByExecutionId, checklistTextById }
}

function recordLines(record: OpenRunRecord, snapshot?: unknown): { text: string; muted: boolean }[] {
  if (record.kind === 'pin') return []
  const { typeByExecutionId, checklistTextById } = snapshotLookup(snapshot)
  const nodeType = record.executionId ? typeByExecutionId.get(record.executionId) : undefined
  const label = nodeType ?? record.executionId ?? ''
  if (record.kind === 'model-call') {
    const mode = record.mode === 'openrouter' || record.mode === 'local' ? record.mode : ''
    const hosted =
      record.mode === 'local' || record.mode === undefined
        ? 'Hosted cost 0.'
        : `Hosted cost ${record.amount ?? '0'}.`
    const lines: { text: string; muted: boolean }[] = [
      {
        text: [nodeType, record.tier, mode, hosted].filter((part) => part !== undefined && part !== '').join(' · '),
        muted: false,
      },
    ]
    if (record.misses && record.misses.length > 0) {
      lines.push({ text: `Rework feedback sent (${record.misses.length}):`, muted: false })
      for (const miss of record.misses) {
        const itemLabel = checklistTextById.get(miss.itemId) || miss.itemId
        lines.push({ text: `- ${itemLabel}: ${miss.reason}`, muted: true })
      }
    }
    return lines
  }
  if (record.kind === 'cache-hit') {
    return [{ text: 'Hosted cost 0.', muted: false }]
  }
  if (record.kind === 'checklist-result') {
    const lines: { text: string; muted: boolean }[] = [
      { text: label ? `${label} · checklist-result` : 'checklist-result', muted: false },
    ]
    for (const row of record.rows ?? []) {
      const itemLabel = checklistTextById.get(row.itemId) || row.itemId
      const reason = row.reason ? ` — ${row.reason}` : ''
      lines.push({ text: `- ${itemLabel}: ${row.result}${reason}`, muted: true })
    }
    return lines
  }
  if (record.kind === 'gate-decision') {
    return [{ text: `gate-decision · ${record.action ?? ''}`.trim(), muted: true }]
  }
  if (record.kind === 'node-finished' && record.errorMessage) {
    return [
      { text: label ? `${record.kind} · ${label}` : record.kind, muted: true },
      { text: record.errorMessage, muted: false },
    ]
  }
  return [{ text: label ? `${record.kind} · ${label}` : record.kind, muted: true }]
}

function blankTierDrafts(): Record<TierName, TierDraft> {
  return {
    text: { mode: '', target: '', concurrency: '', model: '', imageEndpoint: 'images' },
    image: { mode: '', target: '', concurrency: '', model: '', imageEndpoint: 'images' },
    vision: { mode: '', target: '', concurrency: '', model: '', imageEndpoint: 'images' },
  }
}

function draftsFromRoutes(routes: readonly TierRoute[]): Record<TierName, TierDraft> {
  const drafts = blankTierDrafts()
  for (const route of routes) {
    drafts[route.tier] = {
      mode: route.mode,
      target: route.target,
      concurrency: route.concurrency === null ? '' : String(route.concurrency),
      model: route.model ?? '',
      imageEndpoint: draftImageEndpoint(route),
    }
  }
  return drafts
}

function isTierName(value: string | null | undefined): value is TierName {
  return value === 'text' || value === 'image' || value === 'vision'
}

function routeWord(mode: TierDraft['mode']): string {
  if (mode === 'local') return 'local'
  if (mode === 'openrouter') return 'OpenRouter'
  return 'unset'
}

function routeWordClass(mode: TierDraft['mode']): string {
  if (mode === 'local') return 'tier-mode-local'
  if (mode === 'openrouter') return 'tier-mode-hosted'
  return 'tier-mode-unset'
}

function routePanelNotice(notice: Notice): boolean {
  return notice.code.length > 0 && notice.message.length > 0
}

function renderStyleExemplars(previews: readonly StylePreview[]) {
  return previews.map((preview) =>
    preview.mediaType === textMediaType ? (
      <p key={preview.sha256} className="style-exemplar" aria-label="style exemplar">
        {preview.text}
      </p>
    ) : preview.url ? (
      <img
        key={preview.sha256}
        className="style-exemplar style-exemplar-image"
        aria-label="style exemplar"
        alt="style exemplar"
        src={preview.url}
      />
    ) : (
      <p key={preview.sha256} className="style-exemplar" aria-label="style exemplar">
        {preview.error}
      </p>
    ),
  )
}

function graphFingerprint(document: GraphSave): string {
  return JSON.stringify(saveBody(document))
}

function noticeFrom(error: unknown): Notice {
  if (error instanceof GraphRequestError) return { code: error.code, message: error.message }
  return { code: 'invalid-graph', message: 'The graph could not be saved.' }
}

function draftImageEndpoint(route: { tier: string; imageEndpoint: string | null }): ImageDraftEndpoint {
  if (route.tier === 'image' && (route.imageEndpoint === 'chat' || route.imageEndpoint === 'comfy')) {
    return route.imageEndpoint
  }
  return 'images'
}

function shownImageEndpoint(mode: TierDraft['mode'], endpoint: ImageDraftEndpoint): ImageDraftEndpoint {
  if (mode === 'local') return endpoint === 'comfy' ? 'comfy' : 'chat'
  return endpoint === 'chat' ? 'chat' : 'images'
}

function applyImageEndpoint(
  mode: TierDraft['mode'],
  current: ImageDraftEndpoint,
  chosen: string,
): ImageDraftEndpoint | null {
  if (mode === 'local') {
    if (chosen === 'comfy') return 'comfy'
    if (chosen === 'chat') return current === 'chat' ? 'chat' : 'images'
    return null
  }
  if (chosen === 'images' || chosen === 'chat') return chosen
  return null
}

function savedImageEndpoint(mode: TierDraft['mode'], endpoint: ImageDraftEndpoint): ImageDraftEndpoint {
  if (endpoint === 'comfy') return mode === 'local' ? 'comfy' : 'images'
  return endpoint === 'chat' ? 'chat' : 'images'
}

function tierTargetPlaceholder(mode: string, tier = '', endpoint = ''): string {
  if (mode === 'local' && tier === 'image' && endpoint === 'comfy') return 'http://127.0.0.1:8188'
  if (mode === 'local') return 'http://127.0.0.1:11434/v1'
  if (mode === 'openrouter') return 'Model id, for example openai/gpt-4o'
  return 'Local URL or OpenRouter model id'
}

function controlPlaceholder(
  key: string,
  title: string,
  kind: 'string' | 'integer' | 'string-array' | 'checklist' | 'integer-property',
): string {
  if (kind === 'checklist') return key === 'checklist' ? 'What the critic should check' : 'One entry'
  if (kind === 'string-array') {
    if (key === 'emotions') return 'One emotion, for example angry'
    if (key === 'palette') return '#aabbcc'
    return 'One entry'
  }
  if (kind === 'integer' || kind === 'integer-property') {
    if (key === 'bound') return 'Retry limit, 0 or more'
    if (key === 'columns') return 'How many columns'
    if (
      key === 'x' ||
      key === 'y' ||
      key === 'width' ||
      key === 'height' ||
      key === 'cellSize' ||
      key === 'cellWidth' ||
      key === 'cellHeight' ||
      key === 'logicalSize' ||
      key === 'finalSize'
    ) {
      return 'Pixels'
    }
    return 'Whole number'
  }
  if (key === 'instruction') return 'What this node should write or draw'
  if (key === 'character') return 'Character name'
  if (key === 'targetNodeId') return 'Id of the node this critic aims at'
  return `Enter ${title}`
}

const pixelInspectorOrder = [
  'remove-background',
  'crop',
  'resize',
  'center',
  'pixel-fit',
  'palette',
  'pixel-grid',
  'atlas',
]

const pairedGeometryKeys = new Set(['crop', 'resize', 'center', 'pixel-fit', 'atlas'])

function inspectorFields(typeId: string | undefined, schema: Record<string, unknown> | undefined): SchemaField[] {
  const fields = schemaFields(schema)
  if (typeId !== 'game.pixel') return fields
  const rank = new Map(pixelInspectorOrder.map((key, index) => [key, index]))
  return [...fields].sort(
    (left, right) => (rank.get(left.key) ?? fields.length) - (rank.get(right.key) ?? fields.length),
  )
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
    if (value.type === 'boolean') {
      fields.push({ key, title, kind: 'boolean' })
      continue
    }
    if (value.contentMediaType === pngMediaType) {
      fields.push({ key, title, kind: 'image-file' })
      continue
    }
    if (value.type === 'object' && isRecord(value.properties)) {
      const properties = Object.entries(value.properties).flatMap(([propertyKey, property]) => {
        if (!isRecord(property) || property.type !== 'integer') return []
        const propertyTitle = typeof property.title === 'string' ? property.title : propertyKey
        return [{ key: propertyKey, title: propertyTitle }]
      })
      if (properties.length > 0 && properties.length === Object.keys(value.properties).length) {
        fields.push({ key, title, kind: 'integer-object', properties })
      }
      continue
    }
    if (value.type === 'string') fields.push({ key, title, kind: 'string' })
    else if (value.type === 'integer') fields.push({ key, title, kind: 'integer' })
    else if (value.type === 'array') {
      if (isRecord(value.items) && value.items.type === 'string') {
        fields.push({ key, title, kind: 'string-array' })
      } else {
        fields.push({ key, title, kind: 'checklist' })
      }
    }
  }
  return fields
}

function stringEnum(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || !value.every((item) => typeof item === 'string')) return null
  return value
}

function defaultConfig(schema: Record<string, unknown>): Record<string, unknown> {
  const config: Record<string, unknown> = {}
  const required = new Set(
    Array.isArray(schema.required) ? schema.required.filter((key): key is string => typeof key === 'string') : [],
  )
  for (const field of schemaFields(schema)) {
    const omitUntilSet =
      !required.has(field.key) &&
      (field.kind === 'boolean' ||
        field.kind === 'integer-object' ||
        field.kind === 'string-array' ||
        field.kind === 'image-file')
    if (omitUntilSet) continue
    if (field.kind === 'enum') config[field.key] = field.options[0]
    else if (field.kind === 'string') config[field.key] = ''
    else if (field.kind === 'boolean') config[field.key] = false
    else if (field.kind === 'integer-object') {
      const value: Record<string, number> = {}
      for (const property of field.properties) value[property.key] = 0
      config[field.key] = value
    } else if (field.kind === 'checklist' || field.kind === 'string-array') config[field.key] = []
  }
  return config
}

function rerollablePorts(type: NodeTypeEntry): boolean {
  return type.ports.some(
    (port) => port.direction === 'out' && (port.mediaType === 'text' || port.mediaType === 'image'),
  )
}

function isImageOutputNode(types: readonly NodeTypeEntry[], typeId: string): boolean {
  return types.some(
    (entry) => entry.typeId === typeId && entry.ports.some((port) => port.direction === 'out' && port.mediaType === 'image'),
  )
}

function shownStatus(runs: readonly NodeRun[], acceptedCriticIds: ReadonlySet<string>): string {
  const status = aggregateExecutionStatus(runs.map((execution) => execution.status))
  if (status !== 'waiting for approval') return status
  const waiting = runs.filter((run) => run.status === 'waiting for approval')
  if (waiting.length > 0 && waiting.every((run) => acceptedCriticIds.has(run.executionId))) return 'accepted'
  return status
}

function executionLabel(run: NodeRun, acceptedCriticIds: ReadonlySet<string>): string {
  if (run.status === 'waiting for approval' && acceptedCriticIds.has(run.executionId)) return 'accepted'
  return run.status
}

function runsFor(nodeRuns: Record<string, NodeRun>, graphNodeId: string): NodeRun[] {
  const runs: NodeRun[] = []
  for (const run of Object.values(nodeRuns)) {
    if (run.graphNodeId === graphNodeId) runs.push(run)
  }
  return runs
}

function cardNode(
  node: GraphSave['nodes'][number],
  runs: readonly NodeRun[],
  types: readonly NodeTypeEntry[],
  selected: boolean,
  onSourceClick: CardData['onSourceClick'],
  onTargetClick: CardData['onTargetClick'],
  onOpenArtifact: CardData['onOpenArtifact'],
  acceptedCriticIds: ReadonlySet<string>,
): CardNode {
  const latest = runs.at(-1)
  const status = aggregateExecutionStatus(runs.map((execution) => execution.status))
  const schema = types.find((entry) => entry.typeId === node.typeId)?.configSchema
  return {
    id: node.id,
    type: 'card',
    position: node.position,
    selected,
    ariaLabel: `${node.typeId} ${nodeName(node.config, node.id)}`,
    focusable: true,
    initialWidth: cardWidth,
    measured: { width: cardWidth, height: cardHeight },
    data: {
      executionId: latest?.executionId ?? '',
      typeId: node.typeId,
      name: nodeName(node.config, node.id),
      instruction: instructionText(schema, node.config),
      emotions: emotionList(schema, node.config),
      ports: (types.find((entry) => entry.typeId === node.typeId)?.ports ?? []).map((port) => ({
        id: port.id,
        direction: port.direction,
      })),
      aim: types.find((entry) => entry.typeId === node.typeId)?.targetMediaType != null,
      status,
      statusLabel: shownStatus(runs, acceptedCriticIds),
      delta: runs.find((execution) => execution.status === status && execution.delta)?.delta ?? null,
      tokenIn: latest?.tokenIn ?? null,
      tokenOut: latest?.tokenOut ?? null,
      artifact: latest?.artifact ?? null,
      onSourceClick,
      onTargetClick,
      onOpenArtifact,
    },
  }
}

function sameCardData(a: CardData, b: CardData): boolean {
  if (
    a.executionId !== b.executionId ||
    a.typeId !== b.typeId ||
    a.name !== b.name ||
    a.instruction !== b.instruction ||
    a.emotions.length !== b.emotions.length ||
    !a.emotions.every((item, index) => item === b.emotions[index]) ||
    a.status !== b.status ||
    a.statusLabel !== b.statusLabel ||
    a.delta !== b.delta ||
    a.tokenIn !== b.tokenIn ||
    a.tokenOut !== b.tokenOut ||
    (a.artifact?.sha256 ?? '') !== (b.artifact?.sha256 ?? '') ||
    a.aim !== b.aim ||
    a.ports.length !== b.ports.length
  ) {
    return false
  }
  return a.ports.every((port, index) => port.id === b.ports[index]?.id && port.direction === b.ports[index]?.direction)
}

export function mergeFlowNodes(existing: readonly CardNode[], incoming: readonly CardNode[], adoptPosition: boolean): CardNode[] {
  const byId = new Map(existing.map((node) => [node.id, node]))
  let changed = adoptPosition || existing.length !== incoming.length
  const next = incoming.map((node) => {
    const prev = byId.get(node.id)
    if (!prev) {
      changed = true
      return node
    }
    const selected = !adoptPosition && prev.dragging ? prev.selected : node.selected
    const position = adoptPosition ? node.position : prev.position
    const data = sameCardData(prev.data, node.data) ? prev.data : node.data
    if (!adoptPosition && prev.selected === selected && data === prev.data && prev.position === position) return prev
    changed = true
    return { ...prev, data, selected, position, ...(adoptPosition ? { dragging: false } : {}) }
  })
  if (!changed && next.every((node, index) => node === existing[index])) return existing as CardNode[]
  return next
}

function mergeFlowEdges(existing: readonly FlowEdge[], edges: GraphSave['edges']): FlowEdge[] {
  const byId = new Map(existing.map((edge) => [edge.id, edge]))
  let changed = existing.length !== edges.length
  const next = edges.map((edge) => {
    const prev = byId.get(edge.id)
    if (
      prev &&
      prev.source === edge.source &&
      prev.target === edge.target &&
      prev.sourceHandle === edge.sourcePort &&
      prev.targetHandle === edge.targetPort
    ) {
      return prev
    }
    changed = true
    const base: FlowEdge = {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourcePort,
      targetHandle: edge.targetPort,
    }
    return prev ? { ...prev, ...base } : base
  })
  if (!changed && next.every((edge, index) => edge === existing[index])) return existing as FlowEdge[]
  return next
}

function instructionText(schema: Record<string, unknown> | undefined, config: Record<string, unknown>): string {
  if (typeof config.instruction === 'string') return config.instruction
  const field = schemaFields(schema).find((item) => item.kind === 'string' && item.key !== 'targetNodeId')
  if (!field) return ''
  const value = config[field.key]
  return typeof value === 'string' ? value : ''
}

function emotionList(schema: Record<string, unknown> | undefined, config: Record<string, unknown>): string[] {
  const field = schemaFields(schema).find((item) => item.kind === 'string-array' && item.key === 'emotions')
  if (!field) return []
  const value = config[field.key]
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

function checklistItems(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.itemId !== 'string') return []
    return [{ itemId: item.itemId, text: typeof item.text === 'string' ? item.text : '' }]
  })
}

function handleFrom(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  const handle = target.closest('.react-flow__handle')
  return handle instanceof HTMLElement ? handle : null
}

function nodeIdFrom(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null
  const handle = target.closest('.react-flow__handle')
  const fromHandle = handle?.getAttribute('data-nodeid')
  if (fromHandle) return fromHandle
  const id = target.closest('.react-flow__node')?.getAttribute('data-id')
  return id || null
}

function gridPosition(index: number): { x: number; y: number } {
  return {
    x: 80 + (index % 4) * 260,
    y: 80 + Math.floor(index / 4) * 140,
  }
}

function overlapsCard(
  a: { x: number; y: number },
  b: { x: number; y: number },
): boolean {
  return Math.abs(a.x - b.x) < 240 && Math.abs(a.y - b.y) < 120
}

function nextPosition(nodes: { position: { x: number; y: number } }[]): { x: number; y: number } {
  let index = nodes.length
  let position = gridPosition(index)
  while (nodes.some((node) => overlapsCard(node.position, position))) {
    index += 1
    position = gridPosition(index)
  }
  return position
}

function nodeName(config: Record<string, unknown>, id: string): string {
  const kind = config.kind
  if (typeof kind === 'string' && kind !== '') return kind
  return id
}

function tokenText(tokenIn: number | null, tokenOut: number | null): string {
  const parts: string[] = []
  if (typeof tokenIn === 'number' && Number.isInteger(tokenIn)) parts.push(`in ${tokenIn}`)
  if (typeof tokenOut === 'number' && Number.isInteger(tokenOut)) parts.push(`out ${tokenOut}`)
  return parts.join(' ')
}

async function digestHex(bytes: Uint8Array): Promise<string> {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  const hashed = await crypto.subtle.digest('SHA-256', copy)
  return [...new Uint8Array(hashed)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

function hasPngSignature(bytes: Uint8Array): boolean {
  return hasSignature(bytes, pngSignature)
}

const jpegSignature = [0xff, 0xd8, 0xff] as const

function hasJpegSignature(bytes: Uint8Array): boolean {
  return hasSignature(bytes, jpegSignature)
}

function hasSignature(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false
  for (let index = 0; index < signature.length; index += 1) {
    if (bytes[index] !== signature[index]) return false
  }
  return true
}

function pngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null
  for (let index = 0; index < pngSignature.length; index += 1) {
    if (bytes[index] !== pngSignature[index]) return null
  }
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const width = view.getUint32(16, false)
  const height = view.getUint32(20, false)
  if (width === 0 || height === 0) return null
  return { width, height }
}

function pngDataUrl(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `data:image/png;base64,${btoa(binary)}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function executionChildIndex(executionId: string, parentId: string): number {
  const prefix = `${parentId}.`
  if (executionId.startsWith(prefix)) {
    const parsed = Number.parseInt(executionId.slice(prefix.length), 10)
    if (!Number.isNaN(parsed)) return parsed
  }
  const dot = executionId.lastIndexOf('.')
  if (dot >= 0) {
    const parsed = Number.parseInt(executionId.slice(dot + 1), 10)
    if (!Number.isNaN(parsed)) return parsed
  }
  return Number.MAX_SAFE_INTEGER
}

async function verifyPortraitPng(
  client: GraphClient,
  sha256: string,
): Promise<{ url: string; width: number; height: number } | null> {
  try {
    const bytes = await client.readBlob(sha256)
    const hash = await digestHex(bytes)
    if (hash !== sha256) return null
    const dims = pngDimensions(bytes)
    if (!dims) return null
    return { url: pngDataUrl(bytes), width: dims.width, height: dims.height }
  } catch {
    return null
  }
}

function planFromSnapshot(
  snapshot: unknown,
): { id: string; graphNodeId: string; typeId: string; config: Record<string, unknown>; meta: Record<string, unknown> }[] | null {
  if (!isRecord(snapshot) || !isRecord(snapshot.plan) || !Array.isArray(snapshot.plan.executions)) return null
  const executions: {
    id: string
    graphNodeId: string
    typeId: string
    config: Record<string, unknown>
    meta: Record<string, unknown>
  }[] = []
  for (const item of snapshot.plan.executions) {
    if (!isRecord(item)) continue
    if (typeof item.id !== 'string' || typeof item.graphNodeId !== 'string' || typeof item.typeId !== 'string') continue
    if (!isRecord(item.config)) continue
    executions.push({
      id: item.id,
      graphNodeId: item.graphNodeId,
      typeId: item.typeId,
      config: item.config,
      meta: isRecord(item.meta) ? item.meta : {},
    })
  }
  return executions
}
