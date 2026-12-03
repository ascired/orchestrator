import type { StatusEvent } from '@orchestrator/contracts'
import Database from 'better-sqlite3'

type SqliteDatabase = InstanceType<typeof Database>

export type RecordKind =
  | 'pin'
  | 'node-started'
  | 'node-finished'
  | 'model-call'
  | 'cache-hit'
  | 'checklist-result'
  | 'gate-decision'

export type ChecklistRow = {
  itemId: string
  result: 'met' | 'missed'
  reason: string | null
}

export type RecordEntry = {
  seq: number
  kind: RecordKind
  at: string
  executionId: string | null
  sha256s: string[]
  inputSha256s?: string[]
  rows?: ChecklistRow[]
  misses?: { itemId: string; reason: string }[]
  action?: 'reject' | 'accept'
  bibleVersionId?: string | null
  exemplarSha256s?: string[]
  tier?: string
  mode?: string
  amount?: string
  currency?: string | null
  tokenIn?: number | null
  tokenOut?: number | null
  errorMessage?: string
  cacheBypassed?: boolean
  bypassedNodeIds?: string[]
}

export type NewRecord = Omit<RecordEntry, 'seq'>

type ExecutionInsert = { id: string; graphNodeId: string; status: string }

type LiveRun = {
  events: StatusEvent[]
  listeners: Set<(event: StatusEvent) => void>
  done: Set<() => void>
  settled: boolean
}

export type RunSummaryRow = {
  id: string
  at: string
  routes: string
  hostedCost: string
  cacheBypassed?: boolean
  bypassedNodeIds?: string[]
}

export type RunStore = {
  create(input: {
    id: string
    graphId: string
    snapshot: unknown
    executions: ExecutionInsert[]
    bibleVersionId: string | null
    exemplarSha256s: string[]
    at: string
    cacheBypassed?: boolean
    bypassedNodeIds?: string[]
  }): void
  append(runId: string, entry: NewRecord): RecordEntry
  records(runId: string): RecordEntry[]
  list(graphId: string): RunSummaryRow[]
  setStatus(runId: string, executionId: string, status: string): void
  count(): number
  has(id: string): boolean
  snapshot(id: string): unknown
  replaceSnapshot(id: string, snapshot: unknown): void
  executions(runId: string): { id: string; graphNodeId: string; status: string }[]
  pushEvent(runId: string, event: StatusEvent): void
  events(runId: string): StatusEvent[]
  subscribe(runId: string, listener: (event: StatusEvent) => void): () => void
  settle(runId: string): void
  settled(runId: string): boolean
  onSettled(runId: string, listener: () => void): () => void
  reopen(runId: string): void
  remove(runId: string): boolean
  removeByGraph(graphId: string): void
  claimFailed(
    runId: string,
    executionId: string,
  ):
    | { result: 'claimed'; graphNodeId: string }
    | { result: 'missing-run' }
    | { result: 'missing-execution' }
    | { result: 'not-failed' }
}

export function createRunStore(db: SqliteDatabase): RunStore {
  db.exec(`CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    graph_id TEXT NOT NULL,
    snapshot TEXT NOT NULL
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS executions (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    graph_node_id TEXT NOT NULL,
    status TEXT NOT NULL,
    UNIQUE (run_id, graph_node_id)
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS record_entries (
    run_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    kind TEXT NOT NULL,
    at TEXT NOT NULL,
    execution_id TEXT,
    body TEXT NOT NULL,
    PRIMARY KEY (run_id, seq)
  )`)

  const executionColumns = db.prepare('PRAGMA table_info(executions)').all() as {
    name: string
    pk: number
  }[]
  const runScoped =
    executionColumns.find((column) => column.name === 'run_id')?.pk === 1 &&
    executionColumns.find((column) => column.name === 'id')?.pk === 2
  if (!runScoped) {
    db.transaction(() => {
      db.exec(`CREATE TABLE executions_migrated (
        id TEXT NOT NULL,
        run_id TEXT NOT NULL,
        graph_node_id TEXT NOT NULL,
        status TEXT NOT NULL,
        PRIMARY KEY (run_id, id)
      )`)
      db.exec(`INSERT INTO executions_migrated (id, run_id, graph_node_id, status)
        SELECT id, run_id, graph_node_id, status FROM executions ORDER BY rowid ASC`)
      db.exec('DROP TABLE executions')
      db.exec('ALTER TABLE executions_migrated RENAME TO executions')
    })()
  }

  const live = new Map<string, LiveRun>()
  const insertRun = db.prepare('INSERT INTO runs (id, graph_id, snapshot) VALUES (?, ?, ?)')
  const insertExecution = db.prepare(
    'INSERT INTO executions (id, run_id, graph_node_id, status) VALUES (?, ?, ?, ?)',
  )
  const insertRecord = db.prepare(
    'INSERT INTO record_entries (run_id, seq, kind, at, execution_id, body) VALUES (?, ?, ?, ?, ?, ?)',
  )
  const nextSeq = db.prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM record_entries WHERE run_id = ?')
  const updateStatus = db.prepare('UPDATE executions SET status = ? WHERE run_id = ? AND id = ?')
  const claimFailedStatus = db.prepare(
    'UPDATE executions SET status = ? WHERE run_id = ? AND id = ? AND status = ?',
  )
  const readExecution = db.prepare(
    'SELECT graph_node_id AS graphNodeId FROM executions WHERE run_id = ? AND id = ?',
  )
  const countRuns = db.prepare('SELECT COUNT(*) AS n FROM runs')
  const readRun = db.prepare('SELECT snapshot FROM runs WHERE id = ?')
  const writeSnapshot = db.prepare('UPDATE runs SET snapshot = ? WHERE id = ?')
  const readRecords = db.prepare(
    'SELECT seq, kind, at, execution_id AS executionId, body FROM record_entries WHERE run_id = ? ORDER BY seq ASC',
  )
  const readExecutions = db.prepare(
    'SELECT id, graph_node_id AS graphNodeId, status FROM executions WHERE run_id = ? ORDER BY rowid ASC',
  )
  const listByGraph = db.prepare(
    'SELECT id, snapshot FROM runs WHERE graph_id = ? ORDER BY rowid DESC',
  )
  const listIdsByGraph = db.prepare('SELECT id FROM runs WHERE graph_id = ?')
  const deleteRecordsByRun = db.prepare('DELETE FROM record_entries WHERE run_id = ?')
  const deleteExecutionsByRun = db.prepare('DELETE FROM executions WHERE run_id = ?')
  const deleteRunRow = db.prepare('DELETE FROM runs WHERE id = ?')
  const deleteRunCascade = db.transaction((runId: string) => {
    deleteRecordsByRun.run(runId)
    deleteExecutionsByRun.run(runId)
    return deleteRunRow.run(runId).changes > 0
  })
  const deleteGraphRuns = db.transaction((graphId: string) => {
    const rows = listIdsByGraph.all(graphId) as { id: string }[]
    for (const row of rows) {
      deleteRecordsByRun.run(row.id)
      deleteExecutionsByRun.run(row.id)
      deleteRunRow.run(row.id)
      live.delete(row.id)
    }
  })

  const createAll = db.transaction(
    (input: {
      id: string
      graphId: string
      snapshot: unknown
      executions: ExecutionInsert[]
      bibleVersionId: string | null
      exemplarSha256s: string[]
      at: string
      cacheBypassed?: boolean
      bypassedNodeIds?: string[]
    }) => {
      insertRun.run(input.id, input.graphId, JSON.stringify(input.snapshot))
      for (const execution of input.executions) {
        insertExecution.run(execution.id, input.id, execution.graphNodeId, execution.status)
      }
      const pin: Record<string, unknown> = {
        sha256s: input.exemplarSha256s,
        bibleVersionId: input.bibleVersionId,
        exemplarSha256s: input.exemplarSha256s,
      }
      if (input.cacheBypassed === true) pin.cacheBypassed = true
      if (input.bypassedNodeIds && input.bypassedNodeIds.length > 0) pin.bypassedNodeIds = input.bypassedNodeIds
      insertRecord.run(input.id, 1, 'pin', input.at, null, JSON.stringify(pin))
    },
  )

  function ensure(runId: string): LiveRun {
    const existing = live.get(runId)
    if (existing) return existing
    const created: LiveRun = { events: [], listeners: new Set(), done: new Set(), settled: false }
    live.set(runId, created)
    return created
  }

  function recordsFor(runId: string): RecordEntry[] {
    const rows = readRecords.all(runId) as {
      seq: number
      kind: RecordKind
      at: string
      executionId: string | null
      body: string
    }[]
    return rows.map((row) => {
      const body = JSON.parse(row.body) as Record<string, unknown>
      const entry: RecordEntry = {
        seq: row.seq,
        kind: row.kind,
        at: row.at,
        executionId: row.executionId,
        sha256s: stringList(body.sha256s),
      }
      if (isSha256List(body.inputSha256s)) entry.inputSha256s = body.inputSha256s
      const checklist = checklistRows(body.rows)
      if (checklist) entry.rows = checklist
      const misses = missRows(body.misses)
      if (misses) entry.misses = misses
      if (body.action === 'reject' || body.action === 'accept') entry.action = body.action
      if ('bibleVersionId' in body) entry.bibleVersionId = body.bibleVersionId as string | null
      if ('exemplarSha256s' in body) entry.exemplarSha256s = stringList(body.exemplarSha256s)
      if (typeof body.tier === 'string') entry.tier = body.tier
      if (typeof body.mode === 'string') entry.mode = body.mode
      if (typeof body.amount === 'string') entry.amount = body.amount
      if ('currency' in body) entry.currency = (body.currency as string | null) ?? null
      if ('tokenIn' in body) entry.tokenIn = integerOrNull(body.tokenIn)
      if ('tokenOut' in body) entry.tokenOut = integerOrNull(body.tokenOut)
      if (typeof body.errorMessage === 'string' && body.errorMessage !== '') entry.errorMessage = body.errorMessage
      if (body.cacheBypassed === true) entry.cacheBypassed = true
      if (
        Array.isArray(body.bypassedNodeIds) &&
        body.bypassedNodeIds.every((item) => typeof item === 'string' && item !== '')
      ) {
        entry.bypassedNodeIds = body.bypassedNodeIds
      }
      return entry
    })
  }

  return {
    create(input) {
      createAll(input)
      ensure(input.id)
    },
    append(runId, entry) {
      const seq = (nextSeq.get(runId) as { seq: number }).seq
      const body: Record<string, unknown> = { sha256s: entry.sha256s }
      if (entry.inputSha256s !== undefined) body.inputSha256s = entry.inputSha256s
      if (entry.rows !== undefined) body.rows = entry.rows
      if (entry.misses !== undefined) body.misses = entry.misses
      if (entry.action !== undefined) body.action = entry.action
      if (entry.bibleVersionId !== undefined) body.bibleVersionId = entry.bibleVersionId
      if (entry.exemplarSha256s !== undefined) body.exemplarSha256s = entry.exemplarSha256s
      if (entry.tier !== undefined) body.tier = entry.tier
      if (entry.mode !== undefined) body.mode = entry.mode
      if (entry.amount !== undefined) body.amount = entry.amount
      if (entry.currency !== undefined) body.currency = entry.currency
      if (entry.tokenIn !== undefined) body.tokenIn = entry.tokenIn
      if (entry.tokenOut !== undefined) body.tokenOut = entry.tokenOut
      if (entry.errorMessage !== undefined) body.errorMessage = entry.errorMessage
      insertRecord.run(runId, seq, entry.kind, entry.at, entry.executionId, JSON.stringify(body))
      return { ...entry, seq }
    },
    records(runId) {
      return recordsFor(runId)
    },
    list(graphId) {
      const rows = listByGraph.all(graphId) as { id: string; snapshot: string }[]
      return rows.map((row) => {
        let entries: RecordEntry[] = []
        try {
          entries = recordsFor(row.id)
        } catch {
          entries = []
        }
        const pin = entries.find((entry) => entry.kind === 'pin')
        const amounts = entries
          .filter((entry) => entry.kind === 'model-call' || entry.kind === 'cache-hit')
          .map((entry) => entry.amount ?? '0')
        let snapshot: unknown
        try {
          snapshot = JSON.parse(row.snapshot) as unknown
        } catch {
          snapshot = null
        }
        const summary: RunSummaryRow = {
          id: row.id,
          at: pin?.at ?? '',
          routes: formatRoutes(snapshot),
          hostedCost: sumAmounts(amounts),
        }
        if (pin?.cacheBypassed === true) summary.cacheBypassed = true
        if (pin?.bypassedNodeIds && pin.bypassedNodeIds.length > 0) summary.bypassedNodeIds = pin.bypassedNodeIds
        return summary
      })
    },
    setStatus(runId, executionId, status) {
      updateStatus.run(status, runId, executionId)
    },
    count() {
      return (countRuns.get() as { n: number }).n
    },
    has(id) {
      return readRun.get(id) !== undefined
    },
    snapshot(id) {
      const row = readRun.get(id) as { snapshot: string } | undefined
      if (!row) return null
      return JSON.parse(row.snapshot) as unknown
    },
    replaceSnapshot(id, snapshot) {
      writeSnapshot.run(JSON.stringify(snapshot), id)
    },
    executions(runId) {
      return readExecutions.all(runId) as { id: string; graphNodeId: string; status: string }[]
    },
    pushEvent(runId, event) {
      const run = ensure(runId)
      run.events.push(event)
      for (const listener of run.listeners) listener(event)
    },
    events(runId) {
      return [...(live.get(runId)?.events ?? [])]
    },
    subscribe(runId, listener) {
      const run = ensure(runId)
      run.listeners.add(listener)
      return () => {
        run.listeners.delete(listener)
      }
    },
    settle(runId) {
      const run = ensure(runId)
      if (run.settled) return
      run.settled = true
      for (const listener of run.done) listener()
    },
    settled(runId) {
      return live.get(runId)?.settled ?? false
    },
    onSettled(runId, listener) {
      const run = ensure(runId)
      if (run.settled) {
        listener()
        return () => {}
      }
      run.done.add(listener)
      return () => {
        run.done.delete(listener)
      }
    },
    reopen(runId) {
      ensure(runId).settled = false
    },
    remove(runId) {
      live.delete(runId)
      return deleteRunCascade(runId)
    },
    removeByGraph(graphId) {
      deleteGraphRuns(graphId)
    },
    claimFailed(runId, executionId) {
      if (readRun.get(runId) === undefined) return { result: 'missing-run' }
      const row = readExecution.get(runId, executionId) as { graphNodeId: string } | undefined
      if (!row) return { result: 'missing-execution' }
      const changed = claimFailedStatus.run('queued', runId, executionId, 'failed')
      if (changed.changes !== 1) return { result: 'not-failed' }
      return { result: 'claimed', graphNodeId: row.graphNodeId }
    },
  }
}

function checklistRows(value: unknown): ChecklistRow[] | undefined {
  if (!Array.isArray(value)) return undefined
  const rows: ChecklistRow[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') return undefined
    const row = item as Record<string, unknown>
    if (typeof row.itemId !== 'string' || row.itemId === '') return undefined
    if (row.result === 'met' && row.reason === null) {
      rows.push({ itemId: row.itemId, result: 'met', reason: null })
      continue
    }
    if (row.result === 'missed' && typeof row.reason === 'string' && row.reason !== '') {
      rows.push({ itemId: row.itemId, result: 'missed', reason: row.reason })
      continue
    }
    return undefined
  }
  return rows
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : []
}

function isSha256List(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string' && /^[0-9a-f]{64}$/.test(item))
}

function missRows(value: unknown): { itemId: string; reason: string }[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: { itemId: string; reason: string }[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return undefined
    const itemId = (item as { itemId?: unknown }).itemId
    const reason = (item as { reason?: unknown }).reason
    if (typeof itemId !== 'string' || itemId === '' || typeof reason !== 'string') return undefined
    out.push({ itemId, reason })
  }
  return out
}

function integerOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null
}

function formatRoutes(snapshot: unknown): string {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return ''
  const routes = (snapshot as { routes?: unknown }).routes
  if (!Array.isArray(routes)) return ''
  return routes
    .filter(
      (route): route is { tier: string; mode: string } =>
        !!route &&
        typeof route === 'object' &&
        typeof (route as { tier?: unknown }).tier === 'string' &&
        typeof (route as { mode?: unknown }).mode === 'string',
    )
    .map((route) => `${route.tier} ${route.mode}`)
    .join(' · ')
}

function sumAmounts(amounts: readonly string[]): string {
  let total = '0'
  for (const amount of amounts) total = addDecimal(total, amount)
  return total
}

function addDecimal(left: string, right: string): string {
  const a = parseDecimal(left)
  const b = parseDecimal(right)
  if (!a || !b) return left
  const scale = Math.max(a.frac.length, b.frac.length)
  const aDigits = BigInt(`${a.sign < 0 ? '-' : ''}${a.whole}${a.frac.padEnd(scale, '0') || '0'}`)
  const bDigits = BigInt(`${b.sign < 0 ? '-' : ''}${b.whole}${b.frac.padEnd(scale, '0') || '0'}`)
  const sum = aDigits + bDigits
  const negative = sum < 0n
  const abs = negative ? -sum : sum
  const raw = abs.toString().padStart(scale + 1, '0')
  const whole = scale === 0 ? raw : raw.slice(0, -scale) || '0'
  const frac = scale === 0 ? '' : raw.slice(-scale).replace(/0+$/, '')
  const body = frac === '' ? whole : `${whole}.${frac}`
  return negative && body !== '0' ? `-${body}` : body
}

function parseDecimal(value: string): { sign: 1 | -1; whole: string; frac: string } | null {
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(value)
  if (!match) return null
  return {
    sign: match[1] === '-' ? -1 : 1,
    whole: match[2] ?? '0',
    frac: match[3] ?? '',
  }
}
