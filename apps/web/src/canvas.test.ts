import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { errorCodes, geometrySettingsSchema, pngMediaType, textMediaType, type BibleVersion, type ExemplarRef, type GraphDocument, type GraphSummary, type NodeTypeEntry, type StatusEvent } from '@orchestrator/contracts'
import { GraphRequestError, type GraphClient } from './api.ts'

GlobalRegistrator.register({ url: 'http://127.0.0.1:5173/' })
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const { act } = await import('react')
const { createRoot } = await import('react-dom/client')
const { Canvas, mergeFlowNodes } = await import('./canvas.tsx')

const savedId = '00000000-0000-4000-8000-0000000000aa'
const nodeId = '00000000-0000-4000-8000-0000000000bb'
const edgeId = '00000000-0000-4000-8000-0000000000cc'
const savedNode = {
  id: nodeId,
  typeId: 'note',
  position: { x: 10, y: 20 },
  config: {},
}

function documentOf(name: string): GraphDocument {
  return {
    schemaVersion: 1,
    id: savedId,
    name,
        nodes: [
      {
        id: nodeId,
        typeId: 'note',
        position: { x: 10, y: 20 },
        config: {},
      },
      {
        id: '00000000-0000-4000-8000-0000000000dd',
        typeId: 'note',
        position: { x: 80, y: 20 },
        config: {},
      },
    ],
    edges: [
      {
        id: edgeId,
        source: nodeId,
        sourcePort: 'out',
        target: '00000000-0000-4000-8000-0000000000dd',
        targetPort: 'in',
      },
    ],
  }
}

function setInputValue(field: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(field, value)
  field.dispatchEvent(new window.Event('input', { bubbles: true }))
}

function text(): string {
  return document.body.textContent ?? ''
}

function button(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find((item) => item.textContent === label)
  if (!(found instanceof HTMLButtonElement)) throw new Error(`Missing button ${label}`)
  return found
}

const schemaDialect = 'https://json-schema.org/draft/2020-12/schema'

const listedType: NodeTypeEntry = {
  typeId: 'fixture.sample',
  configSchema: {
    $schema: schemaDialect,
    type: 'object',
    additionalProperties: false,
    required: ['mood', 'line'],
    properties: {
      mood: { type: 'string', enum: ['calm', 'sharp'], title: 'Mood' },
      line: { type: 'string', title: 'Line' },
    },
  },
  ports: [{ id: 'out', direction: 'out', mediaType: 'text', required: true }],
  targetMediaType: null,
}

const enumOnlyType: NodeTypeEntry = {
  typeId: 'fixture.enum',
  configSchema: {
    $schema: schemaDialect,
    type: 'object',
    properties: {
      shade: { type: 'string', enum: ['red', 'blue'], title: 'Shade' },
    },
  },
  ports: [],
  targetMediaType: null,
}

type CanvasClient = Omit<
  GraphClient,
  | 'nodeTypes'
  | 'listBibleVersions'
  | 'storeBibleVersion'
  | 'deleteBibleVersion'
  | 'listExemplars'
  | 'storeExemplar'
  | 'storeImage'
  | 'readBlob'
  | 'listRuns'
  | 'deleteArtifact'
  | 'deleteExemplar'
  | 'listTierRoutes'
  | 'setTierRoute'
  | 'setTierRoutes'
  | 'setOpenRouterCredential'
  | 'clearOpenRouterCredential'
  | 'startRun'
  | 'retryExecution'
  | 'decide'
  | 'exportRun'
  | 'editAndRerun'
  | 'raiseTheBound'
  | 'openRun'
  | 'subscribeRun'
  | 'deleteGraph'
  | 'deleteRun'
> & {
  nodeTypes?: GraphClient['nodeTypes']
  listBibleVersions?: GraphClient['listBibleVersions']
  storeBibleVersion?: GraphClient['storeBibleVersion']
  deleteBibleVersion?: GraphClient['deleteBibleVersion']
  listExemplars?: GraphClient['listExemplars']
  storeExemplar?: GraphClient['storeExemplar']
  storeImage?: GraphClient['storeImage']
  readBlob?: GraphClient['readBlob']
  listRuns?: GraphClient['listRuns']
  deleteGraph?: GraphClient['deleteGraph']
  deleteRun?: GraphClient['deleteRun']
  deleteArtifact?: GraphClient['deleteArtifact']
  deleteExemplar?: GraphClient['deleteExemplar']
  listTierRoutes?: GraphClient['listTierRoutes']
  setTierRoute?: GraphClient['setTierRoute']
  setTierRoutes?: GraphClient['setTierRoutes']
  setOpenRouterCredential?: GraphClient['setOpenRouterCredential']
  clearOpenRouterCredential?: GraphClient['clearOpenRouterCredential']
  startRun?: GraphClient['startRun']
  retryExecution?: GraphClient['retryExecution']
  decide?: GraphClient['decide']
  exportRun?: GraphClient['exportRun']
  editAndRerun?: GraphClient['editAndRerun']
  raiseTheBound?: GraphClient['raiseTheBound']
  openRun?: GraphClient['openRun']
  subscribeRun?: GraphClient['subscribeRun']
}

async function render(client: CanvasClient) {
  const ready: GraphClient = {
    save: client.save,
    list: client.list,
    open: client.open,
    deleteGraph:
      client.deleteGraph ??
      (async () => {
        throw new Error('delete graph should not run')
      }),
    deleteRun:
      client.deleteRun ??
      (async () => {
        throw new Error('delete run should not run')
      }),
    nodeTypes: client.nodeTypes ?? (async () => []),
    listBibleVersions: client.listBibleVersions ?? (async () => []),
    storeBibleVersion:
      client.storeBibleVersion ??
      (async () => {
        throw new Error('store bible should not run')
      }),
    deleteBibleVersion:
      client.deleteBibleVersion ??
      (async () => {
        throw new Error('delete bible should not run')
      }),
    listExemplars: client.listExemplars ?? (async () => []),
    storeExemplar:
      client.storeExemplar ??
      (async () => {
        throw new Error('store exemplar should not run')
      }),
    storeImage:
      client.storeImage ??
      (async () => {
        throw new Error('store image should not run')
      }),
    readBlob:
      client.readBlob ??
      (async () => {
        throw new Error('read should not run')
      }),
    listRuns:
      client.listRuns ??
      (async () => {
        throw new Error('list runs should not run')
      }),
    deleteArtifact:
      client.deleteArtifact ??
      (async () => {
        throw new Error('delete should not run')
      }),
    deleteExemplar:
      client.deleteExemplar ??
      (async () => {
        throw new Error('delete exemplar should not run')
      }),
    listTierRoutes:
      client.listTierRoutes ??
      (async () => ({ routes: [], credentialPresent: false })),
    setTierRoute:
      client.setTierRoute ??
      (async () => {
        throw new Error('set tier should not run')
      }),
    setTierRoutes:
      client.setTierRoutes ??
      (async (inputs) => {
        if (!client.setTierRoute) throw new Error('set tier should not run')
        const stored = []
        for (const input of inputs) stored.push(await client.setTierRoute(input))
        return stored
      }),
    setOpenRouterCredential:
      client.setOpenRouterCredential ??
      (async () => {
        throw new Error('set credential should not run')
      }),
    clearOpenRouterCredential:
      client.clearOpenRouterCredential ??
      (async () => {
        throw new Error('clear credential should not run')
      }),
    startRun:
      client.startRun ??
      (async () => {
        throw new Error('start should not run')
      }),
    retryExecution:
      client.retryExecution ??
      (async () => {
        throw new Error('retry should not run')
      }),
    decide:
      client.decide ??
      (async () => {
        throw new Error('decide should not run')
      }),
    exportRun:
      client.exportRun ??
      (async () => {
        throw new Error('export should not run')
      }),
    editAndRerun:
      client.editAndRerun ??
      (async () => {
        throw new Error('edit and rerun should not run')
      }),
    raiseTheBound:
      client.raiseTheBound ??
      (async () => {
        throw new Error('raise the bound should not run')
      }),
    openRun:
      client.openRun ??
      (async () => {
        throw new Error('open run should not run')
      }),
    subscribeRun:
      client.subscribeRun ??
      (() => {
        throw new Error('subscribe should not run')
      }),
  }
  const { createElement } = await import('react')
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(Canvas, { client: ready }))
  })
  return {
    async cleanup() {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
}

test('a cold canvas shows no run and withholds the list', async () => {
  let listed = false
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      listed = true
      return []
    },
    async nodeTypes() {
      return new Promise(() => {})
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  assert.equal(listed, false)
  assert.equal(text().includes('No saved Graphs.'), false)
  assert.equal(text().includes("Couldn't read the list."), false)
  assert.equal(text().includes('running'), false)
  assert.equal(document.querySelector('.inspector')?.textContent, '')
  assert.equal(document.querySelector('.node-type-field'), null)
  assert.equal(document.querySelector('.name-field'), null)
  await view.cleanup()
})

test('the list shows the empty sentence only after a successful empty read', async () => {
  let resolveList: (graphs: GraphSummary[]) => void = () => {}
  const view = await render({
    async save() {
      throw new Error('no')
    },
    list: () => new Promise((resolve) => {
      resolveList = resolve
    }),
    async open() {
      throw new Error('no')
    },
  })
  await act(async () => {
    button('Graphs').click()
  })
  assert.equal(document.querySelector('[data-list-phase]')?.getAttribute('data-list-phase'), 'loading')
  assert.equal(text().includes('No saved Graphs.'), false)
  assert.equal(text().includes("Couldn't read the list."), false)
  await act(async () => {
    resolveList([])
  })
  assert.match(text(), /No saved Graphs\./)
  await view.cleanup()
})

test('a failed list does not look empty', async () => {
  const view = await render({
    async save() {
      throw new Error('no')
    },
    async list() {
      throw new Error('disk')
    },
    async open() {
      throw new Error('no')
    },
  })
  await act(async () => {
    button('Graphs').click()
  })
  assert.match(text(), /Couldn't read the list\./)
  assert.equal(text().includes('No saved Graphs.'), false)
  await view.cleanup()
})

test('Enter on Save stores the empty canvas and shows a failure code', async () => {
  const calls: unknown[] = []
  let fail = false
  const view = await render({
    async save(body) {
      calls.push(body)
      if (fail) {
        const { GraphRequestError } = await import('./api.ts')
        throw new GraphRequestError('invalid-graph', 'The graph document is invalid.')
      }
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: [savedNode], edges: [] }
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('no')
    },
  })
  const save = button('Save')
  save.focus()
  await act(async () => {
    save.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.deepEqual(calls, [{ schemaVersion: 1, nodes: [], edges: [] }])
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-document-id'), savedId)

  await act(async () => {
    save.click()
  })
  assert.equal(calls.length, 2)
  const posted = calls[1] as { id?: string; name?: string; nodes: unknown[] }
  assert.equal(posted.id, savedId)
  assert.equal(posted.name, 'Untitled')
  assert.deepEqual(posted.nodes, [savedNode])

  fail = true
  await act(async () => {
    save.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.match(text(), /invalid-graph/)
  assert.match(text(), /The graph document is invalid\./)
  await view.cleanup()

  const clicked: unknown[] = []
  const clickedView = await render({
    async save(body) {
      clicked.push(body)
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: [], edges: [] }
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('no')
    },
  })
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(clicked, [{ schemaVersion: 1, nodes: [], edges: [] }])
  await clickedView.cleanup()
})

test('Enter on a row reopens that document, and a missing id leaves the canvas unchanged', async () => {
  const opened = documentOf('Letter')
  let missing = false
  let openedCount = 0
  const view = await render({
    async save() {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: [], edges: [] }
    },
    async list() {
      return [{ id: savedId, name: 'Letter' }]
    },
    async open(id) {
      openedCount += 1
      assert.equal(id, savedId)
      if (missing) {
        const { GraphRequestError } = await import('./api.ts')
        throw new GraphRequestError('not-found', 'No graph with that id.')
      }
      return opened
    },
  })
  await act(async () => {
    button('Graphs').click()
  })
  const row = document.querySelector<HTMLButtonElement>('[data-graph-row]')
  assert.ok(row)
  assert.equal(document.activeElement, row)
  await act(async () => {
    row.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-document-id'), savedId)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-node-count'), '2')
  assert.equal(document.querySelector('.flow')?.getAttribute('data-flow-edge-ids'), edgeId)

  await act(async () => {
    row.click()
  })
  assert.equal(openedCount, 2)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-node-count'), '2')
  assert.equal(document.querySelector('.flow')?.getAttribute('data-flow-edge-ids'), edgeId)

  missing = true
  await act(async () => {
    row.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-node-count'), '2')
  assert.equal(document.querySelector('.flow')?.getAttribute('data-flow-edge-ids'), edgeId)
  assert.match(text(), /not-found/)
  assert.match(text(), /No graph with that id\./)
  await view.cleanup()
})

test('Enter in the row field saves that name, and Esc cancels or closes the list', async () => {
  const saves: { id?: string; name?: string; nodes: unknown[] }[] = []
  const view = await render({
    async save(body) {
      saves.push(body)
      return {
        schemaVersion: 1,
        id: savedId,
        name: body.name?.trim() ? body.name : 'Untitled',
        nodes: body.nodes,
        edges: body.edges,
      }
    },
    async list() {
      return [{ id: savedId, name: 'Letter' }]
    },
    async open() {
      return documentOf('Letter')
    },
  })
  await act(async () => {
    button('Graphs').click()
  })
  assert.equal(document.querySelector('.name-field'), null)
  const renameBtn = document.querySelector<HTMLButtonElement>('[data-graph-rename]')
  assert.ok(renameBtn)
  await act(async () => {
    renameBtn.click()
  })
  const field = document.querySelector('.name-field')
  assert.ok(field instanceof HTMLInputElement)
  assert.equal(field.placeholder, 'Graph name')
  await act(async () => {
    field.focus()
    setInputValue(field, 'Lore')
  })
  await act(async () => {
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(saves.at(-1)?.id, savedId)
  assert.equal(saves.at(-1)?.name, 'Lore')
  assert.equal(saves.at(-1)?.nodes.length, 2)
  assert.match(text(), /Lore/)
  assert.equal(document.querySelector('.name-field'), null)

  // Re-enter rename via pencil, test Esc cancel, then test checkmark confirm
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-rename]')?.click()
  })
  const field2 = document.querySelector('.name-field')
  assert.ok(field2 instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(field2, 'Nope')
    field2.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  })
  assert.equal(document.querySelector('.name-field'), null)
  assert.equal(document.querySelector('.graphs-panel') !== null, true)

  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-rename]')?.click()
  })
  const field3 = document.querySelector('.name-field')
  assert.ok(field3 instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(field3, 'Chronicle')
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-rename-confirm]')?.click()
  })
  assert.equal(saves.at(-1)?.name, 'Chronicle')
  assert.equal(document.querySelector('.name-field'), null)

  const row = document.querySelector<HTMLButtonElement>('[data-graph-row]')
  assert.ok(row)
  await act(async () => {
    row.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  })
  assert.equal(document.querySelector('.graphs-panel'), null)
  assert.equal(document.activeElement, button('Graphs'))
  await view.cleanup()
})

function typeField(): HTMLInputElement {
  const field = document.querySelector('.node-type-field')
  if (!(field instanceof HTMLInputElement)) throw new Error('Missing Node type field')
  return field
}

function offeredIds(): string[] {
  return [...document.querySelectorAll('.node-type-ids li')].map((item) => item.textContent ?? '')
}

function nodeCount(): string | null {
  return document.querySelector('.canvas')?.getAttribute('data-node-count') ?? null
}

test('an empty type list offers the field and no ids', async () => {
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  assert.equal(typeField() instanceof HTMLInputElement, true)
  assert.equal(button('Place').textContent, 'Place')
  assert.deepEqual(offeredIds(), [])
  assert.equal(document.querySelector('[data-type-refusal]'), null)
  assert.equal(document.querySelector('[data-type-list-error]'), null)
  assert.equal(text().includes('That Node type is not registered.'), false)
  assert.equal(nodeCount(), '0')
  await view.cleanup()
})

test('an unread type list withholds the field and does not look empty', async () => {
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    nodeTypes: () => new Promise(() => {}),
    async open() {
      throw new Error('open should not run')
    },
  })
  assert.equal(document.querySelector('.node-type-field'), null)
  assert.equal([...document.querySelectorAll('button')].some((item) => item.textContent === 'Place'), false)
  assert.equal(document.querySelector('[data-type-refusal]'), null)
  assert.equal(document.querySelector('[data-type-list-error]'), null)
  assert.equal(text().includes('That Node type is not registered.'), false)
  assert.equal(text().includes("Couldn't read the list."), false)
  assert.equal(nodeCount(), '0')
  await view.cleanup()
})

test('a failed type list does not look empty', async () => {
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async nodeTypes() {
      throw new Error('unreadable')
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  assert.equal(document.querySelector('[data-type-list-error]')?.textContent, "Couldn't read the list.")
  assert.equal(document.querySelector('.node-type-field'), null)
  assert.equal([...document.querySelectorAll('button')].some((item) => item.textContent === 'Place'), false)
  assert.equal(document.querySelector('[data-type-refusal]'), null)
  assert.equal(text().includes('That Node type is not registered.'), false)
  assert.equal(nodeCount(), '0')
  await view.cleanup()
})

test('Enter and Place on an unregistered id add no node', async () => {
  let saved = 0
  const view = await render({
    async save() {
      saved += 1
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  const field = typeField()
  await act(async () => {
    setInputValue(field, 'game.text')
  })
  await act(async () => {
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(document.querySelector('[data-type-refusal]')?.textContent, 'That Node type is not registered.')
  assert.equal(nodeCount(), '0')
  assert.equal(saved, 0)
  assert.equal(document.querySelector('.react-flow__node'), null)
  await act(async () => {
    button('Place').click()
  })
  assert.equal(document.querySelector('[data-type-refusal]')?.textContent, 'That Node type is not registered.')
  assert.equal(nodeCount(), '0')
  assert.equal(saved, 0)
  assert.equal(document.querySelector('.react-flow__node'), null)
  await view.cleanup()
})

test('a blank field is not an attempt', async () => {
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  const field = typeField()
  await act(async () => {
    setInputValue(field, '   ')
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(document.querySelector('[data-type-refusal]'), null)
  assert.equal(nodeCount(), '0')
  assert.equal(document.querySelector('.react-flow__node'), null)
  await act(async () => {
    button('Place').click()
  })
  assert.equal(document.querySelector('[data-type-refusal]'), null)
  assert.equal(text().includes('That Node type is not registered.'), false)
  assert.equal(nodeCount(), '0')
  assert.equal(document.querySelector('.react-flow__node'), null)

  await act(async () => {
    setInputValue(field, 'game.text')
  })
  await act(async () => {
    button('Place').click()
  })
  assert.equal(document.querySelector('[data-type-refusal]')?.textContent, 'That Node type is not registered.')
  await act(async () => {
    setInputValue(field, '')
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(document.querySelector('[data-type-refusal]'), null)
  assert.equal(nodeCount(), '0')
  await view.cleanup()
})

function graphNodes(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('.react-flow__node')]
}

function nodePosition(node: HTMLElement): { x: number; y: number } {
  const match = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(node.style.transform)
  if (!match) throw new Error(`Missing position for ${node.getAttribute('data-id')}`)
  return { x: Number(match[1]), y: Number(match[2]) }
}

function inspectorControls(): (HTMLSelectElement | HTMLTextAreaElement)[] {
  return [...document.querySelectorAll('.inspector .field-control')].filter(
    (item): item is HTMLSelectElement | HTMLTextAreaElement =>
      item instanceof HTMLSelectElement || item instanceof HTMLTextAreaElement,
  )
}

function labelTitle(label: Element): string {
  const text = [...label.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)
  return text?.textContent?.trim() ?? ''
}

function setControlValue(field: HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLSelectElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  setter?.call(field, value)
  field.dispatchEvent(new window.Event('input', { bubbles: true }))
  field.dispatchEvent(new window.Event('change', { bubbles: true }))
}

async function settlePlaceFocus() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

async function place(typeId: string) {
  await act(async () => {
    setInputValue(typeField(), typeId)
  })
  await act(async () => {
    button('Place').click()
  })
  await settlePlaceFocus()
}

test('a listed id is added and selected, and the node reads idle', async () => {
  let saved = 0
  const view = await render({
    async save() {
      saved += 1
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [listedType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  assert.deepEqual(offeredIds(), ['fixture.sample'])
  assert.equal(text().includes('https://json-schema.org'), false)
  assert.equal(text().includes('game.text'), false)
  assert.equal(document.querySelector('.inspector')?.textContent, '')
  await place('fixture.sample')
  assert.equal(document.querySelector('[data-type-refusal]'), null)
  assert.equal(text().includes('That Node type is not registered.'), false)
  assert.equal(nodeCount(), '1')
  assert.equal(saved, 0)
  const node = graphNodes()[0]
  assert.ok(node)
  assert.equal(document.activeElement, node)
  const toolbar = document.querySelector('.toolbar')
  assert.ok(toolbar)
  assert.equal((toolbar.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0, true)
  assert.equal(node.classList.contains('selected'), true)
  assert.equal(node.classList.contains('draggable'), true)
  assert.equal(node.querySelector('.node-type')?.textContent, 'fixture.sample')
  assert.equal(node.querySelector('.node-name')?.textContent, node.getAttribute('data-id'))
  assert.equal(node.querySelector('.node-status')?.textContent, 'idle')
  assert.equal(node.querySelector('.node-instruction')?.textContent, '')
  assert.equal(node.textContent?.includes('fixture.sample'), true)
  assert.equal(node.querySelector('button, a, input'), null)
  assert.deepEqual(nodePosition(node), { x: 80, y: 80 })
  const labels = [...document.querySelectorAll('.inspector .field-label')].map(labelTitle)
  assert.deepEqual(labels, ['Mood', 'Line'])
  const [mood, line] = inspectorControls()
  assert.ok(mood instanceof HTMLSelectElement)
  assert.ok(line instanceof HTMLTextAreaElement)
  assert.deepEqual([...mood.options].map((option) => option.value), ['calm', 'sharp'])
  assert.equal(mood.value, 'calm')
  assert.equal(line.value, '')
  const field = typeField()
  await act(async () => {
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  await settlePlaceFocus()
  const placed = graphNodes()
  assert.equal(placed.length, 2)
  assert.equal(placed[0]?.classList.contains('selected'), false)
  assert.equal(placed[1]?.classList.contains('selected'), true)
  assert.equal(document.activeElement, placed[1])
  assert.equal(placed[1]?.getAttribute('aria-label'), `fixture.sample ${placed[1]?.getAttribute('data-id')}`)
  assert.deepEqual([...document.querySelectorAll('.inspector .field-label')].map(labelTitle), ['Mood', 'Line'])
  await view.cleanup()
})

test('editing schema fields shows the instruction on the node', async () => {
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [listedType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  await place('fixture.sample')
  const [mood, line] = inspectorControls()
  assert.ok(mood instanceof HTMLSelectElement)
  assert.ok(line instanceof HTMLTextAreaElement)
  await act(async () => {
    setControlValue(mood, 'sharp')
    setControlValue(line, 'Hold the gate.')
  })
  const node = graphNodes()[0]
  assert.ok(node)
  assert.equal(node.querySelector('.node-instruction')?.textContent, 'Hold the gate.')
  assert.equal(node.querySelector('.node-status')?.textContent, 'idle')
  assert.equal(mood.value, 'sharp')
  await view.cleanup()
})

test('Enter opens the inspector, Tab moves through the fields, and Esc returns to the node', async () => {
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [listedType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  await place('fixture.sample')
  const node = graphNodes()[0]
  assert.ok(node)
  node.focus()
  await act(async () => {
    node.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  const [mood, line] = inspectorControls()
  assert.ok(mood instanceof HTMLSelectElement)
  assert.ok(line instanceof HTMLTextAreaElement)
  assert.equal(document.activeElement, mood)
  await act(async () => {
    mood.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
  })
  assert.equal(document.activeElement, line)
  await act(async () => {
    line.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, shiftKey: true }))
  })
  assert.equal(document.activeElement, mood)
  await act(async () => {
    mood.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  })
  assert.equal(document.activeElement, node)
  assert.equal(document.querySelector('.inspector .field-control') !== null, true)
  assert.equal(node.querySelector('.node-status')?.textContent, 'idle')
  await view.cleanup()
})

test('save without a visit stores the defaults, and reopen keeps them', async () => {
  const saves: { nodes: { id: string; typeId: string; position: { x: number; y: number }; config: Record<string, unknown> }[] }[] = []
  let stored: GraphDocument | null = null
  const view = await render({
    async save(body) {
      saves.push(body)
      stored = {
        schemaVersion: 1,
        id: savedId,
        name: 'Untitled',
        nodes: body.nodes,
        edges: body.edges,
      }
      return stored
    },
    async list() {
      return [{ id: savedId, name: 'Untitled' }]
    },
    async nodeTypes() {
      return [listedType]
    },
    async open() {
      if (!stored) throw new Error('nothing stored')
      return stored
    },
  })
  await place('fixture.sample')
  await act(async () => {
    button('Save').click()
  })
  const posted = saves[0]?.nodes[0]
  assert.ok(posted)
  assert.match(posted.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  assert.equal(posted.typeId, 'fixture.sample')
  assert.deepEqual(posted.position, { x: 80, y: 80 })
  assert.deepEqual(posted.config, { mood: 'calm', line: '' })
  await act(async () => {
    button('Graphs').click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-row]')?.click()
  })
  assert.equal(nodeCount(), '1')
  assert.equal(document.querySelector('.inspector')?.textContent, '')
  const reopened = graphNodes()[0]
  assert.ok(reopened)
  assert.deepEqual(nodePosition(reopened), { x: 80, y: 80 })
  assert.equal(reopened.querySelector('.node-instruction')?.textContent, '')
  assert.equal(reopened.querySelector('.node-status')?.textContent, 'idle')
  reopened.focus()
  await act(async () => {
    reopened.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  const [mood, line] = inspectorControls()
  assert.ok(mood instanceof HTMLSelectElement)
  assert.ok(line instanceof HTMLTextAreaElement)
  assert.equal(document.activeElement, mood)
  assert.equal(mood.value, 'calm')
  assert.equal(line.value, '')
  await view.cleanup()
})

test('a label change keeps the measured box and the drag position', () => {
  const data = {
    executionId: '',
    typeId: 'fixture.sample',
    name: 'node-a',
    instruction: '',
    emotions: [],
    ports: [],
    aim: false,
    status: 'idle' as const,
    statusLabel: 'idle',
    delta: null,
    tokenIn: null,
    tokenOut: null,
    artifact: null,
    onSourceClick: () => {},
    onTargetClick: () => {},
    onOpenArtifact: () => {},
  }
  const existing = {
    id: 'node-a',
    type: 'card' as const,
    position: { x: 80, y: 80 },
    measured: { width: 240, height: 96 },
    dragging: true,
    selected: true,
    data,
  }
  const incoming = {
    ...existing,
    position: { x: 0, y: 0 },
    dragging: false,
    selected: false,
    measured: undefined,
    data: { ...data, status: 'running' as const, statusLabel: 'running' },
  }
  const [merged] = mergeFlowNodes([existing], [incoming], false)
  assert.ok(merged)
  assert.deepEqual(merged.measured, { width: 240, height: 96 })
  assert.deepEqual(merged.position, { x: 80, y: 80 })
  assert.equal(merged.dragging, true)
  assert.equal(merged.selected, true)
  assert.equal(merged.data.status, 'running')
  assert.equal(merged.style, undefined)
  const adopted = mergeFlowNodes([existing], [{ ...incoming, position: { x: 30, y: 40 } }], true)
  assert.deepEqual(adopted[0]?.position, { x: 30, y: 40 })
  assert.deepEqual(adopted[0]?.measured, { width: 240, height: 96 })
  assert.equal(adopted[0]?.dragging, false)
})

test('a later node skips a position that is already taken', async () => {
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return [{ id: savedId, name: 'Untitled' }]
    },
    async nodeTypes() {
      return [listedType]
    },
    async open() {
      return {
        schemaVersion: 1,
        id: savedId,
        name: 'Untitled',
        nodes: [
          {
            id: nodeId,
            typeId: 'fixture.sample',
            position: { x: 0, y: 0 },
            config: { mood: 'calm', line: 'kept' },
          },
          {
            id: '00000000-0000-4000-8000-0000000000dd',
            typeId: 'fixture.sample',
            position: { x: 600, y: 80 },
            config: { mood: 'sharp', line: '' },
          },
        ],
        edges: [],
      }
    },
  })
  await act(async () => {
    button('Graphs').click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-row]')?.click()
  })
  await place('fixture.sample')
  const nodes = graphNodes()
  assert.equal(nodes.length, 3)
  assert.deepEqual(nodes.map(nodePosition), [
    { x: 0, y: 0 },
    { x: 600, y: 80 },
    { x: 860, y: 80 },
  ])
  assert.equal(nodes[2]?.classList.contains('selected'), true)
  assert.equal(nodes[0]?.querySelector('.node-instruction')?.textContent, 'kept')
  assert.equal(nodes[2]?.querySelector('.node-status')?.textContent, 'idle')
  await view.cleanup()
})

test('a schema with one enum shows that property', async () => {
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [enumOnlyType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  assert.deepEqual(offeredIds(), ['fixture.enum'])
  await place('fixture.enum')
  const labels = [...document.querySelectorAll('.inspector .field-label')].map(labelTitle)
  assert.deepEqual(labels, ['Shade'])
  const [shade] = inspectorControls()
  assert.ok(shade instanceof HTMLSelectElement)
  assert.deepEqual([...shade.options].map((option) => option.value), ['red', 'blue'])
  assert.equal(shade.value, 'red')
  assert.equal(document.querySelector('.inspector textarea'), null)
  const node = graphNodes()[0]
  assert.ok(node)
  assert.equal(node.querySelector('.node-type')?.textContent, 'fixture.enum')
  assert.equal(node.querySelector('.node-status')?.textContent, 'idle')
  assert.equal(node.textContent?.includes('fixture.enum'), true)
  await view.cleanup()
})

const linkedType: NodeTypeEntry = {
  typeId: 'fixture.linked',
  configSchema: {
    $schema: schemaDialect,
    type: 'object',
    additionalProperties: false,
    required: ['instruction'],
    properties: {
      instruction: { type: 'string', title: 'Instruction' },
    },
  },
  ports: [
    { id: 'text', direction: 'in', mediaType: 'text', required: false },
    { id: 'text', direction: 'out', mediaType: 'text', required: true },
  ],
  targetMediaType: null,
}

const imageOutType: NodeTypeEntry = {
  typeId: 'fixture.image',
  configSchema: {
    $schema: schemaDialect,
    type: 'object',
    properties: {},
  },
  ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
  targetMediaType: null,
}

const criticType: NodeTypeEntry = {
  typeId: 'core.critic-text',
  configSchema: {
    $schema: schemaDialect,
    type: 'object',
    additionalProperties: false,
    required: ['checklist', 'targetNodeId'],
    properties: {
      checklist: {
        type: 'array',
        title: 'Checklist',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['itemId', 'text'],
          properties: {
            itemId: { type: 'string' },
            text: { type: 'string' },
          },
        },
      },
      bound: { type: 'integer', minimum: 0, title: 'Bound' },
      targetNodeId: { type: 'string', title: 'targetNodeId' },
    },
  },
  ports: [],
  targetMediaType: 'text',
}

function portHandle(node: HTMLElement, direction: 'source' | 'target'): HTMLElement {
  const found = node.querySelector(`.react-flow__handle.${direction}`)
  if (!(found instanceof HTMLElement)) throw new Error(`Missing ${direction} handle`)
  return found
}

function flowEdgeIds(): string {
  return document.querySelector('.flow')?.getAttribute('data-flow-edge-ids') ?? ''
}

function returnIds(): string {
  return document.querySelector('.flow')?.getAttribute('data-return-ids') ?? ''
}

function targetField(): HTMLTextAreaElement {
  const fields = [...document.querySelectorAll('.inspector textarea')]
  const found = fields.at(-1)
  if (!(found instanceof HTMLTextAreaElement)) throw new Error('Missing target field')
  return found
}

test('a keyboard edge is stored, selects the target, and a refused edge leaves the selection', async () => {
  const saves: { edges: { source: string; sourcePort: string; target: string; targetPort: string }[] }[] = []
  const view = await render({
    async save(body) {
      saves.push(body)
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [linkedType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  await place('fixture.linked')
  await place('fixture.linked')
  const [first, second] = graphNodes()
  assert.ok(first && second)
  assert.equal(first.querySelectorAll('.react-flow__handle').length, 2)
  assert.equal((first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0, true)
  await act(async () => {
    first.click()
  })
  assert.equal(first.classList.contains('selected'), true)
  first.focus()
  await act(async () => {
    first.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
  })
  assert.equal(document.activeElement, second)
  await act(async () => {
    second.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  const edgeIds = flowEdgeIds()
  assert.match(edgeIds, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves.at(-1)?.edges.map(({ source, sourcePort, target, targetPort }) => ({ source, sourcePort, target, targetPort })), [
    {
      source: first.getAttribute('data-id'),
      sourcePort: 'text',
      target: second.getAttribute('data-id'),
      targetPort: 'text',
    },
  ])
  assert.equal(returnIds(), '')
  assert.equal(document.querySelector('.return-stroke'), null)
  assert.equal(second.classList.contains('selected'), true)
  await act(async () => {
    second.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(document.activeElement?.classList.contains('field-control'), true)
  await act(async () => {
    first.click()
  })
  first.focus()
  await act(async () => {
    first.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
  })
  await act(async () => {
    second.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(flowEdgeIds(), edgeIds)
  assert.equal(first.classList.contains('selected'), true)
  const refusal = [...document.querySelectorAll('[role="alert"]')].find((item) =>
    item.textContent?.includes('That output does not match the next input.'),
  )
  assert.ok(refusal)
  assert.match(refusal.textContent ?? '', /edge-refused/)
  await view.cleanup()
})

test('click and drag from the output handle store one legal edge', async () => {
  const saves: { edges: { source: string; sourcePort: string; target: string; targetPort: string }[] }[] = []
  const view = await render({
    async save(body) {
      saves.push(body)
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [linkedType, imageOutType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  await place('fixture.linked')
  await place('fixture.linked')
  const [first, second] = graphNodes()
  assert.ok(first && second)
  await act(async () => {
    portHandle(first, 'source').click()
  })
  await act(async () => {
    portHandle(second, 'target').click()
  })
  const clicked = flowEdgeIds()
  assert.match(clicked, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves.at(-1)?.edges.map(({ source, sourcePort, target, targetPort }) => ({ source, sourcePort, target, targetPort })), [
    {
      source: first.getAttribute('data-id'),
      sourcePort: 'text',
      target: second.getAttribute('data-id'),
      targetPort: 'text',
    },
  ])
  assert.equal(second.classList.contains('selected'), true)
  assert.equal(returnIds(), '')

  await place('fixture.image')
  const image = graphNodes()[2]
  assert.ok(image)
  await act(async () => {
    portHandle(image, 'source').click()
  })
  await act(async () => {
    portHandle(second, 'target').click()
  })
  assert.equal(flowEdgeIds(), clicked)
  assert.equal(image.classList.contains('selected'), true)
  assert.match(text(), /That output does not match the next input\./)

  await place('fixture.linked')
  const third = graphNodes()[3]
  assert.ok(third)
  await act(async () => {
    portHandle(first, 'source').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }))
  })
  await act(async () => {
    portHandle(third, 'target').dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }))
  })
  const dragged = flowEdgeIds().split(' ').filter((id) => id !== '')
  assert.equal(dragged.length, 2)
  assert.match(dragged[1] ?? '', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves.at(-1)?.edges.map(({ source, sourcePort, target, targetPort }) => ({ source, sourcePort, target, targetPort })), [
    {
      source: first.getAttribute('data-id'),
      sourcePort: 'text',
      target: second.getAttribute('data-id'),
      targetPort: 'text',
    },
    {
      source: first.getAttribute('data-id'),
      sourcePort: 'text',
      target: third.getAttribute('data-id'),
      targetPort: 'text',
    },
  ])
  assert.equal(third.classList.contains('selected'), true)
  await view.cleanup()
})

test('aiming a critic draws a return stroke that is not an edge, and a bad aim keeps the previous target', async () => {
  const saves: { nodes: { id: string; config: Record<string, unknown> }[]; edges: { id: string }[] }[] = []
  let stored: GraphDocument | null = null
  const view = await render({
    async save(body) {
      saves.push(body)
      stored = {
        schemaVersion: 1,
        id: savedId,
        name: 'Untitled',
        nodes: body.nodes,
        edges: body.edges,
      }
      return stored
    },
    async list() {
      return [{ id: savedId, name: 'Untitled' }]
    },
    async nodeTypes() {
      return [linkedType, criticType]
    },
    async open() {
      if (!stored) throw new Error('nothing stored')
      return stored
    },
  })
  await place('fixture.linked')
  const textNode = graphNodes()[0]
  assert.ok(textNode)
  const textId = textNode.getAttribute('data-id') ?? ''
  await place('core.critic-text')
  const critic = graphNodes()[1]
  assert.ok(critic)
  assert.equal(critic.querySelectorAll('.react-flow__handle').length, 1)
  assert.ok(critic.querySelector('.react-flow__handle.source.react-flow__handle-bottom'))
  assert.equal(critic.querySelector('.react-flow__handle.target'), null)
  assert.equal(critic.querySelector('.node-type')?.textContent, 'core.critic-text')
  assert.equal(critic.querySelector('.node-name')?.textContent, critic.getAttribute('data-id'))
  assert.equal(critic.querySelector('.node-status')?.textContent, 'idle')
  assert.equal(critic.querySelector('.node-instruction')?.textContent, '')
  assert.equal(critic.textContent?.includes(textId), false)
  const labels = [...document.querySelectorAll('.inspector .field-label')].map(labelTitle)
  assert.deepEqual(labels, ['Checklist', 'Bound', 'targetNodeId'])
  const target = targetField()
  assert.equal(target.value, '')
  await act(async () => {
    setControlValue(target, textId)
  })
  assert.equal(targetField().value, textId)
  const aimed = graphNodes()[1]
  assert.equal(aimed?.querySelector('.node-instruction')?.textContent, '')
  assert.equal(aimed?.textContent?.includes(textId), false)
  assert.equal(returnIds(), textId)
  assert.equal(flowEdgeIds(), '')
  const stroke = document.querySelector('.return-stroke')
  assert.ok(stroke instanceof SVGElement)
  const style = stroke.getAttribute('style') ?? ''
  assert.match(style, /767C88|118,\s*124,\s*136/)
  assert.match(style, /dasharray/i)
  await act(async () => {
    setControlValue(targetField(), 'missing')
  })
  assert.equal(targetField().value, textId)
  assert.equal(returnIds(), textId)
  const badAim = [...document.querySelectorAll('[role="alert"]')].find((item) =>
    item.textContent?.includes('That critic cannot target that node.'),
  )
  assert.ok(badAim)
  assert.match(badAim.textContent ?? '', /edge-refused/)
  await act(async () => {
    setControlValue(targetField(), '')
  })
  assert.equal(targetField().value, '')
  assert.equal(returnIds(), '')
  assert.equal(document.querySelector('.return-stroke'), null)
  await act(async () => {
    setControlValue(targetField(), textId)
  })
  await act(async () => {
    button('Save').click()
  })
  const posted = saves.at(-1)
  assert.ok(posted)
  assert.equal(posted.edges.length, 0)
  assert.equal(posted.edges.some((edge) => edge.id.startsWith('return-')), false)
  assert.equal(posted.nodes[1]?.config.targetNodeId, textId)
  assert.deepEqual(posted.nodes[1]?.config.checklist, [])
  assert.equal(Object.hasOwn(posted.nodes[1]?.config ?? {}, 'bound'), false)
  await act(async () => {
    button('Graphs').click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-row]')?.click()
  })
  assert.equal(flowEdgeIds(), '')
  assert.equal(returnIds(), textId)
  assert.equal(document.querySelector('.inspector')?.textContent, '')
  const reopened = graphNodes()[0]
  assert.ok(reopened)
  reopened.focus()
  await act(async () => {
    reopened.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(document.activeElement?.classList.contains('field-control'), true)
  await view.cleanup()
})

test('dragging or clicking a critic handle aims that node and stores no edge', async () => {
  const saves: { nodes: { id: string; config: Record<string, unknown> }[]; edges: { id: string }[] }[] = []
  const view = await render({
    async save(body) {
      saves.push(body)
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [linkedType, imageOutType, criticType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  await place('fixture.linked')
  const textNode = graphNodes()[0]
  assert.ok(textNode)
  const textId = textNode.getAttribute('data-id') ?? ''
  await place('core.critic-text')
  const critic = graphNodes()[1]
  assert.ok(critic)
  const pane = document.querySelector('.react-flow__pane')
  assert.ok(pane instanceof HTMLElement)
  await act(async () => {
    pane.click()
  })
  assert.equal(document.querySelector('.inspector .field-control'), null)
  await act(async () => {
    portHandle(critic, 'source').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }))
  })
  await act(async () => {
    portHandle(textNode, 'source').dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }))
  })
  assert.equal(returnIds(), textId)
  assert.equal(flowEdgeIds(), '')
  assert.equal(document.querySelector('.return-stroke') instanceof SVGElement, true)
  assert.equal(textNode.classList.contains('selected'), true)
  assert.ok(document.querySelector('.inspector .field-control'))

  await place('fixture.image')
  const image = graphNodes()[2]
  assert.ok(image)
  await act(async () => {
    portHandle(critic, 'source').click()
  })
  await act(async () => {
    image.click()
  })
  assert.equal(returnIds(), textId)
  assert.equal(flowEdgeIds(), '')
  assert.equal(critic.classList.contains('selected'), true)
  const badAim = [...document.querySelectorAll('[role="alert"]')].find((item) =>
    item.textContent?.includes('That critic cannot target that node.'),
  )
  assert.ok(badAim)
  assert.match(badAim.textContent ?? '', /edge-refused/)

  critic.focus()
  await act(async () => {
    critic.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
  })
  assert.equal(document.activeElement, textNode)
  await act(async () => {
    textNode.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(returnIds(), textId)
  assert.equal(flowEdgeIds(), '')
  assert.equal(textNode.classList.contains('selected'), true)

  await act(async () => {
    button('Save').click()
  })
  const posted = saves.at(-1)
  assert.ok(posted)
  assert.equal(posted.edges.length, 0)
  assert.equal(posted.nodes.find((node) => node.id !== textId && node.id !== image.getAttribute('data-id'))?.config.targetNodeId, textId)
  await view.cleanup()
})

test('checklist rows and bound follow the critic schema', async () => {
  const saves: { nodes: { config: Record<string, unknown> }[] }[] = []
  const view = await render({
    async save(body) {
      saves.push(body)
      return {
        schemaVersion: 1,
        id: savedId,
        name: 'Untitled',
        nodes: body.nodes,
        edges: body.edges,
      }
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [criticType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  await place('core.critic-text')
  const bound = document.querySelector('.inspector input.field-control')
  assert.ok(bound instanceof HTMLInputElement)
  assert.equal(bound.value, '')
  await act(async () => {
    button('Add').click()
  })
  const row = document.querySelector('.inspector textarea.field-control')
  assert.ok(row instanceof HTMLTextAreaElement)
  assert.equal(row.value, '')
  await act(async () => {
    setControlValue(row, 'Names the city')
  })
  await act(async () => {
    setInputValue(bound, '0')
  })
  assert.equal(bound.value, '0')
  await act(async () => {
    setInputValue(bound, '01')
  })
  assert.equal(bound.value, '0')
  await act(async () => {
    setInputValue(bound, '')
  })
  assert.equal(bound.value, '')
  await act(async () => {
    setInputValue(bound, '2')
  })
  await act(async () => {
    setInputValue(bound, '-1')
  })
  assert.equal(bound.value, '2')
  await act(async () => {
    button('Save').click()
  })
  const config = saves.at(-1)?.nodes[0]?.config
  assert.ok(config)
  const checklist = config.checklist
  assert.ok(Array.isArray(checklist))
  const item = checklist[0] as { itemId?: string; text?: string }
  assert.match(item.itemId ?? '', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  assert.equal(item.text, 'Names the city')
  assert.equal(config.bound, 2)
  assert.equal(config.targetNodeId, '')
  await act(async () => {
    button('Remove').click()
  })
  assert.equal(document.querySelector('.checklist-row'), null)
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves.at(-1)?.nodes[0]?.config.checklist, [])
  await view.cleanup()
})

test('a saved critic checklist stays after the node loses focus', async () => {
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [gameTextType, criticType]
    },
    async open() {
      throw new Error('open should not run')
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async openRun() {
      const target = graphNodes()[0]?.getAttribute('data-id') ?? ''
      const critic = graphNodes()[1]?.getAttribute('data-id') ?? ''
      return {
        snapshot: {
          plan: {
            executions: [
              {
                id: target,
                graphNodeId: target,
                typeId: 'game.text',
                config: { kind: 'lore', instruction: 'Write' },
              },
              {
                id: critic,
                graphNodeId: critic,
                typeId: 'core.critic-text',
                config: {
                  checklist: [{ itemId: 'item-1', text: 'old rule' }],
                  targetNodeId: target,
                  bound: 0,
                },
              },
            ],
          },
        },
        graphNodeStatuses: {},
        executions: [],
        records: [
          {
            seq: 1,
            kind: 'node-finished' as const,
            at: '2026-11-24T00:00:00.000Z',
            executionId: target,
            sha256s: ['ab'.repeat(32)],
          },
          {
            seq: 2,
            kind: 'checklist-result' as const,
            at: '2026-11-24T00:00:01.000Z',
            executionId: critic,
            sha256s: ['ab'.repeat(32)],
            rows: [{ itemId: 'item-1', result: 'missed' as const, reason: 'old' }],
          },
        ],
      }
    },
  })
  await place('game.text')
  await place('core.critic-text')
  const [target, critic] = graphNodes()
  assert.ok(target && critic)
  await act(async () => {
    critic.click()
  })
  await act(async () => {
    button('Add').click()
  })
  const row = document.querySelector('.inspector textarea.field-control')
  assert.ok(row instanceof HTMLTextAreaElement)
  await act(async () => {
    setControlValue(row, 'new rule')
  })
  await act(async () => {
    setControlValue(targetField(), target.getAttribute('data-id') ?? '')
  })
  const bound = document.querySelector('.inspector input.field-control')
  assert.ok(bound instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(bound, '0')
  })
  await act(async () => {
    button('Save').click()
  })
  const pane = document.querySelector('.react-flow__pane')
  assert.ok(pane instanceof HTMLElement)
  await act(async () => {
    pane.click()
  })
  assert.equal(document.querySelector('.inspector textarea.field-control'), null)
  await act(async () => {
    critic.click()
  })
  const again = document.querySelector('.inspector textarea.field-control')
  assert.ok(again instanceof HTMLTextAreaElement)
  assert.equal(again.value, 'new rule')
  await act(async () => {
    button('Start').click()
  })
  assert.ok(onStatus)
  const criticId = critic.getAttribute('data-id') ?? ''
  const targetId = target.getAttribute('data-id') ?? ''
  await act(async () => {
    onStatus?.({
      runId: '00000000-0000-4000-8000-0000000000f1',
      executionId: targetId,
      graphNodeId: targetId,
      status: 'completed',
      delta: null,
      artifacts: [],
      tokenIn: null,
      tokenOut: null,
    })
    onStatus?.({
      runId: '00000000-0000-4000-8000-0000000000f1',
      executionId: criticId,
      graphNodeId: criticId,
      status: 'needs decision',
      delta: 'old',
      artifacts: [],
      tokenIn: null,
      tokenOut: null,
    })
    for (let attempt = 0; document.querySelector('.decision-cluster') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  await act(async () => {
    pane.click()
  })
  await act(async () => {
    critic.click()
    for (let attempt = 0; document.querySelector('.inspector textarea.field-control') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const duringGate = document.querySelector('.inspector textarea[aria-label="Checklist"]')
  assert.ok(duringGate instanceof HTMLTextAreaElement)
  assert.equal(duringGate.value, 'new rule')
  await view.cleanup()
})

const bibleId = '00000000-0000-4000-8000-0000000000b1'
const laterBibleId = '00000000-0000-4000-8000-0000000000b2'
const textSha = 'ab'.repeat(32)
const pngSha = 'cd'.repeat(32)

const gameTextType: NodeTypeEntry = {
  typeId: 'game.text',
  configSchema: {
    $schema: schemaDialect,
    type: 'object',
    additionalProperties: false,
    required: ['kind', 'instruction'],
    properties: {
      kind: { type: 'string', enum: ['lore', 'dialogue', 'corporate-letter'], title: 'Kind' },
      instruction: { type: 'string', title: 'Instruction' },
    },
  },
  ports: [
    { id: 'text', direction: 'in', mediaType: 'text', required: false },
    { id: 'text', direction: 'out', mediaType: 'text', required: true },
  ],
  targetMediaType: null,
}

function quietClient(): CanvasClient {
  return {
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
  }
}

function bibleSelect(): HTMLSelectElement {
  const select = document.querySelector('.bible-version')
  if (!(select instanceof HTMLSelectElement)) throw new Error('Missing World Bible choice')
  return select
}

function exemplarButton(mediaType: string): HTMLButtonElement {
  const row = [...document.querySelectorAll('.exemplar-list li')].find((item) =>
    item.querySelector('.exemplar-choose')?.textContent?.includes(mediaType),
  )
  const found = row?.querySelector('.exemplar-eye')
  if (!(found instanceof HTMLButtonElement)) throw new Error(`Missing exemplar ${mediaType}`)
  return found
}

function tabStops(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea')].filter(
    (element) => element.tabIndex >= 0,
  )
}

function setFiles(input: HTMLInputElement, bytes: Uint8Array) {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  const file = new File([copy], 'shot.png')
  const transfer = new DataTransfer()
  transfer.items.add(file)
  input.files = transfer.files
  input.dispatchEvent(new window.Event('change', { bubbles: true }))
}

test('the bible control sets its box and type', () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.bible-control\s*\{[^}]*padding:\s*8px/s)
  assert.match(css, /\.bible-control\s*\{[^}]*background:\s*#FFFFFF/s)
  assert.match(css, /\.bible-control\s*\{[^}]*border:\s*1px solid #767C88/s)
  assert.match(css, /\.bible-control\s*\{[^}]*border-radius:\s*4px/s)
  assert.match(css, /\.bible-label\s*\{[^}]*font-family:\s*"IBM Plex Sans"/s)
  assert.match(css, /\.bible-label\s*\{[^}]*font-size:\s*12px/s)
  assert.match(css, /\.bible-label\s*\{[^}]*font-weight:\s*600/s)
  assert.match(css, /\.bible-version\s*\{[^}]*font-family:\s*"IBM Plex Sans"/s)
  assert.match(css, /\.bible-version\s*\{[^}]*font-size:\s*14px/s)
  assert.match(css, /\.bible-version\s*\{[^}]*font-weight:\s*400/s)
  assert.match(css, /\.bible-version\s*\{[^}]*color:\s*#1B1E23/s)
  assert.match(css, /\.exemplar-remove\s*\{[^}]*padding:\s*4px 12px/s)
  assert.match(css, /\.exemplar-remove\s*\{[^}]*border-radius:\s*2px/s)
  assert.match(css, /\.inspector\s*\{[^}]*width:\s*400px/s)
})

test('versions are withheld while they are loading, then None comes first', async () => {
  let resolveVersions: (versions: BibleVersion[]) => void = () => {}
  const loading = await render({
    ...quietClient(),
    listBibleVersions: () =>
      new Promise((resolve) => {
        resolveVersions = resolve
      }),
  })
  assert.ok(document.querySelector('.bible-control'))
  assert.equal(document.querySelector('.bible-control')?.getAttribute('data-bible-phase'), 'unread')
  assert.equal(document.querySelector('.bible-version'), null)
  assert.equal(text().includes('None'), false)
  assert.equal(text().includes('Zed'), false)
  assert.equal(text().includes('Alpha'), false)
  await act(async () => {
    resolveVersions([
      { id: laterBibleId, label: 'Zed', sha256: 'b'.repeat(64) },
      { id: bibleId, label: 'Alpha', sha256: 'a'.repeat(64) },
    ])
  })
  assert.deepEqual(
    [...bibleSelect().options].map((option) => option.text),
    ['None', 'Zed', 'Alpha'],
  )
  assert.equal(bibleSelect().value, '')
  await loading.cleanup()

  const empty = await render({
    ...quietClient(),
    async listBibleVersions() {
      return []
    },
  })
  assert.deepEqual(
    [...bibleSelect().options].map((option) => option.text),
    ['None'],
  )
  await empty.cleanup()

  const failed = await render({
    ...quietClient(),
    async listBibleVersions() {
      throw new Error('disk')
    },
  })
  assert.equal(document.querySelector('[data-bible-list-error]')?.textContent, "Couldn't read the list.")
  assert.equal(document.querySelector('.bible-version'), null)
  assert.equal(text().includes('None'), false)
  await failed.cleanup()
})

test('the bible control is the first tab stop and the exemplar list is before Save', async () => {
  const view = await render(quietClient())
  const stops = tabStops()
  const version = bibleSelect()
  const start = button('Start')
  const save = button('Save')
  const file = document.querySelector('.exemplar-file')
  assert.ok(file instanceof HTMLInputElement)
  assert.equal(stops[0], save)
  assert.ok(stops.indexOf(save) < stops.indexOf(start))
  assert.ok(stops.indexOf(start) < stops.indexOf(version))
  assert.ok(stops.indexOf(version) < stops.indexOf(file))
  const list = document.querySelector('.exemplar-list')
  assert.ok(list)
  const bible = document.querySelector('.bible-control')
  assert.ok(bible)
  assert.notEqual(save.compareDocumentPosition(bible) & Node.DOCUMENT_POSITION_FOLLOWING, 0)
  assert.notEqual(bible.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING, 0)
  await view.cleanup()
})

test('choosing an exemplar appends it once and remove drops it', async () => {
  const uploads: Uint8Array[] = []
  const deleted: string[] = []
  let exemplars: ExemplarRef[] = [{ sha256: textSha, mediaType: textMediaType, byteLength: 5 }]
  const view = await render({
    ...quietClient(),
    async listExemplars() {
      return exemplars
    },
    async storeExemplar(bytes) {
      uploads.push(Uint8Array.from(bytes))
      const ref: ExemplarRef = { sha256: pngSha, mediaType: pngMediaType, byteLength: bytes.byteLength }
      exemplars = [...exemplars, ref]
      return ref
    },
    async deleteExemplar(sha256) {
      deleted.push(sha256)
      exemplars = exemplars.filter((item) => item.sha256 !== sha256)
    },
  })
  const choose = exemplarButton(textMediaType)
  const label = document.querySelector('.exemplar-choose')
  assert.ok(label instanceof HTMLElement)
  assert.equal(label instanceof HTMLButtonElement, false)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), textSha)
  await act(async () => {
    choose.click()
  })
  assert.equal(choose.getAttribute('aria-pressed'), 'true')
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), textSha)
  await act(async () => {
    choose.click()
  })
  assert.equal(choose.getAttribute('aria-pressed'), 'false')
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), textSha)
  await act(async () => {
    button('Remove').click()
  })
  assert.deepEqual(deleted, [textSha])
  assert.equal(document.querySelector('.exemplar-choose'), null)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), '')

  const payload = new Uint8Array([3, 1, 4])
  const input = document.querySelector('.exemplar-file')
  assert.ok(input instanceof HTMLInputElement)
  await act(async () => {
    setFiles(input, payload)
  })
  assert.equal(uploads.length, 1)
  assert.deepEqual([...uploads[0]], [...payload])
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), pngSha)
  assert.match(document.querySelector('.exemplar-list')?.textContent ?? '', new RegExp(pngMediaType.replace('/', '\\/')))
  await view.cleanup()
})

test('save omits the pin and the exemplar list, and the pin stays', async () => {
  const calls: unknown[] = []
  let versions: BibleVersion[] = [{ id: bibleId, label: 'Lore', sha256: textSha }]
  let failStore = false
  const view = await render({
    async save(body) {
      calls.push(body)
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async list() {
      return [{ id: savedId, name: 'Untitled' }]
    },
    async open() {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: [savedNode], edges: [] }
    },
    async listBibleVersions() {
      return versions
    },
    async storeBibleVersion(input) {
      if (failStore) throw new GraphRequestError('invalid-blob', 'That cannot be stored.')
      const created = { id: laterBibleId, label: input.label, sha256: 'ef'.repeat(32) }
      versions = [created, ...versions]
      return created
    },
    async listExemplars() {
      return [{ sha256: textSha, mediaType: textMediaType, byteLength: 4 }]
    },
  })
  await act(async () => {
    setControlValue(bibleSelect(), bibleId)
  })
  assert.equal(bibleSelect().value, bibleId)
  const label = document.querySelector('.bible-label-field')
  const versionText = document.querySelector('.bible-text')
  assert.ok(label instanceof HTMLInputElement)
  assert.ok(versionText instanceof HTMLTextAreaElement)
  await act(async () => {
    setInputValue(label, 'Later')
    setControlValue(versionText, 'More')
  })
  await act(async () => {
    button('Store').click()
  })
  assert.equal(bibleSelect().value, bibleId)
  assert.deepEqual(
    [...bibleSelect().options].map((option) => option.text),
    ['None', 'Later', 'Lore'],
  )

  failStore = true
  await act(async () => {
    button('Store').click()
  })
  assert.equal(bibleSelect().value, bibleId)
  assert.match(text(), /That cannot be stored\./)
  assert.match(text(), /invalid-blob/)

  await act(async () => {
    exemplarButton(textMediaType).click()
  })
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(calls[0], { schemaVersion: 1, nodes: [], edges: [] })
  assert.equal(JSON.stringify(calls[0]).includes(bibleId), false)
  assert.equal(JSON.stringify(calls[0]).includes(textSha), false)
  assert.equal(bibleSelect().value, bibleId)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), textSha)

  await act(async () => {
    button('Graphs').click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-row]')?.click()
  })
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-document-id'), savedId)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-node-count'), '1')
  assert.equal(bibleSelect().value, bibleId)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), textSha)
  localStorage.removeItem(`graph-bible:${savedId}`)
  await view.cleanup()
})

test('opening a graph through Graphs pulls its pinned world bible into the selector', async () => {
  const graphId = '00000000-0000-4000-8000-0000000000ab'
  const runNewer = '00000000-0000-4000-8000-0000000000c1'
  const runOlder = '00000000-0000-4000-8000-0000000000c2'
  localStorage.removeItem(`graph-bible:${graphId}`)
  const opened: string[] = []
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return [{ id: graphId, name: 'Portraits' }]
    },
    async open() {
      return { schemaVersion: 1, id: graphId, name: 'Portraits', nodes: [], edges: [] }
    },
    async listBibleVersions() {
      return [{ id: bibleId, label: 'AD ASTRA HOLDINGS', sha256: textSha }]
    },
    async readBlob() {
      return new TextEncoder().encode('TONE OF VOICE: Cold.')
    },
    async listRuns() {
      return [
        { id: runNewer, at: '2026-12-01T15:02:11.545Z', routes: 'text local', hostedCost: '0' },
        { id: runOlder, at: '2026-12-01T14:40:04.137Z', routes: 'text local', hostedCost: '0' },
      ]
    },
    async openRun(runId) {
      opened.push(runId)
      return {
        snapshot: {},
        graphNodeStatuses: {},
        executions: [],
        records: [
          {
            seq: 1,
            kind: 'pin',
            at: '2026-12-01T15:02:11.545Z',
            executionId: null,
            sha256s: [],
            bibleVersionId: runId === runOlder ? bibleId : null,
            exemplarSha256s: [],
          },
        ],
      }
    },
  })
  assert.equal(bibleSelect().value, '')
  await act(async () => {
    button('Graphs').click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-row]')?.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.equal(bibleSelect().value, bibleId)
  const versionText = document.querySelector('.bible-text')
  const label = document.querySelector('.bible-label-field')
  assert.ok(versionText instanceof HTMLTextAreaElement)
  assert.ok(label instanceof HTMLInputElement)
  assert.equal(label.value, 'AD ASTRA HOLDINGS')
  assert.equal(versionText.value, 'TONE OF VOICE: Cold.')
  assert.deepEqual(opened, [runNewer, runOlder])

  await act(async () => {
    setControlValue(bibleSelect(), '')
  })
  opened.length = 0
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-graph-row]')?.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.equal(bibleSelect().value, '')
  const cleared = document.querySelector('.bible-text')
  assert.ok(cleared instanceof HTMLTextAreaElement)
  assert.equal(cleared.value, '')
  assert.deepEqual(opened, [])
  localStorage.removeItem(`graph-bible:${graphId}`)
  await view.cleanup()
})

test('the game.text inspector shows text exemplars and hides pngs', async () => {
  const reads: string[] = []
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async listExemplars() {
      return [
        { sha256: textSha, mediaType: textMediaType, byteLength: 14 },
        { sha256: pngSha, mediaType: pngMediaType, byteLength: 8 },
      ]
    },
    async readBlob(sha256) {
      reads.push(sha256)
      if (sha256 === pngSha) return new TextEncoder().encode('PNG-BYTES-HIDDEN')
      return new TextEncoder().encode('Hold the tone.')
    },
  })
  await place('game.text')
  assert.equal(graphNodes()[0]?.querySelector('.node-type')?.textContent, 'game.text')
  assert.equal(graphNodes()[0]?.querySelector('.node-name')?.textContent, 'lore')
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'idle')
  await act(async () => {
    exemplarButton(textMediaType).click()
  })
  await act(async () => {
    document.querySelector<HTMLElement>('.react-flow__node')?.click()
  })
  const shown = [...document.querySelectorAll('[aria-label="style exemplar"]')]
  assert.equal(shown.length, 1)
  assert.equal(shown[0]?.textContent, 'Hold the tone.')
  assert.equal(shown[0]?.getAttribute('aria-label'), 'style exemplar')
  assert.ok(document.querySelector('.inspector select'))
  const inspector = document.querySelector('.inspector')?.textContent ?? ''
  assert.equal(inspector.includes('PNG-BYTES-HIDDEN'), false)
  assert.equal(inspector.includes(pngMediaType), false)
  assert.equal(inspector.includes(pngSha), false)
  assert.equal(reads.includes(pngSha), false)
  assert.equal(reads.includes(textSha), true)
  await act(async () => {
    exemplarButton(pngMediaType).click()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  const listed = [...document.querySelectorAll('.inspector [aria-label="style exemplar"]')].map((item) => item.textContent)
  assert.deepEqual(listed, ['Hold the tone.', 'Checksum did not match.'])
  assert.equal((document.querySelector('.inspector')?.textContent ?? '').includes('PNG-BYTES-HIDDEN'), false)
  assert.equal(reads.includes(pngSha), true)
  assert.match(document.querySelector('.exemplar-list')?.textContent ?? '', /image\/png/)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), `${textSha} ${pngSha}`)
  await view.cleanup()
})

test('a bad exemplar read says the checksum did not match', async () => {
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async listExemplars() {
      return [{ sha256: textSha, mediaType: textMediaType, byteLength: 4 }]
    },
    async readBlob() {
      throw new GraphRequestError('checksum-mismatch', 'Checksum did not match. stored-file-body')
    },
  })
  await place('game.text')
  await act(async () => {
    exemplarButton(textMediaType).click()
  })
  const shown = document.querySelector('[aria-label="style exemplar"]')
  assert.equal(shown?.textContent, 'Checksum did not match.')
  assert.equal(text().includes('stored-file-body'), false)
  assert.equal((document.querySelector('.inspector')?.textContent ?? '').includes(textSha), false)
  await view.cleanup()
})

test('the eye shows or hides a letter and the label does not open it', async () => {
  const otherSha = 'ef'.repeat(32)
  const view = await render({
    ...quietClient(),
    async listExemplars() {
      return [
        { sha256: textSha, mediaType: textMediaType, byteLength: 14 },
        { sha256: otherSha, mediaType: textMediaType, byteLength: 8 },
      ]
    },
    async readBlob(sha256) {
      if (sha256 === textSha) return new TextEncoder().encode('Hold the tone.')
      if (sha256 === otherSha) return new TextEncoder().encode('Second letter.')
      throw new Error('missing')
    },
  })
  const label = document.querySelector(`.exemplar-choose[data-sha256="${textSha}"]`)
  const eye = document.querySelector(`.exemplar-eye[data-sha256="${textSha}"]`)
  const otherEye = document.querySelector(`.exemplar-eye[data-sha256="${otherSha}"]`)
  const remove = label?.parentElement?.querySelector('.exemplar-remove')
  assert.ok(label instanceof HTMLElement)
  assert.equal(label instanceof HTMLButtonElement, false)
  assert.equal(label.tagName, 'SPAN')
  assert.ok(eye instanceof HTMLButtonElement)
  assert.ok(otherEye instanceof HTMLButtonElement)
  assert.ok(remove instanceof HTMLButtonElement)
  assert.notEqual(label.compareDocumentPosition(eye) & Node.DOCUMENT_POSITION_FOLLOWING, 0)
  assert.notEqual(eye.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING, 0)

  await act(async () => {
    label.click()
  })
  assert.equal(document.querySelector('.inspector [aria-label="style exemplar"]'), null)
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), `${textSha} ${otherSha}`)
  assert.equal(eye.getAttribute('aria-pressed'), 'false')

  await act(async () => {
    eye.click()
  })
  assert.equal(document.querySelector('.inspector [aria-label="style exemplar"]')?.textContent, 'Hold the tone.')
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), `${textSha} ${otherSha}`)
  assert.equal(eye.getAttribute('aria-pressed'), 'true')

  await act(async () => {
    otherEye.click()
  })
  let visible = [...document.querySelectorAll('.inspector [aria-label="style exemplar"]')].map((item) => item.textContent)
  assert.deepEqual(visible, ['Hold the tone.', 'Second letter.'])
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), `${textSha} ${otherSha}`)
  assert.equal(otherEye.getAttribute('aria-pressed'), 'true')

  await act(async () => {
    label.click()
  })
  visible = [...document.querySelectorAll('.inspector [aria-label="style exemplar"]')].map((item) => item.textContent)
  assert.deepEqual(visible, ['Hold the tone.', 'Second letter.'])
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), `${textSha} ${otherSha}`)
  assert.equal(eye.getAttribute('aria-pressed'), 'true')

  await act(async () => {
    eye.click()
  })
  visible = [...document.querySelectorAll('.inspector [aria-label="style exemplar"]')].map((item) => item.textContent)
  assert.deepEqual(visible, ['Second letter.'])
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), `${textSha} ${otherSha}`)
  assert.equal(eye.getAttribute('aria-pressed'), 'false')
  assert.equal(otherEye.getAttribute('aria-pressed'), 'true')

  await act(async () => {
    eye.click()
  })
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-exemplar-order'), `${textSha} ${otherSha}`)
  await view.cleanup()
})

test('a chosen exemplar shows in the inspector when no node is selected', async () => {
  const view = await render({
    ...quietClient(),
    async listExemplars() {
      return [{ sha256: textSha, mediaType: textMediaType, byteLength: 14 }]
    },
    async readBlob() {
      return new TextEncoder().encode('Hold the tone.')
    },
  })
  assert.equal(document.querySelector('.inspector [aria-label="style exemplar"]'), null)
  await act(async () => {
    exemplarButton(textMediaType).click()
  })
  const shown = document.querySelector('.inspector [aria-label="style exemplar"]')
  assert.equal(shown?.textContent, 'Hold the tone.')
  assert.equal(document.querySelector('.inspector-header'), null)
  await view.cleanup()
})

test('the inspector switches between an exemplar and the node settings', async () => {
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async listExemplars() {
      return [{ sha256: textSha, mediaType: textMediaType, byteLength: 14 }]
    },
    async readBlob() {
      return new TextEncoder().encode('Hold the tone.')
    },
  })
  await place('game.text')
  assert.ok(document.querySelector('.inspector select'))
  assert.equal(document.querySelector('.inspector [aria-label="style exemplar"]'), null)
  await act(async () => {
    exemplarButton(textMediaType).click()
  })
  assert.equal(document.querySelector('.inspector select'), null)
  assert.equal(document.querySelector('.inspector [aria-label="style exemplar"]')?.textContent, 'Hold the tone.')
  await act(async () => {
    document.querySelector<HTMLElement>('.react-flow__node')?.click()
  })
  assert.ok(document.querySelector('.inspector select'))
  assert.equal(document.querySelector('.inspector [aria-label="style exemplar"]')?.textContent, 'Hold the tone.')
  const pane = document.querySelector('.react-flow__pane')
  assert.ok(pane instanceof HTMLElement)
  await act(async () => {
    pane.click()
  })
  assert.equal(document.querySelector('.inspector select'), null)
  assert.equal(document.querySelector('.inspector-header'), null)
  assert.equal(document.querySelector('.inspector [aria-label="style exemplar"]')?.textContent, 'Hold the tone.')
  await view.cleanup()
})

test('a failed exemplar list does not look empty', async () => {
  const view = await render({
    ...quietClient(),
    async listExemplars() {
      throw new Error('disk')
    },
  })
  assert.equal(document.querySelector('[data-exemplar-list-error]')?.textContent, "Couldn't read the list.")
  assert.equal(document.querySelector('.exemplar-list'), null)
  assert.equal(document.querySelector('.exemplar-file'), null)
  await view.cleanup()
})

test('a refused exemplar upload keeps the rows already listed', async () => {
  const view = await render({
    ...quietClient(),
    async listExemplars() {
      return [{ sha256: textSha, mediaType: textMediaType, byteLength: 5 }]
    },
    async storeExemplar() {
      throw new GraphRequestError('invalid-blob', 'That cannot be stored.')
    },
  })
  assert.match(document.querySelector('.exemplar-list')?.textContent ?? '', /text\/plain/)
  const input = document.querySelector('.exemplar-file')
  assert.ok(input instanceof HTMLInputElement)
  await act(async () => {
    setFiles(input, new Uint8Array([0xff, 0xfe]))
  })
  assert.match(text(), /That cannot be stored\./)
  assert.equal(document.querySelectorAll('.exemplar-choose').length, 1)
  assert.match(document.querySelector('.exemplar-list')?.textContent ?? '', /text\/plain/)
  assert.equal(document.querySelector('.exemplar-list')?.textContent?.includes(pngMediaType), false)
  await view.cleanup()
})

const localRoute = {
  tier: 'text' as const,
  mode: 'local' as const,
  target: 'http://127.0.0.1:11434/v1',
  concurrency: 1,
  model: 'local',
  imageEndpoint: null,
}

function tierTarget(tier: string): HTMLInputElement {
  const field = document.querySelector(`[data-tier="${tier}"]`)
  if (!(field instanceof HTMLInputElement)) throw new Error(`Missing ${tier} target`)
  return field
}

function tierMode(tier: string): HTMLSelectElement {
  const field = document.querySelector(`[aria-label="${tier} mode"]`)
  if (!(field instanceof HTMLSelectElement)) throw new Error(`Missing ${tier} mode`)
  return field
}

function pressKey(key: string, shiftKey = false) {
  const element = document.activeElement
  if (!(element instanceof HTMLElement)) throw new Error('nothing focused')
  element.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, shiftKey }))
}

test('the image endpoint offers chat and comfy locally and images and chat on OpenRouter', async () => {
  const sent: { tier: string; mode: string; imageEndpoint?: 'images' | 'chat' | 'comfy' | null }[] = []
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: true }
    },
    async setTierRoute(input) {
      const recorded: { tier: string; mode: string; imageEndpoint?: 'images' | 'chat' | 'comfy' | null } = {
        tier: input.tier,
        mode: input.mode,
      }
      if (input.imageEndpoint !== undefined) recorded.imageEndpoint = input.imageEndpoint
      sent.push(recorded)
      return {
        tier: input.tier as 'text' | 'image' | 'vision',
        mode: input.mode as 'local' | 'openrouter',
        target: input.target,
        concurrency: input.mode === 'local' ? (input.concurrency ?? 1) : null,
        model: input.mode === 'local' ? (input.model ?? 'local') : null,
        imageEndpoint: input.tier === 'image' ? (input.imageEndpoint === 'chat' ? 'chat' : 'images') : null,
      }
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  assert.equal(document.querySelector('[aria-label="image endpoint"]'), null)
  await act(async () => {
    setControlValue(tierMode('text'), 'openrouter')
    setControlValue(tierMode('vision'), 'openrouter')
    setControlValue(tierMode('image'), 'local')
  })
  const localEndpoint = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(localEndpoint instanceof HTMLSelectElement)
  assert.equal(localEndpoint.classList.contains('tier-stop'), true)
  assert.deepEqual([...localEndpoint.options].map((option) => option.textContent), ['chat', 'comfy'])
  assert.equal(localEndpoint.value, 'chat')
  assert.equal(tierTarget('image').placeholder, 'http://127.0.0.1:11434/v1')
  const localRow = document.querySelector('[data-tier-row="image"]')
  assert.ok(localRow)
  const localControls = [...localRow.querySelectorAll('.field-control')]
  assert.equal(localControls[localControls.indexOf(tierTarget('image')) + 1], localEndpoint)
  assert.equal(document.querySelector('[data-tier-row="text"] [aria-label="image endpoint"]'), null)
  assert.equal(document.querySelector('[data-tier-row="vision"] [aria-label="image endpoint"]'), null)
  await act(async () => {
    setControlValue(tierMode('image'), 'openrouter')
  })
  const endpoint = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(endpoint instanceof HTMLSelectElement)
  assert.equal(endpoint.classList.contains('tier-stop'), true)
  const row = document.querySelector('[data-tier-row="image"]')
  assert.ok(row)
  const controls = [...row.querySelectorAll('.field-control')]
  assert.equal(controls[controls.indexOf(tierTarget('image')) + 1], endpoint)
  assert.deepEqual([...endpoint.options].map((option) => option.textContent), ['images', 'chat'])
  assert.equal([...endpoint.options].some((option) => option.value === 'comfy'), false)
  assert.equal(endpoint.value, 'images')
  await act(async () => {
    setControlValue(endpoint, 'chat')
  })
  await act(async () => {
    setControlValue(tierMode('image'), 'local')
  })
  const localChat = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(localChat instanceof HTMLSelectElement)
  assert.equal(localChat.value, 'chat')
  assert.deepEqual([...localChat.options].map((option) => option.textContent), ['chat', 'comfy'])
  await act(async () => {
    setControlValue(tierMode('image'), 'openrouter')
  })
  const restored = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(restored instanceof HTMLSelectElement)
  assert.equal(restored.value, 'chat')
  await act(async () => {
    setInputValue(tierTarget('image'), 'author/model')
  })
  await act(async () => {
    tierTarget('image').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.tier, 'image')
  assert.equal(sent.at(-1)?.mode, 'openrouter')
  assert.equal(sent.at(-1)?.imageEndpoint, 'chat')
  await act(async () => {
    setControlValue(tierMode('image'), 'local')
  })
  await act(async () => {
    tierTarget('image').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.mode, 'local')
  assert.equal(sent.at(-1)?.imageEndpoint, 'chat')
  const kept = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(kept instanceof HTMLSelectElement)
  assert.equal(kept.value, 'chat')
  await act(async () => {
    setInputValue(tierTarget('text'), 'author/text')
    tierTarget('text').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.tier, 'text')
  assert.equal(Object.hasOwn(sent.at(-1) ?? {}, 'imageEndpoint'), false)
  await view.cleanup()
})

test('a listed local images row shows chat and saves images', async () => {
  const sent: { imageEndpoint?: string }[] = []
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return {
        routes: [
          {
            tier: 'image',
            mode: 'local',
            target: 'http://127.0.0.1:11434/v1',
            concurrency: 1,
            model: 'flux',
            imageEndpoint: 'images',
          },
        ],
        credentialPresent: true,
      }
    },
    async setTierRoute(input) {
      sent.push({ ...(input.imageEndpoint !== undefined ? { imageEndpoint: input.imageEndpoint } : {}) })
      return {
        tier: 'image',
        mode: 'local',
        target: input.target,
        concurrency: input.concurrency ?? 1,
        model: input.model ?? 'flux',
        imageEndpoint: input.imageEndpoint === 'chat' ? 'chat' : input.imageEndpoint === 'comfy' ? 'comfy' : 'images',
      }
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  const endpoint = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(endpoint instanceof HTMLSelectElement)
  assert.equal(endpoint.value, 'chat')
  assert.deepEqual([...endpoint.options].map((option) => option.value), ['chat', 'comfy'])
  await act(async () => {
    tierTarget('image').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.imageEndpoint, 'images')
  await view.cleanup()
})

test('a listed OpenRouter image chat choice opens on the endpoint select', async () => {
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return {
        routes: [
          {
            tier: 'image',
            mode: 'openrouter',
            target: 'author/model',
            concurrency: null,
            model: null,
            imageEndpoint: 'chat',
          },
        ],
        credentialPresent: true,
      }
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  const endpoint = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(endpoint instanceof HTMLSelectElement)
  assert.equal(endpoint.value, 'chat')
  await view.cleanup()
})

test('a local comfy choice uses the ComfyUI placeholder and an OpenRouter save stores images', async () => {
  const sent: { mode: string; target: string; model?: string; imageEndpoint?: 'images' | 'chat' | 'comfy' | null }[] = []
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return {
        routes: [
          {
            tier: 'image',
            mode: 'local',
            target: 'http://10.0.0.8:8188',
            concurrency: 1,
            model: 'sd15/v1-5-pruned-emaonly.safetensors',
            imageEndpoint: 'comfy',
          },
        ],
        credentialPresent: true,
      }
    },
    async setTierRoute(input) {
      sent.push({
        mode: input.mode,
        target: input.target,
        ...(input.model !== undefined ? { model: input.model } : {}),
        ...(input.imageEndpoint !== undefined ? { imageEndpoint: input.imageEndpoint } : {}),
      })
      if (input.imageEndpoint === 'comfy' && (input.model === undefined || input.model.trim() === '')) {
        throw new GraphRequestError('invalid-route', 'That route cannot be stored.')
      }
      const imageEndpoint =
        input.tier !== 'image'
          ? null
          : input.mode !== 'local'
            ? input.imageEndpoint === 'chat'
              ? 'chat'
              : 'images'
            : input.imageEndpoint === 'comfy'
              ? 'comfy'
              : input.imageEndpoint === 'chat'
                ? 'chat'
                : 'images'
      return {
        tier: input.tier as 'text' | 'image' | 'vision',
        mode: input.mode as 'local' | 'openrouter',
        target: input.target,
        concurrency: input.mode === 'local' ? (input.concurrency ?? 1) : null,
        model: input.mode === 'local' ? (input.model ?? 'local') : null,
        imageEndpoint,
      }
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  const opened = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(opened instanceof HTMLSelectElement)
  assert.equal(opened.value, 'comfy')
  assert.deepEqual([...opened.options].map((option) => option.textContent), ['chat', 'comfy'])
  assert.equal(tierTarget('image').value, 'http://10.0.0.8:8188')
  assert.equal(tierTarget('image').placeholder, 'http://127.0.0.1:8188')
  const model = document.querySelector('[aria-label="image model"]')
  assert.ok(model instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(model, '')
  })
  await act(async () => {
    tierTarget('image').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.imageEndpoint, 'comfy')
  assert.equal(Object.hasOwn(sent.at(-1) ?? {}, 'model'), false)
  assert.match(document.querySelector('.tier-routes-panel')?.textContent ?? '', /invalid-route/)
  assert.match(document.querySelector('.tier-routes-panel')?.textContent ?? '', /That route cannot be stored\./)
  const modelAgain = document.querySelector('[aria-label="image model"]')
  assert.ok(modelAgain instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(modelAgain, 'sd15/v1-5-pruned-emaonly.safetensors')
  })
  await act(async () => {
    tierTarget('image').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.imageEndpoint, 'comfy')
  assert.equal(sent.at(-1)?.model, 'sd15/v1-5-pruned-emaonly.safetensors')
  assert.equal(sent.at(-1)?.target, 'http://10.0.0.8:8188')
  const afterComfy = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(afterComfy instanceof HTMLSelectElement)
  await act(async () => {
    setControlValue(afterComfy, 'chat')
  })
  await act(async () => {
    tierTarget('image').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.mode, 'local')
  assert.equal(sent.at(-1)?.imageEndpoint, 'images')
  const afterChat = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(afterChat instanceof HTMLSelectElement)
  await act(async () => {
    setControlValue(afterChat, 'comfy')
  })
  await act(async () => {
    setControlValue(tierMode('image'), 'openrouter')
  })
  const hosted = document.querySelector('[aria-label="image endpoint"]')
  assert.ok(hosted instanceof HTMLSelectElement)
  assert.deepEqual([...hosted.options].map((option) => option.textContent), ['images', 'chat'])
  assert.equal([...hosted.options].some((option) => option.value === 'comfy'), false)
  await act(async () => {
    setInputValue(tierTarget('image'), 'author/model')
    tierTarget('image').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.mode, 'openrouter')
  assert.equal(sent.at(-1)?.imageEndpoint, 'images')
  assert.equal(tierTarget('image').value, 'author/model')
  await view.cleanup()
})

test('tier routes stay hidden until the read finishes, then list every tier', async () => {
  let resolveRoutes: (body: { routes: typeof localRoute[]; credentialPresent: boolean }) => void = () => {}
  const view = await render({
    ...quietClient(),
    listTierRoutes: () =>
      new Promise((resolve) => {
        resolveRoutes = resolve
      }),
  })
  await act(async () => {
    button('Tier routes').click()
  })
  const panel = document.querySelector('.tier-routes-panel')
  assert.equal(panel?.getAttribute('data-routes-phase'), 'loading')
  assert.equal(panel?.textContent?.includes('unset'), false)
  assert.equal(panel?.textContent?.includes('OpenRouter credential is missing. Local Tiers are still running.'), false)
  assert.equal(document.querySelector('[data-tier-row]'), null)
  await act(async () => {
    resolveRoutes({ routes: [localRoute], credentialPresent: false })
  })
  assert.deepEqual(
    [...document.querySelectorAll('[data-tier-row]')].map((row) => row.getAttribute('data-tier-row')),
    ['text', 'image', 'vision'],
  )
  assert.equal(document.querySelector('[data-tier-row="text"] .field-label')?.textContent, 'text')
  assert.equal(document.querySelector('[data-tier-row="text"] .tier-mode-local')?.textContent, 'local')
  assert.equal(document.querySelector('[data-tier-row="image"] .tier-mode-unset')?.textContent, 'unset')
  assert.equal(document.querySelector('[data-tier-row="vision"] .tier-mode-unset')?.textContent, 'unset')
  const sentence = document.querySelector('.tier-credential-missing')
  assert.equal(sentence?.textContent, 'OpenRouter credential is missing. Local Tiers are still running.')
  assert.equal(sentence?.getAttribute('aria-live'), 'assertive')
  assert.equal(document.activeElement, tierTarget('text'))
  assert.notEqual(document.activeElement, sentence)
  assert.equal(document.querySelector<HTMLInputElement>('[data-credential]')?.value, '')
  await view.cleanup()
})

test('a failed tier read says the list could not be read and is not unset', async () => {
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      throw new Error('disk')
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  const panel = document.querySelector('.tier-routes-panel')
  assert.equal(panel?.textContent?.includes("Couldn't read the list."), true)
  assert.equal(panel?.textContent?.includes('unset'), false)
  assert.equal(panel?.textContent?.includes('OpenRouter credential is missing. Local Tiers are still running.'), false)
  assert.equal(document.querySelector('[data-tier-row]'), null)
  await view.cleanup()
})

test('Tab moves through the tiers, Clear credential, and the credential field', async () => {
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: true }
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  assert.equal(document.activeElement, tierTarget('text'))
  await act(async () => {
    pressKey('Tab')
  })
  assert.equal(document.activeElement, tierTarget('image'))
  await act(async () => {
    pressKey('Tab')
  })
  assert.equal(document.activeElement, tierTarget('vision'))
  await act(async () => {
    pressKey('Tab')
  })
  assert.equal(document.activeElement, button('Clear credential'))
  await act(async () => {
    pressKey('Tab')
  })
  const credential = document.querySelector('[data-credential]')
  assert.ok(credential instanceof HTMLInputElement)
  assert.equal(credential.type, 'password')
  assert.equal(credential.getAttribute('aria-label'), 'OpenRouter credential')
  assert.equal(document.activeElement, credential)
  assert.equal(document.querySelector('.tier-credential-missing'), null)
  await act(async () => {
    pressKey('Tab')
  })
  assert.equal(document.activeElement, document.querySelector('.tier-save'))
  await view.cleanup()
})

test('Enter stores a tier, Esc returns to Tier routes, and the secret is not refilled', async () => {
  const sent: { tier: string; mode: string; target: string; concurrency?: number; model?: string }[] = []
  let secret = ''
  let cleared = 0
  let present = false
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: present }
    },
    async setTierRoute(input) {
      sent.push(input)
      if (input.tier === 'vision') {
        return {
          tier: 'vision',
          mode: 'openrouter' as const,
          target: 'author/model',
          concurrency: null,
          model: null,
          imageEndpoint: null,
        }
      }
      if (input.tier === 'image') {
        return {
          tier: 'image' as const,
          mode: 'local' as const,
          target: input.target,
          concurrency: input.concurrency ?? 1,
          model: 'local',
          imageEndpoint: input.imageEndpoint === 'chat' ? 'chat' : 'images',
        }
      }
      return {
        tier: 'text' as const,
        mode: 'local' as const,
        target: input.target,
        concurrency: input.concurrency ?? 1,
        model: input.model ?? 'local',
        imageEndpoint: null,
      }
    },
    async setOpenRouterCredential(value) {
      secret = value
      present = true
      return { credentialPresent: true }
    },
    async clearOpenRouterCredential() {
      cleared += 1
      secret = ''
      present = false
      return { credentialPresent: false }
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
  })
  const concurrency = document.querySelector('[aria-label="text concurrency"]')
  const model = document.querySelector('[aria-label="text model"]')
  assert.ok(concurrency instanceof HTMLInputElement)
  assert.ok(model instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(tierTarget('text'), 'http://127.0.0.1:11434/v1')
    setInputValue(concurrency, '2')
    setInputValue(model, 'llama')
  })
  await act(async () => {
    tierTarget('text').focus()
    pressKey('Enter')
  })
  assert.deepEqual(sent, [{ tier: 'text', mode: 'local', target: 'http://127.0.0.1:11434/v1', concurrency: 2, model: 'llama' }])

  await act(async () => {
    setControlValue(tierMode('image'), 'local')
  })
  await act(async () => {
    setInputValue(tierTarget('image'), 'http://127.0.0.1:9/v1')
  })
  await act(async () => {
    tierTarget('image').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.tier, 'image')
  assert.equal(sent.at(-1)?.mode, 'local')
  assert.equal(sent.at(-1)?.target, 'http://127.0.0.1:9/v1')
  assert.equal(Object.hasOwn(sent.at(-1) ?? {}, 'concurrency'), false)
  assert.equal(tierTarget('image').value, 'http://127.0.0.1:9/v1')
  const imageConcurrency = document.querySelector('[aria-label="image concurrency"]')
  assert.ok(imageConcurrency instanceof HTMLInputElement)
  assert.equal(imageConcurrency.value, '1')

  await act(async () => {
    setControlValue(tierMode('vision'), 'openrouter')
    setInputValue(tierTarget('vision'), '  author/model  ')
  })
  await act(async () => {
    tierTarget('vision').focus()
    pressKey('Enter')
  })
  assert.equal(sent.at(-1)?.tier, 'vision')
  assert.equal(sent.at(-1)?.mode, 'openrouter')
  assert.equal(sent.at(-1)?.target, '  author/model  ')
  assert.equal(Object.hasOwn(sent.at(-1) ?? {}, 'concurrency'), false)
  assert.equal(tierTarget('vision').value, 'author/model')

  const beforeClear = tierTarget('text').value
  button('Clear credential').focus()
  await act(async () => {
    pressKey('Enter')
  })
  assert.equal(cleared, 1)
  assert.equal(sent.length, 3)
  assert.equal(tierTarget('text').value, beforeClear)
  assert.equal(document.querySelector('[data-tier-row="text"] .tier-mode-local')?.textContent, 'local')
  const sentence = document.querySelector('.tier-credential-missing')
  assert.equal(sentence?.getAttribute('aria-live'), 'assertive')
  assert.equal(document.activeElement, button('Clear credential'))
  assert.notEqual(document.activeElement, sentence)

  const credential = document.querySelector('[data-credential]')
  assert.ok(credential instanceof HTMLInputElement)
  assert.equal(credential.value, '')
  await act(async () => {
    credential.focus()
    setInputValue(credential, 'sk-unsent')
  })
  await act(async () => {
    pressKey('Escape')
  })
  assert.equal(document.querySelector('.tier-routes-panel'), null)
  assert.equal(secret, 'sk-unsent')
  await act(async () => {
    button('Tier routes').click()
  })
  const reopenedBlank = document.querySelector('[data-credential]')
  assert.ok(reopenedBlank instanceof HTMLInputElement)
  assert.equal(reopenedBlank.value, '')
  assert.equal(document.querySelector('.tier-credential-missing'), null)
  assert.equal(text().includes('sk-unsent'), false)
  await act(async () => {
    reopenedBlank.focus()
    setInputValue(reopenedBlank, 'sk-route-secret')
  })
  await act(async () => {
    pressKey('Enter')
  })
  assert.equal(secret, 'sk-route-secret')
  assert.equal(reopenedBlank.value, '')
  assert.equal(text().includes('sk-route-secret'), false)
  assert.equal(document.querySelector('.tier-credential-missing'), null)
  await act(async () => {
    pressKey('Escape')
  })
  assert.equal(document.querySelector('.tier-routes-panel'), null)
  assert.equal(document.activeElement, button('Tier routes'))
  await act(async () => {
    button('Tier routes').click()
  })
  const reopened = document.querySelector('[data-credential]')
  assert.ok(reopened instanceof HTMLInputElement)
  assert.equal(reopened.value, '')
  assert.equal(reopened.value.includes('sk-route-secret'), false)
  await view.cleanup()
})

test('Enter on the mode select does not store the tier', async () => {
  let called = false
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: true }
    },
    async setTierRoute() {
      called = true
      throw new Error('set tier should not run')
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  const mode = tierMode('text')
  mode.focus()
  await act(async () => {
    mode.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.equal(called, false)
  await view.cleanup()
})

test('a bad local concurrency is not stored', async () => {
  let called = false
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: true }
    },
    async setTierRoute() {
      called = true
      throw new Error('set tier should not run')
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
  })
  const concurrency = document.querySelector('[aria-label="text concurrency"]')
  assert.ok(concurrency instanceof HTMLInputElement)
  for (const value of ['2abc', 'Infinity']) {
    await act(async () => {
      setInputValue(concurrency, value)
    })
    await act(async () => {
      concurrency.focus()
      pressKey('Enter')
    })
    assert.equal(called, false, value)
    assert.match(text(), /That route cannot be stored\./)
  }
  await view.cleanup()
})

test('a rejected tier or credential shows the notice', async () => {
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: false }
    },
    async setTierRoute() {
      throw new GraphRequestError('invalid-route', 'That route cannot be stored.')
    },
    async setOpenRouterCredential() {
      throw new GraphRequestError('invalid-credential', 'That credential cannot be stored.')
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
  })
  await act(async () => {
    setInputValue(tierTarget('text'), 'http://127.0.0.1:11434/v1')
  })
  await act(async () => {
    tierTarget('text').focus()
    pressKey('Enter')
  })
  assert.match(text(), /invalid-route/)
  assert.match(text(), /That route cannot be stored\./)
  const credential = document.querySelector('[data-credential]')
  assert.ok(credential instanceof HTMLInputElement)
  await act(async () => {
    credential.focus()
    setInputValue(credential, 'sk-secret')
  })
  await act(async () => {
    pressKey('Enter')
  })
  assert.match(document.querySelector('.tier-routes-panel')?.textContent ?? '', /invalid-credential/)
  assert.match(document.querySelector('.tier-routes-panel')?.textContent ?? '', /That credential cannot be stored\./)
  await view.cleanup()
})

test('Save and close store the tiers that are set and show them on the next open', async () => {
  const stored = new Map<
    string,
    {
      tier: 'text' | 'image' | 'vision'
      mode: 'local' | 'openrouter'
      target: string
      concurrency: number | null
      model: string | null
      imageEndpoint: 'images' | 'chat' | null
    }
  >()
  const sent: string[] = []
  let secret = ''
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [...stored.values()], credentialPresent: secret !== '' }
    },
    async setTierRoute(input) {
      sent.push(input.tier)
      const imageEndpoint: 'images' | 'chat' | null =
        input.tier === 'image' ? (input.imageEndpoint === 'chat' ? 'chat' : 'images') : null
      const route = {
        tier: input.tier as 'text' | 'image' | 'vision',
        mode: input.mode as 'local' | 'openrouter',
        target: input.target,
        concurrency: input.mode === 'local' ? (input.concurrency ?? 1) : null,
        model: input.mode === 'local' ? (input.model ?? 'local') : null,
        imageEndpoint,
      }
      stored.set(input.tier, route)
      return route
    },
    async setOpenRouterCredential(value) {
      secret = value
      return { credentialPresent: true }
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
  })
  await act(async () => {
    setInputValue(tierTarget('text'), 'http://127.0.0.1:11434/v1')
  })
  const save = document.querySelector('.tier-save')
  assert.ok(save instanceof HTMLButtonElement)
  await act(async () => {
    save.click()
  })
  assert.deepEqual(sent, ['text'])
  assert.equal(document.querySelector('.tier-routes-panel'), null)
  await act(async () => {
    button('Tier routes').click()
  })
  assert.equal(tierMode('text').value, 'local')
  assert.equal(tierTarget('text').value, 'http://127.0.0.1:11434/v1')
  assert.equal(tierMode('image').value, '')

  await act(async () => {
    setControlValue(tierMode('vision'), 'openrouter')
    setInputValue(tierTarget('vision'), 'author/model')
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('.tier-routes-panel .panel-close')?.click()
  })
  assert.deepEqual(sent, ['text', 'text', 'vision'])
  assert.equal(document.querySelector('.tier-routes-panel'), null)
  await act(async () => {
    button('Tier routes').click()
  })
  assert.equal(tierTarget('vision').value, 'author/model')
  const credential = document.querySelector('[data-credential]')
  assert.ok(credential instanceof HTMLInputElement)
  await act(async () => {
    credential.focus()
    setInputValue(credential, 'sk-unsent')
  })
  await act(async () => {
    pressKey('Escape')
  })
  assert.equal(secret, 'sk-unsent')
  assert.equal(document.querySelector('.tier-routes-panel'), null)
  await act(async () => {
    button('Tier routes').click()
  })
  assert.equal(document.querySelector('.tier-credential-missing'), null)
  assert.equal(text().includes('sk-unsent'), false)
  const backdrop = document.querySelector('.modal-backdrop')
  assert.ok(backdrop instanceof HTMLElement)
  await act(async () => {
    setControlValue(tierMode('image'), 'local')
    setInputValue(tierTarget('image'), 'http://127.0.0.1:9/v1')
  })
  await act(async () => {
    backdrop.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }))
  })
  assert.equal(stored.get('image')?.target, 'http://127.0.0.1:9/v1')
  assert.equal(stored.get('image')?.mode, 'local')
  assert.equal(secret, 'sk-unsent')
  assert.equal(document.querySelector('.tier-routes-panel'), null)
  await view.cleanup()
})

test('a route that cannot be stored keeps the panel open', async () => {
  let called = false
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: true }
    },
    async setTierRoute() {
      called = true
      throw new GraphRequestError('invalid-route', 'That route cannot be stored.')
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
  })
  const concurrency = document.querySelector('[aria-label="text concurrency"]')
  assert.ok(concurrency instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(concurrency, '0')
  })
  const save = document.querySelector('.tier-save')
  assert.ok(save instanceof HTMLButtonElement)
  await act(async () => {
    save.click()
  })
  assert.equal(called, false)
  assert.ok(document.querySelector('.tier-routes-panel'))
  assert.match(text(), /That route cannot be stored\./)
  await act(async () => {
    setInputValue(concurrency, '1')
    setInputValue(tierTarget('text'), 'not a url')
  })
  await act(async () => {
    save.click()
  })
  assert.equal(called, true)
  assert.ok(document.querySelector('.tier-routes-panel'))
  assert.match(document.querySelector('.tier-routes-panel')?.textContent ?? '', /invalid-route/)
  assert.match(document.querySelector('.tier-routes-panel')?.textContent ?? '', /That route cannot be stored\./)
  await view.cleanup()
})

test('opening Graphs stores a set tier and leaves a graph notice in place', async () => {
  const sent: string[] = []
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: true }
    },
    async setTierRoute(input) {
      sent.push(input.tier)
      return {
        tier: 'text' as const,
        mode: 'local' as const,
        target: input.target,
        concurrency: input.concurrency ?? 1,
        model: input.model ?? 'local',
        imageEndpoint: null,
      }
    },
  })
  await act(async () => {
    button('Save').click()
  })
  assert.match(text(), /The graph could not be saved\./)
  await act(async () => {
    button('Tier routes').click()
  })
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
    setInputValue(tierTarget('text'), 'http://127.0.0.1:11434/v1')
  })
  await act(async () => {
    button('Graphs').click()
  })
  assert.deepEqual(sent, ['text'])
  assert.equal(document.querySelector('.tier-routes-panel'), null)
  assert.ok(document.querySelector('.graphs-panel'))
  assert.match(text(), /The graph could not be saved\./)
  await view.cleanup()
})

test('route colors stay off the node and save omits the route', async () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /--local:\s*#1E4D78/)
  assert.match(css, /--hosted:\s*#5C3D7A/)
  assert.match(css, /\.tier-mode-local\s*\{[^}]*color:\s*var\(--local\)/s)
  assert.match(css, /\.tier-mode-hosted\s*\{[^}]*color:\s*var\(--hosted\)/s)
  assert.match(css, /\.tier-routes-panel\s*\{[^}]*padding:\s*16px/s)
  assert.match(css, /\.tier-routes-panel\s*\{[^}]*background:\s*var\(--raised\)/s)
  assert.match(css, /\.tier-routes-panel\s*\{[^}]*border:\s*1px solid var\(--line\)/s)
  assert.match(css, /\.tier-routes-panel\s*\{[^}]*border-radius:\s*4px/s)
  assert.match(css, /\.tier-routes-panel\s*\{[^}]*font-family:\s*"IBM Plex Sans"/s)
  assert.match(css, /\.tier-routes-panel\s*\{[^}]*font-size:\s*14px/s)
  assert.match(css, /\.tier-routes-panel\s*\{[^}]*font-weight:\s*400/s)
  const nodeRule = css.match(/\.react-flow__node\s*\{[^}]*\}/s)?.[0] ?? ''
  assert.equal(nodeRule.includes('#1E4D78'), false)
  assert.equal(nodeRule.includes('#5C3D7A'), false)
  assert.equal(nodeRule.includes('var(--local)'), false)
  assert.equal(nodeRule.includes('var(--hosted)'), false)
  assert.equal(/\.style-exemplar\s*\{[^}]*#1E4D78/.test(css), false)
  assert.equal(/\.style-exemplar\s*\{[^}]*#5C3D7A/.test(css), false)
  const saves: { schemaVersion: number; id?: string; name?: string; nodes: unknown[]; edges: unknown[] }[] = []
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [listedType]
    },
    async save(body) {
      saves.push(body)
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async listTierRoutes() {
      return {
        routes: [
          localRoute,
          {
            tier: 'vision',
            mode: 'openrouter',
            target: 'author/model',
            concurrency: null,
            model: null,
            imageEndpoint: null,
          },
        ],
        credentialPresent: true,
      }
    },
  })
  await place('fixture.sample')
  await act(async () => {
    button('Tier routes').click()
  })
  assert.equal(document.querySelector('[data-tier-row="text"] .tier-mode-local')?.textContent, 'local')
  assert.equal(document.querySelector('[data-tier-row="vision"] .tier-mode-hosted')?.textContent, 'OpenRouter')
  for (const element of document.querySelectorAll('.tier-mode-local, .tier-mode-hosted')) {
    assert.ok(element.closest('.tier-routes-panel'))
  }
  const node = graphNodes()[0]
  assert.ok(node)
  assert.equal(node.innerHTML.includes('#1E4D78'), false)
  assert.equal(node.innerHTML.includes('#5C3D7A'), false)
  assert.equal(node.querySelector('.tier-mode-local, .tier-mode-hosted'), null)
  await act(async () => {
    button('Save').click()
  })
  const body = saves.at(-1)
  assert.ok(body)
  for (const key of Object.keys(body)) {
    assert.ok(['schemaVersion', 'id', 'name', 'nodes', 'edges'].includes(key), key)
  }
  const raw = JSON.stringify(body)
  assert.equal(raw.includes('11434'), false)
  assert.equal(raw.includes('author/model'), false)
  assert.equal(raw.includes('credential'), false)
  assert.equal(raw.includes('tier'), false)
  assert.equal(document.querySelector('.tier-routes-panel')?.textContent?.includes('budget'), false)
  await view.cleanup()
})

function statusEvent(graphNodeId: string, status: StatusEvent['status'], patch: Partial<StatusEvent> = {}): StatusEvent {
  return {
    runId: '00000000-0000-4000-8000-0000000000f1',
    executionId: '00000000-0000-4000-8000-0000000000f2',
    graphNodeId,
    status,
    delta: null,
    artifacts: [],
    tokenIn: null,
    tokenOut: null,
    ...patch,
  }
}

test('Start sits before Save, refuses an unsaved graph, and shows a critic sentence without moving focus', async () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.start\s*\{[^}]*background:\s*var\(--accent\)/s)
  assert.match(css, /\.start\s*\{[^}]*color:\s*var\(--accent-foreground\)/s)
  assert.match(css, /\.start\s*\{[^}]*min-width:\s*24px/s)
  assert.match(css, /\.start\s*\{[^}]*min-height:\s*24px/s)
  assert.match(css, /\.node-status\[data-status="queued"\]\s*\{[^}]*color:\s*#5E6772/s)
  assert.match(css, /\.node-status\[data-status="running"\]\s*\{[^}]*color:\s*#0E6B56/s)
  assert.match(css, /\.node-status\[data-status="running"\]\s*\{[^}]*background:\s*#FFFFFF/s)
  const runningRule = css.match(/\.node-status\[data-status="running"\]\s*\{[^}]*\}/s)?.[0] ?? ''
  assert.equal(runningRule.includes('var(--accent)'), false)
  assert.match(css, /\.node-status\[data-status="completed"\]\s*\{[^}]*color:\s*#1B1E23/s)
  assert.match(css, /\.node-status\[data-status="failed"\]\s*\{[^}]*color:\s*var\(--danger\)/s)
  assert.match(css, /\.node-tokens,\s*\.node-artifact\s*\{[^}]*IBM Plex Mono/s)
  assert.match(css, /\.node-tokens,\s*\.node-artifact\s*\{[^}]*font-size:\s*13px/s)
  assert.match(css, /\.node-tokens,\s*\.node-artifact\s*\{[^}]*#5E6772/s)
  assert.match(css, /IBMPlexMono-Regular\.woff2/)
  assert.equal(css.includes('Queued. The GPU is on another image.'), false)
  let started = 0
  const blocked = await render({
    ...quietClient(),
    async save() {
      throw new Error('offline')
    },
    async startRun() {
      started += 1
      throw new Error('start should not run')
    },
  })
  const blockedStart = button('Start')
  blockedStart.focus()
  await act(async () => {
    blockedStart.click()
  })
  assert.equal(started, 0)
  assert.equal(document.body.textContent?.includes('The graph could not be saved.'), true)
  assert.equal(document.activeElement, blockedStart)
  await blocked.cleanup()

  const posted: { nodes: { config: Record<string, unknown> }[] }[] = []
  let startedGraphId = ''
  const unsaved = await render({
    ...quietClient(),
    async nodeTypes() {
      return [criticType]
    },
    async save(body) {
      posted.push(body)
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun(input) {
      startedGraphId = input.graphId
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun() {
      return () => {}
    },
  })
  await place('core.critic-text')
  await act(async () => {
    button('Add').click()
  })
  const draft = document.querySelector('.inspector textarea.field-control')
  assert.ok(draft instanceof HTMLTextAreaElement)
  await act(async () => {
    setControlValue(draft, 'Names the city')
  })
  const start = button('Start')
  start.focus()
  await act(async () => {
    start.click()
  })
  assert.equal(startedGraphId, savedId)
  assert.equal(
    (posted.at(-1)?.nodes[0]?.config.checklist as { text?: string }[] | undefined)?.[0]?.text,
    'Names the city',
  )
  assert.equal(document.body.textContent?.includes('The graph is not saved.'), false)
  assert.equal(document.activeElement, start)
  await unsaved.cleanup()

  const refusal: { current: { code: string; nodeId: string } | null } = { current: null }
  const saved = await render({
    ...quietClient(),
    async nodeTypes() {
      return [criticType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      const nodeId = document.querySelector('.react-flow__node')?.getAttribute('data-id') ?? ''
      refusal.current = { code: 'checklist-missing', nodeId }
      throw new GraphRequestError('checklist-missing', 'Checklist needs an item.', nodeId)
    },
  })
  await place('core.critic-text')
  await act(async () => {
    button('Save').click()
  })
  button('Start').focus()
  await act(async () => {
    button('Start').click()
  })
  assert.equal(document.querySelector('.field-error')?.textContent, 'Checklist needs an item.')
  assert.equal(document.activeElement, button('Start'))
  assert.equal(refusal.current?.code, 'checklist-missing')
  await saved.cleanup()

  let runs = 0
  const bound = await render({
    ...quietClient(),
    async nodeTypes() {
      return [criticType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      runs += 1
      const nodeId = document.querySelector('.react-flow__node')?.getAttribute('data-id') ?? ''
      throw new GraphRequestError('bound-missing', 'Retry bound is missing.', nodeId)
    },
  })
  await place('core.critic-text')
  await act(async () => {
    button('Save').click()
  })
  button('Start').focus()
  await act(async () => {
    pressKey('Enter')
  })
  assert.equal(runs, 1)
  assert.equal(document.querySelector('.field-error')?.textContent, 'Retry bound is missing.')
  assert.equal(document.activeElement, button('Start'))
  await bound.cleanup()
})

test('a completed text node shows the token line and the artifact beside its exemplars', async () => {
  const letter = 'Dear board'
  const letterSha = createHash('sha256').update(letter).digest('hex')
  const dialogue = 'Hello there'
  const dialogueSha = createHash('sha256').update(dialogue).digest('hex')
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async listBibleVersions() {
      return [{ id: bibleId, label: 'Lore', sha256: textSha }]
    },
    async listExemplars() {
      return [{ sha256: textSha, mediaType: textMediaType, byteLength: 6 }]
    },
    async readBlob(sha256) {
      if (sha256 === letterSha) return new TextEncoder().encode(letter)
      if (sha256 === dialogueSha) return new TextEncoder().encode('not-the-dialogue')
      if (sha256 === textSha) return new TextEncoder().encode('Warmly')
      throw new GraphRequestError('checksum-mismatch', 'Checksum did not match. stored-file-body')
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun(input) {
      assert.deepEqual(input.exemplarSha256s, [textSha])
      assert.equal(input.bibleVersionId, bibleId)
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
  })
  await place('game.text')
  await act(async () => {
    setControlValue(bibleSelect(), bibleId)
  })
  const kind = document.querySelector('.inspector select')
  assert.ok(kind instanceof HTMLSelectElement)
  await act(async () => {
    setControlValue(kind, 'corporate-letter')
  })
  await act(async () => {
    exemplarButton(textMediaType).click()
  })
  await act(async () => {
    button('Save').click()
  })
  const node = graphNodes()[0]
  assert.ok(node)
  const nodeId = node.getAttribute('data-id') ?? ''
  node.focus()
  await act(async () => {
    button('Start').click()
  })
  assert.ok(onStatus)
  await act(async () => {
    onStatus?.(statusEvent(nodeId, 'queued'))
    onStatus?.(statusEvent(nodeId, 'running'))
  })
  assert.equal(node.querySelector('.node-status')?.textContent, 'running')
  assert.equal(node.querySelector('.node-tokens'), null)
  assert.equal(node.querySelector('.node-live')?.getAttribute('aria-live'), 'polite')
  assert.equal(document.activeElement, node)
  const artifact = {
    sha256: letterSha,
    mediaType: textMediaType as 'text/plain; charset=utf-8',
    byteLength: new TextEncoder().encode(letter).byteLength,
    meta: { kind: 'corporate-letter' as const, canonChecked: 'no' as const },
  }
  await act(async () => {
    onStatus?.(statusEvent(nodeId, 'completed', { artifacts: [artifact], tokenIn: 3, tokenOut: 5 }))
  })
  assert.equal(node.querySelector('.node-status')?.textContent, 'completed')
  assert.equal(node.querySelector('.node-tokens')?.textContent, 'in 3 out 5')
  assert.equal(document.activeElement, node)
  assert.equal(document.body.textContent?.includes('Queued. The GPU is on another image.'), false)
  await act(async () => {
    node.querySelector('.node-artifact')?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    for (let attempt = 0; document.querySelector('.artifact-text') === null && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const inspector = document.querySelector('.inspector')
  assert.equal(inspector?.querySelector('.artifact-text')?.textContent, letter)
  assert.equal(inspector?.textContent?.includes('Not canon-checked.'), true)
  assert.equal(inspector?.querySelector('[aria-label="style exemplar"]')?.textContent, 'Warmly')
  assert.equal(document.body.textContent?.includes('Send'), false)
  await act(async () => {
    onStatus?.(
      statusEvent(nodeId, 'failed', {
        artifacts: [],
        tokenIn: null,
        tokenOut: null,
      }),
    )
  })
  assert.equal(node.querySelector('.node-live')?.getAttribute('aria-live'), 'assertive')
  assert.equal(document.activeElement, node)
  await view.cleanup()

  const mismatch = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async readBlob() {
      return new TextEncoder().encode('not-the-dialogue')
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const dialogueNode = graphNodes()[0]
  const dialogueId = dialogueNode?.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  await act(async () => {
    onStatus?.(
      statusEvent(dialogueId, 'completed', {
        artifacts: [
          {
            sha256: dialogueSha,
            mediaType: textMediaType,
            byteLength: 4,
            meta: { kind: 'dialogue', canonChecked: 'yes' },
          },
        ],
        tokenIn: 1,
        tokenOut: null,
      }),
    )
  })
  assert.equal(dialogueNode?.querySelector('.node-tokens')?.textContent, 'in 1')
  const link = document.querySelector('.node-artifact')
  assert.ok(link instanceof HTMLButtonElement)
  await act(async () => {
    link.click()
    for (let attempt = 0; document.querySelector('.artifact-read') === null && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const dialogueInspector = document.querySelector('.inspector')
  assert.equal(dialogueInspector?.querySelector('.artifact-read')?.textContent, 'Checksum did not match.')
  assert.equal(dialogueInspector?.textContent?.includes('not-the-dialogue'), false)
  assert.equal(dialogueInspector?.textContent?.includes('tone'), false)
  assert.equal(dialogueInspector?.textContent?.includes('era'), false)
  assert.equal(dialogueInspector?.textContent?.includes('Not canon-checked.'), false)
  await mismatch.cleanup()
})

test('a local tier row shows a model field', async () => {
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [{ ...localRoute, model: 'llama' }], credentialPresent: true }
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  const model = document.querySelector('[aria-label="text model"]')
  assert.ok(model instanceof HTMLInputElement)
  assert.equal(model.value, 'llama')
  assert.equal(document.querySelector('[aria-label="image model"]'), null)
  await act(async () => {
    setControlValue(tierMode('image'), 'local')
    setControlValue(tierMode('vision'), 'local')
  })
  assert.ok(document.querySelector('[aria-label="image model"]') instanceof HTMLInputElement)
  assert.ok(document.querySelector('[aria-label="vision model"]') instanceof HTMLInputElement)
  await act(async () => {
    setControlValue(tierMode('text'), 'openrouter')
  })
  assert.equal(document.querySelector('[aria-label="text model"]'), null)
  await view.cleanup()
})


function artifactFor(value: string): StatusEvent['artifacts'][number] {
  return {
    sha256: createHash('sha256').update(value).digest('hex'),
    mediaType: textMediaType,
    byteLength: new TextEncoder().encode(value).byteLength,
    meta: { kind: 'lore', canonChecked: 'no' },
  }
}

function executionRows(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('.execution-row')]
}

test('every adjacent AD-9 pair wins independently of child order and active statuses compete', async () => {
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const parentId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  assert.ok(onStatus)
  const precedence = [
    'failed',
    'needs decision',
    'waiting for approval',
    'retrying',
    'validating',
    'running',
    'queued',
    'cached',
    'completed',
    'idle',
  ] as const
  for (let index = 0; index < precedence.length - 1; index += 1) {
    const higher = precedence[index]
    const lower = precedence[index + 1]
    assert.ok(higher && lower)
    await act(async () => {
      onStatus?.(statusEvent(parentId, higher, { executionId: `${parentId}.0` }))
      onStatus?.(statusEvent(parentId, lower, { executionId: `${parentId}.1` }))
    })
    assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, higher)
    await act(async () => {
      onStatus?.(statusEvent(parentId, lower, { executionId: `${parentId}.0` }))
      onStatus?.(statusEvent(parentId, higher, { executionId: `${parentId}.1` }))
    })
    assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, higher)
  }
  assert.equal(nodeCount(), '1')
  assert.equal(graphNodes().length, 1)
  assert.equal(executionRows().length, 2)
  await view.cleanup()
})

test('child rows keep first-seen order and card artifact and tokens do not follow event recency', async () => {
  const first = artifactFor('first child')
  const second = artifactFor('second child')
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async readBlob(sha256) {
      return new TextEncoder().encode(sha256 === first.sha256 ? 'first child' : 'second child')
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const parentId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  await act(async () => {
    onStatus?.(statusEvent(parentId, 'running', { executionId: `${parentId}.1`, tokenIn: 9, tokenOut: 8 }))
    onStatus?.(statusEvent(parentId, 'completed', {
      executionId: `${parentId}.0`,
      artifacts: [first],
      tokenIn: 1,
      tokenOut: 2,
    }))
  })
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'running')
  assert.equal(graphNodes()[0]?.querySelector('.node-artifact')?.textContent, first.sha256)
  await act(async () => {
    onStatus?.(statusEvent(parentId, 'completed', {
      executionId: `${parentId}.1`,
      artifacts: [second],
      tokenIn: 9,
      tokenOut: 8,
    }))
  })
  assert.deepEqual(executionRows().map((row) => row.getAttribute('data-execution-id')), [`${parentId}.1`, `${parentId}.0`])
  assert.deepEqual(executionRows().map((row) => row.querySelector('.execution-status')?.textContent), ['completed', 'completed'])
  assert.equal(graphNodes()[0]?.querySelector('.node-artifact')?.textContent, first.sha256)
  assert.equal(graphNodes()[0]?.querySelector('.node-tokens')?.textContent, 'in 1 out 2')
  await act(async () => {
    onStatus?.(statusEvent(parentId, 'failed', { executionId: `${parentId}.1` }))
  })
  assert.deepEqual(executionRows().map((row) => row.getAttribute('data-execution-id')), [`${parentId}.1`, `${parentId}.0`])
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'failed')
  assert.equal(graphNodes()[0]?.querySelector('.node-artifact')?.textContent, first.sha256)
  assert.equal(executionRows()[0]?.querySelector('.execution-artifact'), null)
  await view.cleanup()
})

test('a successful consecutive Start clears old executions and ignores its late events', async () => {
  const oldArtifact = artifactFor('old artifact')
  const newArtifact = artifactFor('new artifact')
  const listeners = new Map<string, (event: StatusEvent) => void>()
  let resolveOldRead: ((bytes: Uint8Array) => void) | null = null
  let starts = 0
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async readBlob(sha256) {
      if (sha256 === oldArtifact.sha256) {
        return new Promise<Uint8Array>((resolve) => {
          resolveOldRead = resolve
        })
      }
      return new TextEncoder().encode('new artifact')
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      starts += 1
      return { runId: starts === 1 ? '00000000-0000-4000-8000-0000000000f1' : '00000000-0000-4000-8000-0000000000f2' }
    },
    subscribeRun(runId, listener) {
      listeners.set(runId, listener)
      return () => {}
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const parentId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  const firstRun = '00000000-0000-4000-8000-0000000000f1'
  const secondRun = '00000000-0000-4000-8000-0000000000f2'
  await act(async () => {
    button('Start').click()
  })
  await act(async () => {
    listeners.get(firstRun)?.(statusEvent(parentId, 'completed', {
      runId: firstRun,
      executionId: `${parentId}.0`,
      artifacts: [oldArtifact],
    }))
  })
  await act(async () => {
    graphNodes()[0]?.querySelector('.node-artifact')?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  })
  assert.ok(resolveOldRead)

  await act(async () => {
    button('Start').click()
  })
  assert.equal(executionRows().length, 0)
  assert.equal(document.querySelector('.artifact-text'), null)
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'idle')
  await act(async () => {
    listeners.get(firstRun)?.(statusEvent(parentId, 'failed', {
      runId: firstRun,
      executionId: `${parentId}.0`,
    }))
  })
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'idle')
  assert.equal(executionRows().length, 0)
  await act(async () => {
    resolveOldRead?.(new TextEncoder().encode('old artifact'))
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.artifact-text'), null)
  assert.equal(document.querySelector('.artifact-read'), null)
  await act(async () => {
    listeners.get(secondRun)?.(statusEvent(parentId, 'completed', {
      runId: secondRun,
      executionId: `${parentId}.0`,
      artifacts: [newArtifact],
    }))
  })
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'completed')
  assert.equal(executionRows().length, 1)
  await act(async () => {
    graphNodes()[0]?.querySelector('.node-artifact')?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    for (let attempt = 0; document.querySelector('.artifact-text') === null && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.artifact-text')?.textContent, 'new artifact')
  assert.equal(document.querySelector('.artifact-read'), null)
  await view.cleanup()
})

test('only the latest child artifact selection can publish an asynchronous read', async () => {
  const first = artifactFor('first read')
  const second = artifactFor('second read')
  const pending = new Map<string, (bytes: Uint8Array) => void>()
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    readBlob(sha256) {
      return new Promise((resolve) => pending.set(sha256, resolve))
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const parentId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  await act(async () => {
    onStatus?.(statusEvent(parentId, 'completed', { executionId: `${parentId}.0`, artifacts: [first] }))
    onStatus?.(statusEvent(parentId, 'completed', { executionId: `${parentId}.1`, artifacts: [second] }))
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>(`[data-execution-id="${parentId}.0"] .execution-artifact`)?.click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>(`[data-execution-id="${parentId}.1"] .execution-artifact`)?.click()
  })
  assert.equal(pending.size, 2)
  await act(async () => {
    pending.get(second.sha256)?.(new TextEncoder().encode('second read'))
    for (let attempt = 0; document.querySelector('.artifact-text') === null && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.artifact-text')?.textContent, 'second read')
  await act(async () => {
    pending.get(first.sha256)?.(new TextEncoder().encode('first read'))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.equal(document.querySelector('.artifact-text')?.textContent, 'second read')
  await view.cleanup()
})

test('Run this Node again submits only the failed row and keeps the guard until it leaves failed', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.execution-retry[^{]*\{[^}]*min-width:\s*24px/s)
  assert.match(css, /\.execution-retry[^{]*\{[^}]*min-height:\s*24px/s)
  assert.match(css, /\.execution-retry[^{]*\{[^}]*background:\s*var\(--raised\)/s)
  assert.match(css, /\.execution-retry[^{]*\{[^}]*border:\s*1px solid var\(--line\)/s)
  const retryRules = css.match(/[^{}]*\.execution-retry[^{]*\{[^}]*\}/gs) ?? []
  assert.equal(retryRules.some((rule) => rule.includes('var(--accent)')), false)
  assert.match(css, /button:focus[\s\S]*?outline:\s*2px solid var\(--ink\)/)
  const listeners: ((event: StatusEvent) => void)[] = []
  let unsubscribed = 0
  const retried: { runId: string; executionId: string }[] = []
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun(_runId, listener) {
      listeners.push(listener)
      return () => {
        unsubscribed += 1
      }
    },
    async retryExecution(id, executionId) {
      retried.push({ runId: id, executionId })
      return { runId: id, executionId }
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const parentId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  const failedId = `${parentId}.0`
  const siblingId = `${parentId}.1`
  await act(async () => {
    listeners[0]?.(statusEvent(parentId, 'failed', { runId, executionId: failedId }))
    listeners[0]?.(statusEvent(parentId, 'completed', {
      runId,
      executionId: siblingId,
      artifacts: [artifactFor('kept')],
    }))
  })
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'failed')
  assert.equal(nodeCount(), '1')
  assert.equal(graphNodes().length, 1)
  assert.deepEqual(
    executionRows().map((row) => row.getAttribute('data-execution-id')),
    [failedId, siblingId],
  )
  const retryButtons = [...document.querySelectorAll('button')].filter((item) => item.textContent === 'Run this Node again')
  assert.equal(retryButtons.length, 1)
  const retryButton = retryButtons[0]
  assert.ok(retryButton instanceof HTMLButtonElement)
  assert.equal(retryButton.className, 'execution-retry')
  assert.equal(document.querySelector(`[data-execution-id="${siblingId}"] .execution-retry`), null)
  assert.equal(retryButton.tabIndex >= 0, true)
  retryButton.focus()
  assert.equal(document.activeElement, retryButton)
  await act(async () => {
    retryButton.click()
  })
  assert.deepEqual(retried, [{ runId, executionId: failedId }])
  assert.equal(listeners.length, 2)
  assert.equal(unsubscribed, 1)
  await act(async () => {
    button('Run this Node again').click()
    button('Run this Node again').dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    )
  })
  assert.equal(retried.length, 1)
  await act(async () => {
    listeners[1]?.(statusEvent(parentId, 'queued', { runId, executionId: failedId }))
    listeners[1]?.(statusEvent(parentId, 'running', { runId, executionId: failedId }))
    listeners[1]?.(statusEvent(parentId, 'failed', { runId, executionId: failedId }))
  })
  await act(async () => {
    button('Run this Node again').click()
  })
  assert.equal(retried.length, 2)
  await act(async () => {
    listeners.at(-1)?.(statusEvent(parentId, 'queued', { runId, executionId: failedId }))
    listeners.at(-1)?.(statusEvent(parentId, 'running', { runId, executionId: failedId }))
    listeners.at(-1)?.(statusEvent(parentId, 'completed', {
      runId,
      executionId: failedId,
      artifacts: [artifactFor('again')],
      tokenIn: 4,
      tokenOut: 6,
    }))
  })
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'completed')
  assert.deepEqual(
    executionRows().map((row) => row.getAttribute('data-execution-id')),
    [failedId, siblingId],
  )
  assert.deepEqual(
    executionRows().map((row) => row.querySelector('.execution-status')?.textContent),
    ['completed', 'completed'],
  )
  assert.equal(document.querySelector('.execution-retry'), null)
  assert.equal(nodeCount(), '1')
  assert.equal(graphNodes().length, 1)
  await view.cleanup()
})

test('a failed provider error shows on the card and in the inspector', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const message = '404: No endpoints found that support the requested output modalities: image, text'
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const parentId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  const failedId = `${parentId}.0`
  await act(async () => {
    onStatus?.(statusEvent(parentId, 'failed', { runId, executionId: failedId, delta: message }))
  })
  assert.equal(graphNodes()[0]?.querySelector('.node-delta')?.textContent, message)
  assert.equal(document.querySelector('.execution-error')?.textContent, message)
  await view.cleanup()
})

test('reopening a run shows a provider error only from the latest failed finish', async () => {
  const message = '404: No endpoints found that support the requested output modalities: image, text'
  const at = '2026-12-01T13:21:11.000Z'
  const priorId = '00000000-0000-4000-8000-0000000001c1'
  let parentId = ''
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async listRuns() {
      return [{ id: priorId, at, routes: 'image openrouter', hostedCost: '0' }]
    },
    async openRun() {
      const executionId = `${parentId}.0`
      return {
        snapshot: {},
        graphNodeStatuses: { [parentId]: 'completed' },
        executions: [{ id: executionId, graphNodeId: parentId, status: 'completed' as const }],
        records: [
          {
            seq: 1,
            kind: 'node-finished' as const,
            at,
            executionId,
            sha256s: [],
            errorMessage: message,
          },
          {
            seq: 2,
            kind: 'node-finished' as const,
            at,
            executionId,
            sha256s: ['ab'.repeat(32)],
          },
        ],
      }
    },
    subscribeRun() {
      return () => {}
    },
  })
  await place('game.text')
  parentId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Prior runs').click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-prior-run-row]')?.click()
  })
  assert.equal(graphNodes()[0]?.querySelector('.node-status')?.textContent, 'completed')
  assert.equal(graphNodes()[0]?.querySelector('.node-delta'), null)
  await view.cleanup()
})

test('Enter on Run this Node again submits that execution and a refusal can be tried again', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  let refuse = true
  const retried: string[] = []
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async retryExecution(_runId, executionId) {
      retried.push(executionId)
      if (refuse) throw new GraphRequestError('invalid-state', 'That execution is not failed.')
      return { runId, executionId }
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const parentId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  const failedId = `${parentId}.0`
  await act(async () => {
    onStatus?.(statusEvent(parentId, 'failed', { runId, executionId: failedId }))
    onStatus?.(statusEvent(parentId, 'completed', { runId, executionId: `${parentId}.1` }))
  })
  const retryButton = button('Run this Node again')
  retryButton.focus()
  await act(async () => {
    retryButton.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
  assert.deepEqual(retried, [failedId])
  assert.match(text(), /invalid-state That execution is not failed\./)
  refuse = false
  await act(async () => {
    button('Run this Node again').dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    )
  })
  assert.deepEqual(retried, [failedId, failedId])
  assert.equal(nodeCount(), '1')
  await view.cleanup()
})

test('a critic gate lists the rows, announces the miss, and keeps focus', async () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.node-status\[data-status="validating"\][\s\S]*?color:\s*#0E6B56/)
  assert.match(css, /\.node-status\[data-status="retrying"\][\s\S]*?background:\s*#FFFFFF/)
  assert.match(css, /\.node-status\[data-status="waiting for approval"\][\s\S]*?color:\s*#8A4B08/)
  assert.match(css, /\.node-status\[data-status="needs decision"\][\s\S]*?background:\s*#FFFFFF/)
  assert.equal(css.includes('.inspector[data-gate-wide="yes"]'), false)
  const gateRule = css.match(/\.node-status\[data-status="validating"\][\s\S]*?\}/)?.[0] ?? ''
  assert.equal(gateRule.includes('var(--accent)'), false)
  assert.equal(css.includes('checklist passed'), false)
  let onStatus: ((event: StatusEvent) => void) | null = null
  const executionId = '00000000-0000-4000-8000-0000000000f2'
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [criticType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async openRun() {
      return {
        snapshot: {},
        graphNodeStatuses: {},
        executions: [],
        records: [
          {
            seq: 1,
            kind: 'checklist-result',
            at: '2026-11-24T00:00:00.000Z',
            executionId,
            sha256s: ['ab'.repeat(32)],
            rows: [
              { itemId: 'item-1', result: 'missed', reason: 'too sharp' },
              { itemId: 'item-2', result: 'met', reason: null },
            ],
          },
        ],
      }
    },
  })
  await place('core.critic-text')
  await act(async () => {
    button('Save').click()
  })
  const node = graphNodes()[0]
  assert.ok(node)
  const nodeId = node.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  node.focus()
  const focused = document.activeElement
  assert.ok(onStatus)
  await act(async () => {
    onStatus?.(statusEvent(nodeId, 'validating', { executionId }))
    onStatus?.(statusEvent(nodeId, 'retrying', { executionId, delta: 'too sharp' }))
  })
  assert.equal(node.querySelector('.node-status')?.textContent, 'retrying')
  assert.equal(node.querySelector('.node-delta')?.textContent, 'too sharp')
  assert.equal(node.querySelector('.node-live')?.getAttribute('aria-live'), 'polite')
  assert.equal(node.querySelector('.node-live')?.textContent?.includes('too sharp'), true)
  assert.equal(document.activeElement, focused)
  assert.equal(document.body.textContent?.includes('checklist passed'), false)
  await act(async () => {
    onStatus?.(statusEvent(nodeId, 'validating', { executionId, delta: null }))
  })
  assert.equal(node.querySelector('.node-delta'), null)
  await act(async () => {
    onStatus?.(statusEvent(nodeId, 'needs decision', { executionId, delta: 'too sharp' }))
    for (let attempt = 0; document.querySelector('.checklist-item-id') === null && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const inspector = document.querySelector('.inspector')
  assert.equal(inspector?.getAttribute('data-gate'), 'yes')
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-item-id')].map((item) => item.textContent),
    ['item-1', 'item-2'],
  )
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-item-result')].map((item) => item.textContent),
    ['missed', 'met'],
  )
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-item-reason')].map((item) => item.textContent),
    ['too sharp', ''],
  )
  assert.equal(document.activeElement, focused)
  assert.equal(document.body.textContent?.includes('checklist passed'), false)
  await act(async () => {
    onStatus?.(statusEvent(nodeId, 'waiting for approval', { executionId, delta: null }))
    for (let attempt = 0; document.querySelector('.checklist-item-id') === null && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.inspector')?.getAttribute('data-gate'), 'yes')
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-item-id')].map((item) => item.textContent),
    ['item-1', 'item-2'],
  )
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-item-result')].map((item) => item.textContent),
    ['missed', 'met'],
  )
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-item-reason')].map((item) => item.textContent),
    ['too sharp', ''],
  )
  assert.equal(document.activeElement, focused)
  await view.cleanup()
})

test('needs decision offers the cluster without Accept, and reject returns to idle', async () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.decision-cluster[^{]*\{[^}]*border:\s*1px solid #8A4B08/s)
  assert.match(css, /\.decision-action[^{]*\{[^}]*min-width:\s*24px/s)
  assert.match(css, /\.decision-action[^{]*\{[^}]*min-height:\s*24px/s)
  assert.match(css, /\.decision-action[^{]*\{[^}]*background:\s*var\(--raised\)/s)
  assert.match(css, /\.decision-action[^{]*\{[^}]*border:\s*1px solid var\(--line\)/s)
  const actionRules = css.match(/[^{}]*\.decision-action[^{]*\{[^}]*\}/gs) ?? []
  assert.equal(actionRules.some((rule) => rule.includes('var(--accent)')), false)
  assert.equal(actionRules.some((rule) => rule.includes('#8A4B08') && rule.includes('background')), false)

  const sha256 = 'cd'.repeat(32)
  const decides: { executionId: string; sha256: string; action: string }[] = []
  const edits: { executionId: string; config: Record<string, unknown>; checklist?: { itemId: string; text: string }[] }[] = []
  const raises: { executionId: string; bound: number }[] = []
  let targetId = ''
  let criticId = ''
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType, criticType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async openRun() {
      const records = [
        {
          seq: 1,
          kind: 'node-finished' as const,
          at: '2026-11-24T00:00:00.000Z',
          executionId: targetId,
          sha256s: [sha256],
        },
        {
          seq: 2,
          kind: 'checklist-result' as const,
          at: '2026-11-24T00:00:01.000Z',
          executionId: criticId,
          sha256s: [sha256],
          rows: [{ itemId: 'item-1', result: 'missed' as const, reason: 'too sharp' }],
        },
        ...(decides.some((entry) => entry.action === 'reject')
          ? [
              {
                seq: 3,
                kind: 'gate-decision' as const,
                at: '2026-11-24T00:00:02.000Z',
                executionId: targetId,
                sha256s: [sha256],
                action: 'reject' as const,
              },
            ]
          : []),
      ]
      return {
        snapshot: {
          plan: {
            executions: [
              {
                id: targetId,
                graphNodeId: targetId,
                typeId: 'game.text',
                config: { kind: 'lore', instruction: 'Write' },
              },
              {
                id: criticId,
                graphNodeId: criticId,
                typeId: 'core.critic-text',
                config: {
                  checklist: [{ itemId: 'item-1', text: 'voice' }],
                  targetNodeId: targetId,
                  bound: 0,
                },
              },
            ],
          },
        },
        graphNodeStatuses: {},
        executions: [],
        records,
      }
    },
    async decide(_runId, input) {
      decides.push(input)
      return { runId: '00000000-0000-4000-8000-0000000000f1', executionId: input.executionId }
    },
    async editAndRerun(_runId, input) {
      edits.push(input)
      return { runId: '00000000-0000-4000-8000-0000000000f1', executionId: input.executionId }
    },
    async raiseTheBound(_runId, input) {
      raises.push(input)
      return { runId: '00000000-0000-4000-8000-0000000000f1', executionId: input.executionId }
    },
  })
  await place('game.text')
  await place('core.critic-text')
  const [targetNode, criticNode] = graphNodes()
  assert.ok(targetNode && criticNode)
  targetId = targetNode.getAttribute('data-id') ?? ''
  criticId = criticNode.getAttribute('data-id') ?? ''
  await act(async () => {
    criticNode.click()
  })
  await act(async () => {
    setControlValue(targetField(), targetId)
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Start').click()
  })
  assert.ok(onStatus)
  await act(async () => {
    onStatus?.(statusEvent(targetId, 'completed', { executionId: targetId, artifacts: [artifactFor('draft')] }))
    onStatus?.(statusEvent(criticId, 'needs decision', { executionId: criticId, delta: 'too sharp' }))
    criticNode.click()
    for (let attempt = 0; document.querySelector('.decision-cluster') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.inspector')?.getAttribute('data-gate'), 'yes')
  const labels = [...document.querySelectorAll('.decision-action')].map((item) => item.textContent)
  assert.deepEqual(labels, ['Reject', 'Edit and rerun', 'Raise the bound'])
  assert.equal([...document.querySelectorAll('button')].some((item) => item.textContent === 'Accept'), false)
  await act(async () => {
    button('Edit and rerun').click()
    for (let attempt = 0; edits.length === 0 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(edits, [
    {
      executionId: targetId,
      config: { kind: 'lore', instruction: 'Write' },
      checklist: [{ itemId: 'item-1', text: 'voice' }],
    },
  ])
  await act(async () => {
    onStatus?.(statusEvent(criticId, 'retrying', { executionId: criticId }))
  })
  await act(async () => {
    onStatus?.(statusEvent(criticId, 'needs decision', { executionId: criticId, delta: 'too sharp' }))
    for (let attempt = 0; document.querySelector('.decision-cluster') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  await act(async () => {
    button('Raise the bound').click()
    for (let attempt = 0; raises.length === 0 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(raises, [{ executionId: criticId, bound: 0 }])
  await act(async () => {
    onStatus?.(statusEvent(criticId, 'retrying', { executionId: criticId }))
  })
  await act(async () => {
    onStatus?.(statusEvent(criticId, 'needs decision', { executionId: criticId, delta: 'too sharp' }))
    for (let attempt = 0; document.querySelector('.decision-cluster') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const reject = button('Reject')
  assert.equal(reject.className, 'decision-action')
  assert.equal(reject.tabIndex >= 0, true)
  reject.focus()
  assert.equal(document.activeElement, reject)
  await act(async () => {
    reject.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    for (let attempt = 0; decides.length === 0 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(decides, [{ executionId: targetId, sha256, action: 'reject' }])
  assert.equal(document.body.textContent?.includes('Returned to idle.'), true)
  await act(async () => {
    onStatus?.(statusEvent(targetId, 'idle', { executionId: targetId }))
    onStatus?.(statusEvent(criticId, 'idle', { executionId: criticId }))
    for (let attempt = 0; document.querySelector('[aria-label="Edit after reject"]') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.inspector')?.getAttribute('data-gate'), 'no')
  const idleCluster = document.querySelector('[aria-label="Edit after reject"]')
  assert.ok(idleCluster)
  assert.deepEqual(
    [...idleCluster.querySelectorAll('button')].map((item) => item.textContent),
    ['Edit and rerun'],
  )
  assert.equal([...document.querySelectorAll('button')].some((item) => item.textContent === 'Accept'), false)
  assert.equal([...document.querySelectorAll('button')].some((item) => item.textContent === 'Raise the bound'), false)
  const idleNotice = [...document.querySelectorAll('.notice')].find(
    (item) => item.textContent === 'Returned to idle.',
  )
  assert.ok(idleNotice)
  assert.equal(idleNotice.getAttribute('aria-live'), 'polite')
  assert.notEqual(document.activeElement, idleNotice)
  await act(async () => {
    const idleEdit = button('Edit and rerun')
    idleEdit.focus()
    idleEdit.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    for (let attempt = 0; edits.length < 2 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(edits[1], {
    executionId: targetId,
    config: { kind: 'lore', instruction: 'Write' },
    checklist: [{ itemId: 'item-1', text: 'voice' }],
  })
  await view.cleanup()
})

test('waiting for approval offers Accept and Reject with accent Accept chrome', async () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.decision-accept[^{]*\{[^}]*background:\s*var\(--accent\)/s)
  assert.match(css, /\.decision-accept[^{]*\{[^}]*color:\s*var\(--accent-foreground\)/s)
  assert.match(css, /\.decision-accept[^{]*\{[^}]*padding:\s*8px/s)
  assert.match(css, /\.decision-accept[^{]*\{[^}]*border-radius:\s*4px/s)
  assert.match(css, /\.decision-accept[^{]*\{[^}]*font-size:\s*14px/s)
  assert.match(css, /\.decision-accept[^{]*\{[^}]*font-weight:\s*600/s)
  assert.match(css, /\.decision-accept[^{]*\{[^}]*min-width:\s*24px/s)
  assert.match(css, /\.decision-accept[^{]*\{[^}]*min-height:\s*24px/s)
  assert.match(css, /\.decision-cluster[^{]*\{[^}]*border:\s*1px solid #8A4B08/s)

  const sha256 = 'ab'.repeat(32)
  const decides: { executionId: string; sha256: string; action: string }[] = []
  const edits: { executionId: string; config: Record<string, unknown>; checklist?: { itemId: string; text: string }[] }[] = []
  let targetId = ''
  let criticId = ''
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType, criticType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async openRun() {
      const records = [
        {
          seq: 1,
          kind: 'node-finished' as const,
          at: '2026-11-24T00:00:00.000Z',
          executionId: targetId,
          sha256s: [sha256],
        },
        {
          seq: 2,
          kind: 'checklist-result' as const,
          at: '2026-11-24T00:00:01.000Z',
          executionId: criticId,
          sha256s: [sha256],
          rows: [{ itemId: 'item-1', result: 'met' as const, reason: null }],
        },
        ...(decides.some((entry) => entry.action === 'accept')
          ? [
              {
                seq: 3,
                kind: 'gate-decision' as const,
                at: '2026-11-24T00:00:02.000Z',
                executionId: targetId,
                sha256s: [sha256],
                action: 'accept' as const,
              },
            ]
          : []),
        ...(decides.some((entry) => entry.action === 'reject')
          ? [
              {
                seq: 4,
                kind: 'gate-decision' as const,
                at: '2026-11-24T00:00:03.000Z',
                executionId: targetId,
                sha256s: [sha256],
                action: 'reject' as const,
              },
            ]
          : []),
      ]
      return {
        snapshot: {
          plan: {
            executions: [
              {
                id: targetId,
                graphNodeId: targetId,
                typeId: 'game.text',
                config: { kind: 'lore', instruction: 'Write' },
              },
              {
                id: criticId,
                graphNodeId: criticId,
                typeId: 'core.critic-text',
                config: {
                  checklist: [{ itemId: 'item-1', text: 'voice' }],
                  targetNodeId: targetId,
                  bound: 0,
                },
              },
            ],
          },
        },
        graphNodeStatuses: {},
        executions: [],
        records,
      }
    },
    async decide(_runId, input) {
      decides.push(input)
      return { runId: '00000000-0000-4000-8000-0000000000f1', executionId: input.executionId }
    },
    async editAndRerun(_runId, input) {
      edits.push(input)
      return { runId: '00000000-0000-4000-8000-0000000000f1', executionId: input.executionId }
    },
  })
  await place('game.text')
  await place('core.critic-text')
  const [targetNode, criticNode] = graphNodes()
  assert.ok(targetNode && criticNode)
  targetId = targetNode.getAttribute('data-id') ?? ''
  criticId = criticNode.getAttribute('data-id') ?? ''
  await act(async () => {
    criticNode.click()
  })
  await act(async () => {
    setControlValue(targetField(), targetId)
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Start').click()
  })
  assert.ok(onStatus)
  await act(async () => {
    onStatus?.(statusEvent(targetId, 'completed', { executionId: targetId, artifacts: [artifactFor('draft')] }))
    onStatus?.(statusEvent(criticId, 'waiting for approval', { executionId: criticId, delta: null }))
    criticNode.click()
    for (let attempt = 0; document.querySelector('[aria-label="Waiting for approval"]') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.inspector')?.getAttribute('data-gate'), 'yes')
  assert.equal(document.querySelector('.checklist-item-result')?.textContent, 'met')
  const approval = document.querySelector('[aria-label="Waiting for approval"]')
  assert.ok(approval)
  const labels = [...approval.querySelectorAll('button')].map((item) => item.textContent)
  assert.deepEqual(labels, ['Accept', 'Reject'])
  assert.equal(document.querySelector('[aria-label="Needs decision"]'), null)
  const accept = button('Accept')
  assert.equal(accept.className, 'decision-accept')
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().replace(/\s/g, '')
  const accentForeground = getComputedStyle(document.documentElement).getPropertyValue('--accent-foreground').trim().replace(/\s/g, '')
  const computed = getComputedStyle(accept)
  const background = computed.backgroundColor.replace(/\s/g, '')
  const foreground = computed.color.replace(/\s/g, '')
  assert.equal(background === 'rgb(14,107,86)' || background.toLowerCase() === accent.toLowerCase(), true)
  assert.equal(foreground === 'rgb(255,255,255)' || foreground.toLowerCase() === accentForeground.toLowerCase(), true)
  style.remove()
  assert.equal(button('Reject').className, 'decision-action')
  accept.focus()
  assert.equal(document.activeElement, accept)
  await act(async () => {
    accept.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    for (let attempt = 0; decides.length === 0 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(decides, [{ executionId: targetId, sha256, action: 'accept' }])
  const reject = button('Reject')
  reject.focus()
  assert.equal(document.activeElement, reject)
  await act(async () => {
    reject.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    for (let attempt = 0; decides.length < 2 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(decides[1], { executionId: targetId, sha256, action: 'reject' })
  const idleNotice = [...document.querySelectorAll('.notice')].find(
    (item) => item.textContent === 'Returned to idle.',
  )
  assert.ok(idleNotice)
  assert.equal(idleNotice.getAttribute('aria-live'), 'polite')
  assert.notEqual(document.activeElement, idleNotice)
  await act(async () => {
    onStatus?.(statusEvent(targetId, 'idle', { executionId: targetId }))
    onStatus?.(statusEvent(criticId, 'idle', { executionId: criticId }))
    for (let attempt = 0; document.querySelector('[aria-label="Edit after reject"]') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.inspector')?.getAttribute('data-gate'), 'no')
  assert.equal(document.querySelector('[aria-label="Waiting for approval"]'), null)
  assert.ok(document.querySelector('[aria-label="Edit after reject"]'))
  await act(async () => {
    const idleEdit = button('Edit and rerun')
    idleEdit.focus()
    idleEdit.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    for (let attempt = 0; edits.length === 0 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(edits, [
    {
      executionId: targetId,
      config: { kind: 'lore', instruction: 'Write' },
      checklist: [{ itemId: 'item-1', text: 'voice' }],
    },
  ])
  await view.cleanup()
})

test('cached status shows ink chrome, notice, and hosted cost 0', async () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.node-status\[data-status="cached"\][\s\S]*?color:\s*#1B1E23/)
  assert.match(css, /\.execution-status\[data-status="cached"\][\s\S]*?color:\s*#1B1E23/)
  const cachedRule = css.match(/\.node-status\[data-status="cached"\][\s\S]*?\}/)?.[0] ?? ''
  assert.equal(cachedRule.includes('var(--accent)'), false)
  assert.equal(cachedRule.includes('#8A4B08'), false)
  assert.match(css, /\.node-tokens,\s*\.node-artifact\s*\{[^}]*IBM Plex Mono/s)
  assert.match(css, /\.node-tokens,\s*\.node-artifact\s*\{[^}]*font-size:\s*13px/s)
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
  })
  await place('game.text')
  await act(async () => {
    button('Save').click()
  })
  const node = graphNodes()[0]
  assert.ok(node)
  const parentId = node.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  assert.ok(onStatus)
  const artifact = {
    sha256: 'a'.repeat(64),
    mediaType: textMediaType as 'text/plain; charset=utf-8',
    byteLength: 4,
    meta: { kind: 'lore' as const, canonChecked: 'no' as const },
  }
  await act(async () => {
    onStatus?.(
      statusEvent(parentId, 'cached', {
        delta: 'Cached. No model call.',
        artifacts: [artifact],
      }),
    )
  })
  assert.equal(node.querySelector('.node-status')?.textContent, 'cached')
  assert.equal(node.querySelector('.node-status')?.getAttribute('data-status'), 'cached')
  assert.equal(node.querySelector('.node-delta')?.textContent, 'Cached. No model call.')
  assert.equal(node.querySelector('.node-tokens')?.textContent, 'Hosted cost 0.')
  await view.cleanup()
})

test('Accept uses sha256 from cache-hit when openRun has no node-finished', async () => {
  const sha256 = 'cd'.repeat(32)
  const decides: { executionId: string; sha256: string; action: string }[] = []
  let targetId = ''
  let criticId = ''
  let onStatus: ((event: StatusEvent) => void) | null = null
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType, criticType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async openRun() {
      return {
        snapshot: {
          plan: {
            executions: [
              {
                id: targetId,
                graphNodeId: targetId,
                typeId: 'game.text',
                config: { kind: 'lore', instruction: 'Write' },
              },
              {
                id: criticId,
                graphNodeId: criticId,
                typeId: 'core.critic-text',
                config: {
                  checklist: [{ itemId: 'item-1', text: 'voice' }],
                  targetNodeId: targetId,
                  bound: 0,
                },
              },
            ],
          },
        },
        graphNodeStatuses: {},
        executions: [],
        records: [
          {
            seq: 1,
            kind: 'cache-hit' as const,
            at: '2026-11-24T00:00:00.000Z',
            executionId: targetId,
            sha256s: [sha256],
            amount: '0',
            currency: null,
          },
          {
            seq: 2,
            kind: 'checklist-result' as const,
            at: '2026-11-24T00:00:01.000Z',
            executionId: criticId,
            sha256s: [sha256],
            rows: [{ itemId: 'item-1', result: 'met' as const, reason: null }],
          },
          {
            seq: 3,
            kind: 'cache-hit' as const,
            at: '2026-11-24T00:00:02.000Z',
            executionId: criticId,
            sha256s: [sha256],
            amount: '0',
            currency: null,
          },
        ],
      }
    },
    async decide(_runId, input) {
      decides.push(input)
      return { runId: '00000000-0000-4000-8000-0000000000f1', executionId: input.executionId }
    },
  })
  await place('game.text')
  await place('core.critic-text')
  const [targetNode, criticNode] = graphNodes()
  assert.ok(targetNode && criticNode)
  targetId = targetNode.getAttribute('data-id') ?? ''
  criticId = criticNode.getAttribute('data-id') ?? ''
  await act(async () => {
    criticNode.click()
  })
  await act(async () => {
    setControlValue(targetField(), targetId)
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Start').click()
  })
  assert.ok(onStatus)
  await act(async () => {
    onStatus?.(statusEvent(targetId, 'cached', { executionId: targetId, artifacts: [artifactFor('draft')] }))
    onStatus?.(statusEvent(criticId, 'waiting for approval', { executionId: criticId, delta: null }))
    criticNode.click()
    for (let attempt = 0; document.querySelector('[aria-label="Waiting for approval"]') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const accept = button('Accept')
  await act(async () => {
    accept.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    for (let attempt = 0; decides.length === 0 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(decides, [{ executionId: targetId, sha256, action: 'accept' }])
  await view.cleanup()
})

function exportOpenRun(sha256: string, targetId: string, action: 'accept' | 'reject' = 'accept') {
  return {
    snapshot: {
      plan: {
        executions: [
          {
            id: targetId,
            graphNodeId: targetId,
            typeId: 'game.text',
            config: { kind: 'lore', instruction: 'Write' },
            meta: {},
          },
        ],
        edges: [],
      },
    },
    graphNodeStatuses: {},
    executions: [],
    records: [
      {
        seq: 1,
        kind: 'node-finished' as const,
        at: '2026-11-24T00:00:00.000Z',
        executionId: targetId,
        sha256s: [sha256],
      },
      {
        seq: 2,
        kind: 'gate-decision' as const,
        at: '2026-11-24T00:00:01.000Z',
        executionId: targetId,
        sha256s: [sha256],
        action,
      },
    ],
  }
}

test('export dialog chrome is raised, padded, and not accent', () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.export-dialog[^{]*\{[^}]*padding:\s*24px/s)
  assert.match(css, /\.export-dialog[^{]*\{[^}]*border-radius:\s*6px/s)
  assert.match(css, /\.export-dialog[^{]*\{[^}]*background:\s*var\(--raised\)/s)
  assert.match(css, /\.export-dialog[^{]*\{[^}]*border:\s*1px solid var\(--line\)/s)
  assert.match(css, /\.export-dialog[^{]*\{[^}]*box-shadow:\s*none/s)
  assert.equal(css.includes('.export-open') && css.match(/\.export-open[^{]*\{[^}]*background:\s*var\(--accent\)/s), null)
  assert.match(css, /\.export-confirm[^{]*\{[^}]*background:\s*var\(--raised\)/s)
  assert.match(css, /\.export-confirm[^{]*\{[^}]*color:\s*var\(--ink\)/s)
})

test('export does not open without an acceptance', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const targetId = '00000000-0000-4000-8000-0000000000f2'
  const sha256 = 'de'.repeat(32)
  let exports = 0
  const view = await render({
    ...quietClient(),
    async startRun() {
      return { runId }
    },
    subscribeRun() {
      return () => {}
    },
    async openRun() {
      return exportOpenRun(sha256, targetId, 'reject')
    },
    async exportRun() {
      exports += 1
      return { runId }
    },
  })
  await act(async () => {
    button('Start').click()
    button('Export').click()
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.export-dialog'), null)
  assert.equal(exports, 0)
  await view.cleanup()
})

test('export closes the dialog on success', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f7'
  const targetId = '00000000-0000-4000-8000-0000000000f8'
  const sha256 = 'f1'.repeat(32)
  const view = await render({
    ...quietClient(),
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun() {
      return () => {}
    },
    async openRun() {
      return exportOpenRun(sha256, targetId, 'accept')
    },
    async exportRun() {
      return { runId }
    },
  })
  await act(async () => {
    button('Save').click()
  })
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const id = document.querySelector('.canvas')?.getAttribute('data-document-id') ?? ''
    if (id !== '') break
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  await act(async () => {
    button('Start').click()
    for (let attempt = 0; attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    button('Export').click()
    for (let attempt = 0; document.querySelector('.export-dialog') === null && attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const field = document.querySelector<HTMLInputElement>('.export-path')
  assert.ok(field)
  assert.equal(field.placeholder, 'Folder on this machine')
  await act(async () => {
    setInputValue(field, 'C:\\pack\\out')
    button('Confirm').click()
    for (let attempt = 0; document.querySelector('.export-dialog') !== null && attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.export-dialog'), null)
  await view.cleanup()
})

test('export confirm runs from Enter on the path field', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f9'
  const targetId = '00000000-0000-4000-8000-0000000000fa'
  const sha256 = 'f2'.repeat(32)
  let exportCalls = 0
  const view = await render({
    ...quietClient(),
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun() {
      return () => {}
    },
    async openRun() {
      return exportOpenRun(sha256, targetId, 'accept')
    },
    async exportRun(_runId, input) {
      exportCalls += 1
      assert.equal(input.directory, 'C:\\pack\\enter')
      return { runId }
    },
  })
  await act(async () => {
    button('Save').click()
  })
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const id = document.querySelector('.canvas')?.getAttribute('data-document-id') ?? ''
    if (id !== '') break
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  await act(async () => {
    button('Start').click()
    for (let attempt = 0; attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    button('Export').click()
    for (let attempt = 0; document.querySelector('.export-dialog') === null && attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const field = document.querySelector<HTMLInputElement>('.export-path')
  assert.ok(field)
  await act(async () => {
    setInputValue(field, 'C:\\pack\\enter')
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    for (let attempt = 0; exportCalls === 0 && attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(exportCalls, 1)
  await view.cleanup()
})

test('export shows failure copy for an empty directory', async () => {
  const runId = '00000000-0000-4000-8000-0000000000fb'
  const targetId = '00000000-0000-4000-8000-0000000000fc'
  const sha256 = 'f3'.repeat(32)
  let exportCalls = 0
  const view = await render({
    ...quietClient(),
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun() {
      return () => {}
    },
    async openRun() {
      return exportOpenRun(sha256, targetId, 'accept')
    },
    async exportRun() {
      exportCalls += 1
      return { runId }
    },
  })
  await act(async () => {
    button('Save').click()
  })
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const id = document.querySelector('.canvas')?.getAttribute('data-document-id') ?? ''
    if (id !== '') break
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  await act(async () => {
    button('Start').click()
    for (let attempt = 0; attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    button('Export').click()
    for (let attempt = 0; document.querySelector('.export-dialog') === null && attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.ok(document.querySelector('.export-dialog'))
  await act(async () => {
    button('Confirm').click()
    for (let attempt = 0; document.querySelector('.export-failure') === null && attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(exportCalls, 0)
  assert.equal(document.querySelector('.export-failure')?.textContent, 'Nothing was copied.')
  assert.equal(document.querySelector('.export-dialog') !== null, true)
  await view.cleanup()
})

test('export focuses, Esc returns focus, and export-failed keeps the dialog open', async () => {
  const runId = '00000000-0000-4000-8000-0000000000f5'
  const targetId = '00000000-0000-4000-8000-0000000000f6'
  const sha256 = 'ff'.repeat(32)
  const view = await render({
    ...quietClient(),
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun() {
      return () => {}
    },
    async openRun() {
      return exportOpenRun(sha256, targetId, 'accept')
    },
    async exportRun() {
      throw new GraphRequestError(errorCodes.exportFailed, 'Nothing was copied.')
    },
  })
  await act(async () => {
    button('Save').click()
  })
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const id = document.querySelector('.canvas')?.getAttribute('data-document-id') ?? ''
    if (id !== '') break
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  assert.notEqual(document.querySelector('.canvas')?.getAttribute('data-document-id') ?? '', '')
  await act(async () => {
    button('Start').click()
    for (let attempt = 0; attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    button('Export').click()
    for (let attempt = 0; document.querySelector('.export-dialog') === null && attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const panel = document.querySelector<HTMLElement>('.export-dialog')
  assert.ok(panel)
  const field = panel.querySelector<HTMLInputElement>('.export-path')
  assert.ok(field)
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.equal(document.activeElement, field)
  await act(async () => {
    panel.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  })
  assert.equal(document.querySelector('.export-dialog'), null)
  assert.equal(document.activeElement, button('Export'))
  await act(async () => {
    button('Export').click()
    for (let attempt = 0; document.querySelector('.export-dialog') === null && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const fieldAgain = document.querySelector<HTMLInputElement>('.export-path')
  assert.ok(fieldAgain)
  await act(async () => {
    setInputValue(fieldAgain, 'C:\\tmp\\pack')
  })
  await act(async () => {
    button('Confirm').click()
    for (let attempt = 0; document.querySelector('.export-failure') === null && attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.export-failure')?.textContent, 'Nothing was copied.')
  assert.equal(document.querySelector('.export-dialog') !== null, true)
  await view.cleanup()
})

test('Prior runs stays inert without a saved graph id', async () => {
  let listed = false
  const view = await render({
    async save() {
      throw new Error('save should not run')
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
    async listRuns() {
      listed = true
      return []
    },
  })
  const control = button('Prior runs')
  assert.equal(control.disabled, true)
  assert.equal(control.classList.contains('prior-runs-open'), true)
  await act(async () => {
    control.click()
  })
  assert.equal(listed, false)
  assert.equal(document.querySelector('.prior-runs-panel'), null)
  await view.cleanup()
})

test('Prior runs withholds until ready, shows empty and failed copies, and focuses Esc Enter', async () => {
  const runId = 'a1b2c3d4-0000-4000-8000-0000000000f1'
  const at = '2026-11-24T18:01:02.000Z'
  let resolveList: (runs: { id: string; at: string; routes: string; hostedCost: string }[]) => void = () => {}
  let subscribed = false
  let openedRun = false
  const view = await render({
    async save() {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: [], edges: [] }
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
    listRuns: () =>
      new Promise((resolve) => {
        resolveList = resolve
      }),
    async openRun() {
      openedRun = true
      return {
        snapshot: {},
        graphNodeStatuses: {},
        executions: [],
        records: [
          {
            seq: 1,
            kind: 'pin',
            at,
            executionId: null,
            sha256s: [],
            bibleVersionId: null,
            exemplarSha256s: [],
          },
          {
            seq: 2,
            kind: 'model-call',
            at,
            executionId: nodeId,
            sha256s: ['cd'.repeat(32)],
            tier: 'text',
            mode: 'openrouter',
            amount: '1.25',
          },
        ],
      }
    },
    subscribeRun() {
      subscribed = true
      return () => {}
    },
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Prior runs').click()
  })
  assert.equal(
    document.querySelector('.prior-runs-panel')?.getAttribute('data-list-phase'),
    'loading',
  )
  assert.equal(text().includes('No prior Runs.'), false)
  assert.equal(text().includes("Couldn't read the list."), false)
  await act(async () => {
    resolveList([])
  })
  assert.match(text(), /No prior Runs\./)
  await act(async () => {
    document.querySelector<HTMLElement>('.prior-runs-panel')?.dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
  })
  assert.equal(document.activeElement, button('Prior runs'))
  await view.cleanup()

  const failed = await render({
    async save() {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: [], edges: [] }
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
    async listRuns() {
      throw new Error('disk')
    },
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Prior runs').click()
  })
  assert.match(text(), /Couldn't read the list\./)
  assert.equal(text().includes('No prior Runs.'), false)
  await failed.cleanup()

  let resolveReady: (runs: { id: string; at: string; routes: string; hostedCost: string }[]) => void = () => {}
  const bibleId = 'd4e5f607-0000-4000-8000-0000000000b1'
  const exemplarSha = 'ef'.repeat(32)
  const ready = await render({
    async save() {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: [], edges: [] }
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
    async listBibleVersions() {
      return [{ id: bibleId, label: 'Lore', sha256: 'aa'.repeat(32) }]
    },
    listRuns: () =>
      new Promise((resolve) => {
        resolveReady = resolve
      }),
    async openRun() {
      openedRun = true
      return {
        snapshot: {},
        graphNodeStatuses: {},
        executions: [],
        records: [
          {
            seq: 1,
            kind: 'pin',
            at,
            executionId: null,
            sha256s: [exemplarSha],
            bibleVersionId: bibleId,
            exemplarSha256s: [exemplarSha],
          },
          {
            seq: 2,
            kind: 'model-call',
            at,
            executionId: nodeId,
            sha256s: ['cd'.repeat(32)],
            tier: 'text',
            mode: 'openrouter',
            amount: '1.25',
          },
          {
            seq: 3,
            kind: 'cache-hit',
            at,
            executionId: nodeId,
            sha256s: ['cd'.repeat(32)],
            amount: '0',
          },
        ],
      }
    },
    subscribeRun() {
      subscribed = true
      return () => {}
    },
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Prior runs').click()
  })
  await act(async () => {
    resolveReady([
      {
        id: runId,
        at,
        routes: 'text openrouter · image local · vision openrouter',
        hostedCost: '1.75',
      },
    ])
  })
  const row = document.querySelector<HTMLButtonElement>('[data-prior-run-row]')
  assert.ok(row)
  assert.equal(document.activeElement, row)
  assert.match(row.textContent ?? '', /a1b2c3d4 2026-11-24T18:01:02\.000Z/)
  assert.match(row.textContent ?? '', /text openrouter · image local · vision openrouter/)
  assert.match(row.textContent ?? '', /1\.75/)
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.prior-run-row\s*\{[^}]*padding:\s*12px/s)
  assert.match(css, /\.prior-run-row\s*\{[^}]*border-radius:\s*2px/s)
  assert.match(css, /\.run-record\s*\{[^}]*padding:\s*16px/s)
  assert.match(css, /\.artifact-delete\s*\{/)
  assert.equal(button('Prior runs').className.includes('start'), false)
  await act(async () => {
    row.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  assert.equal(openedRun, true)
  assert.equal(subscribed, false)
  const sheet = document.querySelector('.run-record')
  assert.ok(sheet)
  const sheetText = sheet.textContent ?? ''
  assert.match(sheetText, new RegExp(`Bible Lore ${bibleId}`))
  assert.match(sheetText, new RegExp(`style exemplar ${exemplarSha}`))
  assert.match(sheetText, /Hosted cost 1\.25\./)
  assert.match(sheetText, /Hosted cost 0\./)
  assert.equal(sheet.querySelectorAll('.run-record-artifact').length, 2)
  await act(async () => {
    document.querySelector<HTMLElement>('.run-record')?.dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
  })
  assert.equal(document.querySelector('.run-record'), null)
  await ready.cleanup()
})

test('Prior run sheet opens an artifact in the inspector and refuses a bad read', async () => {
  const bytes = new TextEncoder().encode('Draft')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const at = '2026-11-24T18:01:02.000Z'
  const runId = 'a1b2c3d4-0000-4000-8000-000000000015'
  const executionId = 'b2c3d4e5-0000-4000-8000-000000000016'
  const nodeId = 'c3d4e5f6-0000-4000-8000-000000000017'
  let readCalls = 0
  const view = await render({
    async save() {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: [], edges: [] }
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
    async listRuns() {
      return [{ id: runId, at, routes: 'text openrouter', hostedCost: '0' }]
    },
    async openRun() {
      return {
        snapshot: {},
        graphNodeStatuses: { [nodeId]: 'completed' },
        executions: [{ id: executionId, graphNodeId: nodeId, status: 'completed' }],
        records: [
          {
            seq: 1,
            kind: 'pin',
            at,
            executionId: null,
            sha256s: [],
            bibleVersionId: null,
            exemplarSha256s: [],
          },
          {
            seq: 2,
            kind: 'node-finished',
            at,
            executionId,
            sha256s: [sha256],
          },
        ],
      }
    },
    async readBlob() {
      readCalls += 1
      if (readCalls === 1) return bytes
      throw new Error('missing')
    },
    subscribeRun() {
      throw new Error('subscribeRun should not run')
    },
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Prior runs').click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-prior-run-row]')?.click()
  })
  assert.equal(document.querySelector('.run-record') !== null, true)
  await act(async () => {
    document.querySelector<HTMLButtonElement>('.run-record-artifact')?.click()
    for (let attempt = 0; document.querySelector('.artifact-text') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.artifact-text')?.textContent, 'Draft')
  await act(async () => {
    document.querySelector<HTMLButtonElement>('.run-record-artifact')?.click()
    for (
      let attempt = 0;
      document.querySelector('.artifact-read') === null && attempt < 40;
      attempt += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.match(document.querySelector('.artifact-read')?.textContent ?? '', /Checksum did not match\./)
  assert.equal(document.querySelector('.artifact-text'), null)
  await view.cleanup()
})

test('inspector Delete removes the open artifact without a confirm dialog', async () => {
  const bytes = new TextEncoder().encode('Draft')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  let deleted: string | null = null
  const view = await render({
    async save() {
      return {
        schemaVersion: 1,
        id: savedId,
        name: 'Untitled',
        nodes: [
          {
            id: nodeId,
            typeId: 'game.text',
            position: { x: 0, y: 0 },
            config: { kind: 'lore', instruction: 'Write' },
          },
        ],
        edges: [],
      }
    },
    async list() {
      return []
    },
    async open() {
      throw new Error('open should not run')
    },
    async nodeTypes() {
      return [
        {
          typeId: 'game.text',
          configSchema: {
            $schema: schemaDialect,
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['lore'], title: 'Kind' },
              instruction: { type: 'string', title: 'Instruction' },
            },
          },
          ports: [{ id: 'out', direction: 'out', mediaType: 'text', required: true }],
          targetMediaType: null,
        },
      ]
    },
    async readBlob() {
      return bytes
    },
    async deleteArtifact(hash) {
      deleted = hash
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f1' }
    },
    subscribeRun(_runId, onStatus) {
      void Promise.resolve().then(() => {
        onStatus({
          runId: '00000000-0000-4000-8000-0000000000f1',
          executionId: nodeId,
          graphNodeId: nodeId,
          status: 'completed',
          delta: null,
          artifacts: [
            {
              sha256,
              mediaType: textMediaType,
              byteLength: bytes.length,
              meta: { kind: 'lore', canonChecked: 'no' },
            },
          ],
          tokenIn: 1,
          tokenOut: 1,
        })
      })
      return () => {}
    },
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Start').click()
    for (let attempt = 0; document.querySelector('.node-artifact') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('.node-artifact')?.click()
    for (let attempt = 0; document.querySelector('.artifact-text') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector('.artifact-text')?.textContent, 'Draft')
  assert.equal(document.querySelector('.artifact-delete') !== null, true)
  await act(async () => {
    button('Delete').click()
  })
  assert.equal(deleted, sha256)
  assert.equal(document.querySelector('.artifact-text'), null)
  await view.cleanup()
})

test('workbench shell locks viewport scroll and node-type chips populate the input', async () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /html,\s*body,\s*#root\s*\{[^}]*height:\s*100%[^}]*overflow:\s*hidden/s)
  assert.match(css, /\.shell\s*\{[^}]*display:\s*grid[^}]*grid-template-rows:\s*48px minmax\(0,\s*1fr\)[^}]*height:\s*100dvh[^}]*overflow:\s*hidden/s)
  assert.match(css, /\.main\s*\{[^}]*grid-template-columns:\s*320px minmax\(0,\s*1fr\) 400px/s)
  assert.match(css, /\.sidebar\s*\{[^}]*overflow-y:\s*auto[^}]*min-height:\s*0/s)
  assert.match(css, /\.inspector-body\s*\{[^}]*overflow-y:\s*auto[^}]*min-height:\s*0/s)
  assert.match(css, /\.bible-text\s*\{[^}]*min-height:\s*220px/s)
  assert.match(css, /textarea\.field-control\.inspector-instruction\s*\{[^}]*min-height:\s*180px/s)
  assert.match(css, /textarea\.field-control\s*\{[^}]*resize:\s*none/s)

  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [listedType]
    },
  })
  const chip = document.querySelector<HTMLElement>('.node-type-ids li')
  assert.ok(chip)
  await act(async () => {
    chip.click()
  })
  const field = document.querySelector<HTMLInputElement>('.node-type-field')
  assert.equal(field?.value, 'fixture.sample')

  await act(async () => {
    button('Graphs').click()
  })
  assert.ok(document.querySelector('.graphs-panel'))
  await act(async () => {
    button('Graphs').click()
  })
  assert.equal(document.querySelector('.graphs-panel'), null)

  await act(async () => {
    button('Graphs').click()
  })
  assert.ok(document.querySelector('.graphs-panel'))
  await act(async () => {
    document.querySelector<HTMLButtonElement>('.graphs-panel .panel-close')?.click()
  })
  assert.equal(document.querySelector('.graphs-panel'), null)

  await act(async () => {
    button('Tier routes').click()
  })
  assert.ok(document.querySelector('.tier-routes-panel'))
  await act(async () => {
    button('Tier routes').click()
  })
  assert.equal(document.querySelector('.tier-routes-panel'), null)

  await act(async () => {
    button('Tier routes').click()
  })
  assert.ok(document.querySelector('.tier-routes-panel'))
  await act(async () => {
    document.querySelector<HTMLButtonElement>('.tier-routes-panel .panel-close')?.click()
  })
  assert.equal(document.querySelector('.tier-routes-panel'), null)

  // Opening Tier routes closes an open Graphs popover (mutual exclusion)
  await act(async () => {
    button('Graphs').click()
  })
  assert.ok(document.querySelector('.graphs-panel'))
  await act(async () => {
    button('Tier routes').click()
  })
  assert.equal(document.querySelector('.graphs-panel'), null)
  assert.ok(document.querySelector('.tier-routes-panel'))
  assert.ok(document.querySelector('.modal-backdrop'))
  await act(async () => {
    document.querySelector<HTMLButtonElement>('.tier-routes-panel .panel-close')?.click()
  })
  assert.equal(document.querySelector('.tier-routes-panel'), null)

  await view.cleanup()
})

test('selecting a saved World Bible version populates label and text fields', async () => {
  const content = 'No portals in the north.'
  const view = await render({
    ...quietClient(),
    async listBibleVersions() {
      return [{ id: bibleId, label: 'Tuts', sha256: textSha }]
    },
    async readBlob(sha256) {
      assert.equal(sha256, textSha)
      return new TextEncoder().encode(content)
    },
  })
  await act(async () => {
    setControlValue(bibleSelect(), bibleId)
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const label = document.querySelector<HTMLInputElement>('.bible-label-field')
  const versionText = document.querySelector<HTMLTextAreaElement>('.bible-text')
  assert.equal(label?.value, 'Tuts')
  assert.equal(versionText?.value, content)

  await act(async () => {
    setControlValue(bibleSelect(), '')
  })
  assert.equal(label?.value, '')
  assert.equal(versionText?.value, '')

  await view.cleanup()
})

test('deleting a World Bible version removes it from the list and clears fields', async () => {
  let versions: BibleVersion[] = [{ id: bibleId, label: 'Tuts', sha256: textSha }]
  let deletedId: string | null = null
  const view = await render({
    ...quietClient(),
    async listBibleVersions() {
      return versions
    },
    async readBlob() {
      return new TextEncoder().encode('Lore text')
    },
    async deleteBibleVersion(id) {
      deletedId = id
      versions = versions.filter((item) => item.id !== id)
    },
  })

  assert.equal(document.querySelector('.bible-delete'), null)
  await act(async () => {
    setControlValue(bibleSelect(), bibleId)
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const delBtn = document.querySelector<HTMLButtonElement>('.bible-delete')
  assert.ok(delBtn)
  await act(async () => {
    delBtn.click()
  })
  assert.equal(deletedId, bibleId)
  assert.equal(bibleSelect().value, '')
  assert.deepEqual([...bibleSelect().options].map((o) => o.text), ['None'])
  assert.equal(document.querySelector<HTMLInputElement>('.bible-label-field')?.value, '')
  assert.equal(document.querySelector<HTMLTextAreaElement>('.bible-text')?.value, '')
  await view.cleanup()
})

test('Delete node button in inspector header removes node and its edges from canvas', async () => {
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [listedType]
    },
  })
  await act(async () => {
    setInputValue(typeField(), 'fixture.sample')
  })
  await act(async () => {
    button('Place').click()
  })
  await settlePlaceFocus()
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-node-count'), '1')
  const delNodeBtn = document.querySelector<HTMLButtonElement>('.inspector-header .inspector-node-delete')
  assert.ok(delNodeBtn)
  await act(async () => {
    delNodeBtn.click()
  })
  assert.equal(document.querySelector('.canvas')?.getAttribute('data-node-count'), '0')
  assert.equal(document.querySelector('.inspector')?.textContent, '')
  await view.cleanup()
})

test('game.icon shows png style exemplars, media-type image compare, and refuses corrupt png bytes', async () => {
  const pngBytes = Uint8Array.from(
    Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex',
    ),
  )
  const pngDigest = new Uint8Array(await crypto.subtle.digest('SHA-256', pngBytes))
  const pngSha = [...pngDigest].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  const textExemplarSha = 'b'.repeat(64)
  const corruptSha = 'c'.repeat(64)
  const iconType: NodeTypeEntry = {
    typeId: 'game.icon',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['instruction'],
      properties: { instruction: { type: 'string', title: 'Instruction' } },
    },
    ports: [
      { id: 'image', direction: 'in', mediaType: 'image', required: false },
      { id: 'image', direction: 'out', mediaType: 'image', required: true },
    ],
    targetMediaType: null,
  }
  const graphId = '00000000-0000-4000-8000-0000000000f1'
  const nodeId = '00000000-0000-4000-8000-0000000000f2'
  const execGood = `${nodeId}.0`
  const execBad = `${nodeId}.1`
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [iconType]
    },
    async listExemplars() {
      return [
        { sha256: textExemplarSha, mediaType: textMediaType, byteLength: 4 },
        { sha256: pngSha, mediaType: 'image/png', byteLength: pngBytes.length },
      ]
    },
    async readBlob(sha256) {
      if (sha256 === pngSha) return pngBytes
      if (sha256 === corruptSha) return new Uint8Array([1, 2, 3])
      return new TextEncoder().encode('Text exemplar')
    },
    async list() {
      return [{ id: graphId, name: 'Icons' }]
    },
    async open() {
      return {
        schemaVersion: 1,
        id: graphId,
        name: 'Icons',
        nodes: [{ id: nodeId, typeId: 'game.icon', position: { x: 80, y: 80 }, config: { instruction: 'Gem' } }],
        edges: [],
      }
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000f3' }
    },
    subscribeRun(_runId, onEvent) {
      onEvent({
        runId: '00000000-0000-4000-8000-0000000000f3',
        executionId: execGood,
        graphNodeId: nodeId,
        status: 'completed',
        delta: null,
        artifacts: [{ sha256: pngSha, mediaType: 'image/png', byteLength: pngBytes.length, meta: { canonChecked: 'no' } }],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId: '00000000-0000-4000-8000-0000000000f3',
        executionId: execBad,
        graphNodeId: nodeId,
        status: 'completed',
        delta: null,
        artifacts: [{ sha256: corruptSha, mediaType: 'image/png', byteLength: 3, meta: { canonChecked: 'yes' } }],
        tokenIn: null,
        tokenOut: null,
      })
      return () => {}
    },
  })

  await act(async () => {
    button('Graphs').click()
  })
  await act(async () => {
    button('Icons').click()
  })
  await act(async () => {
    document.querySelectorAll<HTMLButtonElement>('.exemplar-eye').forEach((el) => el.click())
  })
  await act(async () => {
    document.querySelector<HTMLElement>('.react-flow__node')?.click()
  })
  await act(async () => {
    button('Start').click()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>(`[data-execution-id="${execGood}"] .execution-artifact`)?.click()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

  const compare = document.querySelector('.image-compare-stage[data-media-type="image"]')
  assert.ok(compare)
  assert.equal(compare.querySelector('.image-native-size')?.textContent, '1 × 1')
  const shown = compare.querySelector<HTMLImageElement>('img.image-compare-view')
  assert.ok(shown)
  assert.equal(compare.querySelectorAll('img.image-compare-view').length, 1)
  assert.equal(shown.alt, 'Generated image at native size')
  assert.equal(shown.getAttribute('width'), '1')
  assert.equal(shown.getAttribute('height'), '1')

  const zoomButtons = [...compare.querySelectorAll<HTMLButtonElement>('.image-zoom-button')]
  assert.deepEqual(
    zoomButtons.map((btn) => btn.textContent),
    ['original', '2x', '4x', '8x'],
  )
  const zoomOriginal = zoomButtons[0]!
  const zoom2x = zoomButtons.find((btn) => btn.textContent === '2x')
  const zoom8x = zoomButtons.find((btn) => btn.textContent === '8x')
  assert.ok(zoom2x && zoom8x)
  assert.equal(zoomOriginal.getAttribute('aria-pressed'), 'true')
  assert.equal(zoom2x.getAttribute('aria-pressed'), 'false')

  await act(async () => {
    zoom2x.click()
  })
  assert.equal(zoom2x.getAttribute('aria-pressed'), 'true')
  assert.equal(zoom8x.getAttribute('aria-pressed'), 'false')
  assert.equal(shown.alt, 'Generated image magnified 2x')
  assert.equal(shown.getAttribute('width'), '2')
  assert.equal(shown.getAttribute('height'), '2')

  await act(async () => {
    zoom8x.click()
  })
  assert.equal(zoom8x.getAttribute('aria-pressed'), 'true')
  assert.equal(zoom2x.getAttribute('aria-pressed'), 'false')
  assert.equal(shown.alt, 'Generated image magnified 8x')
  assert.equal(shown.getAttribute('width'), '8')
  assert.equal(shown.getAttribute('height'), '8')

  await act(async () => {
    zoomOriginal.click()
  })
  assert.equal(zoomOriginal.getAttribute('aria-pressed'), 'true')
  assert.equal(zoom8x.getAttribute('aria-pressed'), 'false')
  assert.equal(shown.alt, 'Generated image at native size')
  assert.equal(shown.getAttribute('width'), '1')
  assert.equal(shown.getAttribute('height'), '1')

  const exemplarImgs = [...document.querySelectorAll('img[aria-label="style exemplar"]')]
  assert.equal(exemplarImgs.length, 1)
  assert.equal(document.querySelector('p[aria-label="style exemplar"]'), null)
  assert.equal(document.querySelector('.canon-note')?.textContent, 'Not canon-checked.')

  await act(async () => {
    document.querySelector<HTMLButtonElement>(`[data-execution-id="${execBad}"] .execution-artifact`)?.click()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  assert.equal(document.querySelector('.image-compare-stage'), null)
  assert.equal(document.querySelector('.artifact-read')?.textContent, 'Checksum did not match.')

  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.image-compare\s*\{[^}]*background:\s*var\(--raised\)[^}]*border:\s*1px solid var\(--line\)[^}]*border-radius:\s*4px[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.image-native-size\s*\{[^}]*font-family:\s*"IBM Plex Mono"[^}]*font-size:\s*13px[^}]*font-weight:\s*400/s)
  assert.match(css, /\.image-zoom-button\s*\{[^}]*min-width:\s*24px[^}]*min-height:\s*24px/s)
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/)
  await view.cleanup()
})

test('game.portrait edits emotions, renders emotion list, shows style exemplars, and opens child image compare', async () => {
  const pngBytes = Uint8Array.from(
    Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex',
    ),
  )
  const pngDigest = new Uint8Array(await crypto.subtle.digest('SHA-256', pngBytes))
  const pngSha = [...pngDigest].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  const portraitType: NodeTypeEntry = {
    typeId: 'game.portrait',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['character', 'emotions'],
      properties: {
        character: { type: 'string', minLength: 1, title: 'Character' },
        emotions: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 }, title: 'Emotions' },
      },
    },
    ports: [
      { id: 'image', direction: 'in', mediaType: 'image', required: false },
      { id: 'image', direction: 'out', mediaType: 'image', required: true },
    ],
    targetMediaType: null,
  }
  const graphId = '00000000-0000-4000-8000-0000000000fa'
  const savedDocs: GraphDocument[] = []
  let placedNodeId = ''
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [portraitType]
    },
    async listExemplars() {
      return [{ sha256: pngSha, mediaType: 'image/png', byteLength: pngBytes.length }]
    },
    async readBlob(sha256) {
      if (sha256 === pngSha) return pngBytes
      throw new Error('missing')
    },
    async save(document) {
      const next = { ...document, id: graphId, name: document.name || 'Portraits' }
      savedDocs[0] = next
      return next
    },
    async list() {
      return savedDocs[0] ? [{ id: graphId, name: savedDocs[0].name }] : []
    },
    async open() {
      if (!savedDocs[0]) throw new Error('missing')
      return savedDocs[0]
    },
    async startRun() {
      return { runId: '00000000-0000-4000-8000-0000000000fb' }
    },
    subscribeRun(_runId, onEvent) {
      onEvent({
        runId: '00000000-0000-4000-8000-0000000000fb',
        executionId: `${placedNodeId}.0`,
        graphNodeId: placedNodeId,
        status: 'completed',
        delta: null,
        artifacts: [
          { sha256: pngSha, mediaType: 'image/png', byteLength: pngBytes.length, meta: { character: 'Kai', emotion: 'calm', canonChecked: 'yes' } },
        ],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId: '00000000-0000-4000-8000-0000000000fb',
        executionId: `${placedNodeId}.1`,
        graphNodeId: placedNodeId,
        status: 'completed',
        delta: null,
        artifacts: [
          { sha256: pngSha, mediaType: 'image/png', byteLength: pngBytes.length, meta: { character: 'Kai', emotion: 'angry', canonChecked: 'yes' } },
        ],
        tokenIn: null,
        tokenOut: null,
      })
      return () => {}
    },
  })

  await act(async () => {
    document.querySelector<HTMLLIElement>('.node-type-ids li')?.click()
  })
  await act(async () => {
    button('Place').click()
  })
  await settlePlaceFocus()
  placedNodeId = savedDocs[0]?.nodes[0]?.id ?? document.querySelector<HTMLElement>('.react-flow__node')?.dataset.id ?? ''
  await act(async () => {
    document.querySelector<HTMLElement>('.react-flow__node')?.click()
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>('.exemplar-eye')?.click()
  })
  await act(async () => {
    document.querySelector<HTMLElement>('.react-flow__node')?.click()
  })
  await act(async () => {
    const charInput = document.querySelector<HTMLTextAreaElement>('.inspector textarea.field-control')
    if (charInput) {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
      setter?.call(charInput, 'Kai')
      charInput.dispatchEvent(new window.Event('input', { bubbles: true }))
    }
  })
  for (const emotion of ['calm', 'temp', 'angry']) {
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.checklist-add')?.click()
    })
    await act(async () => {
      const inputs = [...document.querySelectorAll<HTMLInputElement>('input.field-control[aria-label="Emotions"]')]
      const target = inputs.at(-1)
      if (target) {
        setInputValue(target, emotion)
      }
    })
  }
  await act(async () => {
    const removeButtons = [...document.querySelectorAll<HTMLButtonElement>('.inspector .checklist-remove')]
    removeButtons[1]?.click()
  })
  await act(async () => {
    button('Save').click()
  })
  assert.ok(savedDocs[0])
  assert.deepEqual(savedDocs[0].nodes[0]?.config, { character: 'Kai', emotions: ['calm', 'angry'] })
  placedNodeId = savedDocs[0].nodes[0]?.id ?? ''

  const nodeEmotions = [...document.querySelectorAll('.react-flow__node .node-emotions li')].map((el) => el.textContent)
  assert.deepEqual(nodeEmotions, ['calm', 'angry'])
  assert.equal(document.querySelectorAll('img[aria-label="style exemplar"]').length, 1)

  await act(async () => {
    button('Start').click()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  await act(async () => {
    document.querySelector<HTMLButtonElement>(`[data-execution-id="${placedNodeId}.1"] .execution-artifact`)?.click()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  assert.ok(document.querySelector('.image-compare-stage[data-media-type="image"]'))
  assert.equal(document.querySelectorAll('img[aria-label="style exemplar"]').length, 1)

  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(
    css,
    /\.node-emotions\s*\{[^}]*font-family:\s*"IBM Plex Sans"[^}]*font-size:\s*12px[^}]*font-weight:\s*600[^}]*line-height:\s*1\.3[^}]*letter-spacing:\s*0\.04em/s,
  )
  assert.equal(document.body.textContent?.includes('Same person is your call.'), false)
  assert.equal(document.querySelector('.inspector')?.getAttribute('data-gate'), 'no')
  await view.cleanup()
})

test('grouped portrait gate sheet renders all children of one parent in index order with per-child compare and gate actions', async () => {
  const pngBytes = Uint8Array.from(
    Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex',
    ),
  )
  const pngSha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', pngBytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  const exemplarBytes2 = Uint8Array.from(
    Buffer.from(
      '89504e470d0a1a0a0000000d494844520000000200000002080600000072b60d240000000b49444154789c6360000200000500017a5e8f290000000049454e44ae426082',
      'hex',
    ),
  )
  const exemplarSha2 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', exemplarBytes2))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  const corruptSha = 'e'.repeat(64)

  const portraitType: NodeTypeEntry = {
    typeId: 'game.portrait',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['character', 'emotions'],
      properties: {
        character: { type: 'string', minLength: 1, title: 'Character' },
        emotions: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 }, title: 'Emotions' },
      },
    },
    ports: [
      { id: 'image', direction: 'in', mediaType: 'image', required: false },
      { id: 'image', direction: 'out', mediaType: 'image', required: true },
    ],
    targetMediaType: null,
  }
  const visionCriticType: NodeTypeEntry = {
    typeId: 'core.critic-vision',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['checklist', 'targetNodeId'],
      properties: {
        checklist: {
          type: 'array',
          items: {
            type: 'object',
            required: ['itemId', 'text'],
            properties: { itemId: { type: 'string' }, text: { type: 'string' } },
          },
          title: 'Checklist',
        },
        targetNodeId: { type: 'string', title: 'Target' },
        bound: { type: 'integer', title: 'Bound' },
      },
    },
    ports: [],
    targetMediaType: 'image',
  }

  const graphId = '00000000-0000-4000-8000-000000000201'
  const portraitA = '00000000-0000-4000-8000-000000000202'
  const criticA = '00000000-0000-4000-8000-000000000203'
  const portraitB = '00000000-0000-4000-8000-000000000204'
  const criticB = '00000000-0000-4000-8000-000000000205'
  const runId = '00000000-0000-4000-8000-000000000206'

  const decides: { executionId: string; sha256: string; action: string }[] = []
  const edits: { executionId: string; config: Record<string, unknown>; checklist?: { itemId: string; text: string }[] }[] = []
  const raises: { executionId: string; bound: number }[] = []

  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [portraitType, visionCriticType]
    },
    async listExemplars() {
      return [
        { sha256: pngSha, mediaType: 'image/png', byteLength: pngBytes.length },
        { sha256: exemplarSha2, mediaType: 'image/png', byteLength: exemplarBytes2.length },
      ]
    },
    async readBlob(sha256) {
      if (sha256 === pngSha) return pngBytes
      if (sha256 === exemplarSha2) return exemplarBytes2
      if (sha256 === corruptSha) return new Uint8Array([1, 2, 3])
      throw new Error('missing')
    },
    async list() {
      return [{ id: graphId, name: 'Grouped Portraits' }]
    },
    async open() {
      return {
        schemaVersion: 1,
        id: graphId,
        name: 'Grouped Portraits',
        nodes: [
          {
            id: portraitA,
            typeId: 'game.portrait',
            position: { x: 80, y: 80 },
            config: { character: 'Kai', emotions: ['calm', 'angry', 'sad'] },
          },
          {
            id: criticA,
            typeId: 'core.critic-vision',
            position: { x: 360, y: 80 },
            config: {
              checklist: [{ itemId: 'item-1', text: 'Clear expression' }],
              targetNodeId: portraitA,
              bound: 1,
            },
          },
          {
            id: portraitB,
            typeId: 'game.portrait',
            position: { x: 80, y: 240 },
            config: { character: 'Rin', emotions: ['happy'] },
          },
          {
            id: criticB,
            typeId: 'core.critic-vision',
            position: { x: 360, y: 240 },
            config: {
              checklist: [{ itemId: 'item-2', text: 'Smile' }],
              targetNodeId: portraitB,
              bound: 1,
            },
          },
        ],
        edges: [],
      }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun(_id, onEvent) {
      onEvent({
        runId,
        executionId: `${portraitA}.0`,
        graphNodeId: portraitA,
        status: 'completed',
        delta: null,
        artifacts: [{ sha256: pngSha, mediaType: 'image/png', byteLength: pngBytes.length, meta: { character: 'Kai', emotion: 'calm', canonChecked: 'no' } }],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId,
        executionId: `${portraitA}.1`,
        graphNodeId: portraitA,
        status: 'completed',
        delta: null,
        artifacts: [{ sha256: corruptSha, mediaType: 'image/png', byteLength: 3, meta: { character: 'Kai', emotion: 'angry', canonChecked: 'yes' } }],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId,
        executionId: `${portraitA}.2`,
        graphNodeId: portraitA,
        status: 'running',
        delta: null,
        artifacts: [],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId,
        executionId: `${criticA}.0`,
        graphNodeId: criticA,
        status: 'waiting for approval',
        delta: null,
        artifacts: [],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId,
        executionId: `${criticA}.1`,
        graphNodeId: criticA,
        status: 'needs decision',
        delta: 'jawline shifted',
        artifacts: [],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId,
        executionId: `${criticA}.2`,
        graphNodeId: criticA,
        status: 'idle',
        delta: null,
        artifacts: [],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId,
        executionId: `${portraitB}.0`,
        graphNodeId: portraitB,
        status: 'completed',
        delta: null,
        artifacts: [{ sha256: pngSha, mediaType: 'image/png', byteLength: pngBytes.length, meta: { character: 'Rin', emotion: 'happy', canonChecked: 'yes' } }],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId,
        executionId: `${criticB}.0`,
        graphNodeId: criticB,
        status: 'waiting for approval',
        delta: null,
        artifacts: [],
        tokenIn: null,
        tokenOut: null,
      })
      return () => {}
    },
    async openRun() {
      return {
        snapshot: {
          plan: {
            executions: [
              // Deliberately list child 1 before child 0 to verify child-index sorting
              {
                id: `${portraitA}.1`,
                graphNodeId: portraitA,
                typeId: 'game.portrait',
                config: { character: 'Kai', emotion: 'angry' },
                meta: { character: 'Kai', emotion: 'angry' },
              },
              {
                id: `${portraitA}.0`,
                graphNodeId: portraitA,
                typeId: 'game.portrait',
                config: { character: 'Kai', emotion: 'calm' },
                meta: { character: 'Kai', emotion: 'calm' },
              },
              {
                id: `${portraitA}.2`,
                graphNodeId: portraitA,
                typeId: 'game.portrait',
                config: { character: 'Kai', emotion: 'sad' },
                meta: { character: 'Kai', emotion: 'sad' },
              },
              {
                id: `${criticA}.0`,
                graphNodeId: criticA,
                typeId: 'core.critic-vision',
                config: { checklist: [{ itemId: 'item-1', text: 'Clear expression' }], targetNodeId: `${portraitA}.0`, bound: 1 },
              },
              {
                id: `${criticA}.1`,
                graphNodeId: criticA,
                typeId: 'core.critic-vision',
                config: { checklist: [{ itemId: 'item-1', text: 'Clear expression' }], targetNodeId: `${portraitA}.1`, bound: 1 },
              },
              {
                id: `${criticA}.2`,
                graphNodeId: criticA,
                typeId: 'core.critic-vision',
                config: { checklist: [{ itemId: 'item-1', text: 'Clear expression' }], targetNodeId: `${portraitA}.2`, bound: 1 },
              },
              {
                id: `${portraitB}.0`,
                graphNodeId: portraitB,
                typeId: 'game.portrait',
                config: { character: 'Rin', emotion: 'happy' },
                meta: { character: 'Rin', emotion: 'happy' },
              },
              {
                id: `${criticB}.0`,
                graphNodeId: criticB,
                typeId: 'core.critic-vision',
                config: { checklist: [{ itemId: 'item-2', text: 'Smile' }], targetNodeId: `${portraitB}.0`, bound: 1 },
              },
            ],
          },
        },
        graphNodeStatuses: {},
        executions: [],
        records: [
          {
            seq: 1,
            kind: 'checklist-result',
            at: '2026-11-25T00:00:00.000Z',
            executionId: `${criticA}.0`,
            sha256s: [pngSha],
            rows: [{ itemId: 'item-1', result: 'met', reason: null }],
          },
          {
            seq: 2,
            kind: 'checklist-result',
            at: '2026-11-25T00:00:01.000Z',
            executionId: `${criticA}.1`,
            sha256s: [corruptSha],
            rows: [{ itemId: 'item-1', result: 'missed', reason: 'jawline shifted' }],
          },
        ],
      }
    },
    async decide(_runId, input) {
      decides.push(input)
      return { runId, executionId: input.executionId }
    },
    async editAndRerun(_runId, input) {
      edits.push(input)
      return { runId, executionId: input.executionId }
    },
    async raiseTheBound(_runId, input) {
      raises.push(input)
      return { runId, executionId: input.executionId }
    },
  })

  await act(async () => {
    button('Graphs').click()
  })
  await act(async () => {
    button('Grouped Portraits').click()
  })
  // Both loaded exemplars are attached in list order. The eyes only show them.
  const exemplarButtons = [...document.querySelectorAll<HTMLButtonElement>('.exemplar-eye')]
  assert.equal(exemplarButtons.length, 2)
  await act(async () => {
    exemplarButtons[1]?.click()
  })
  await act(async () => {
    exemplarButtons[0]?.click()
  })
  await act(async () => {
    button('Start').click()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  // Open portraitA inspector
  await act(async () => {
    document.querySelector<HTMLElement>(`.react-flow__node[data-id="${portraitA}"]`)?.click()
    for (let attempt = 0; document.querySelector('.portrait-gate-sheet') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })

  const inspector = document.querySelector('.inspector')
  assert.equal(inspector?.getAttribute('data-gate'), 'yes')
  const sheet = document.querySelector('.portrait-gate-sheet')
  assert.ok(sheet)
  assert.ok(sheet.textContent?.includes('Same person is your call.'))

  // Exemplars rendered once in list order (pngSha then exemplarSha2)
  const exemplarImgs = [...sheet.querySelectorAll<HTMLImageElement>('img[aria-label="style exemplar"]')]
  assert.equal(exemplarImgs.length, 2)
  assert.equal(exemplarImgs[0]?.src.includes(Buffer.from(pngBytes).toString('base64')), true)
  assert.equal(exemplarImgs[1]?.src.includes(Buffer.from(exemplarBytes2).toString('base64')), true)

  // Only portraitA's children appear, in child-index order (calm, angry, sad); portraitB's happy is excluded
  const childSections = [...sheet.querySelectorAll<HTMLElement>('.portrait-gate-child')]
  assert.deepEqual(
    childSections.map((el) => el.getAttribute('aria-label')),
    ['calm artifact', 'angry artifact', 'sad artifact'],
  )

  // Child 0 (calm): valid PNG, canonChecked: 'no', waiting for approval -> Accept & Reject
  const calm = childSections[0]!
  assert.equal(calm.querySelector('.image-native-size')?.textContent, '1 × 1')
  assert.equal(calm.querySelector('.canon-note')?.textContent, 'Not canon-checked.')
  const calmZoomButtons = [...calm.querySelectorAll<HTMLButtonElement>('.image-zoom-button')]
  assert.deepEqual(
    calmZoomButtons.map((btn) => btn.textContent),
    ['original', '2x', '4x', '8x'],
  )
  const calmZoomOriginal = calmZoomButtons[0]!
  const calmZoom2x = calmZoomButtons.find((btn) => btn.textContent === '2x')
  const calmZoom8x = calmZoomButtons.find((btn) => btn.textContent === '8x')
  const calmShown = calm.querySelector<HTMLImageElement>('img.image-compare-view')
  assert.ok(calmZoom2x && calmZoom8x && calmShown)
  assert.equal(calm.querySelectorAll('img.image-compare-view').length, 1)
  assert.equal(calmZoomOriginal.getAttribute('aria-pressed'), 'true')
  assert.equal(calmZoom2x.getAttribute('aria-pressed'), 'false')
  assert.equal(calmShown.alt, 'calm generated image at native size')
  assert.equal(calmShown.getAttribute('width'), '1')
  assert.equal(calmShown.getAttribute('height'), '1')
  await act(async () => {
    calmZoom2x.click()
  })
  assert.equal(calmZoom2x.getAttribute('aria-pressed'), 'true')
  assert.equal(calmZoom8x.getAttribute('aria-pressed'), 'false')
  assert.equal(calmShown.alt, 'calm generated image magnified 2x')
  assert.equal(calmShown.getAttribute('width'), '2')
  assert.equal(calmShown.getAttribute('height'), '2')
  await act(async () => {
    calmZoom8x.click()
  })
  assert.equal(calmZoom8x.getAttribute('aria-pressed'), 'true')
  assert.equal(calmZoom2x.getAttribute('aria-pressed'), 'false')
  assert.equal(calmShown.alt, 'calm generated image magnified 8x')
  assert.equal(calmShown.getAttribute('width'), '8')
  assert.equal(calmShown.getAttribute('height'), '8')
  await act(async () => {
    calmZoomOriginal.click()
  })
  assert.equal(calmZoomOriginal.getAttribute('aria-pressed'), 'true')
  assert.equal(calmZoom8x.getAttribute('aria-pressed'), 'false')
  assert.equal(calmShown.alt, 'calm generated image at native size')
  assert.equal(calmShown.getAttribute('width'), '1')
  assert.equal(calmShown.getAttribute('height'), '1')

  const calmButtons = [...calm.querySelectorAll<HTMLButtonElement>('.decision-cluster button')]
  assert.deepEqual(
    calmButtons.map((btn) => btn.textContent),
    ['Accept', 'Reject'],
  )

  // Child 1 (angry): corrupt bytes -> Checksum did not match, no image, missed reason + Reject/Edit and rerun/Raise the bound, no Accept
  const angry = childSections[1]!
  assert.equal(angry.querySelector('.artifact-read')?.textContent, 'Checksum did not match.')
  assert.equal(angry.querySelector('img'), null)
  assert.equal(angry.querySelector('.checklist-item-reason')?.textContent, 'jawline shifted')
  const angryButtons = [...angry.querySelectorAll<HTMLButtonElement>('.decision-cluster button')]
  assert.deepEqual(
    angryButtons.map((btn) => btn.textContent),
    ['Reject', 'Edit and rerun', 'Raise the bound'],
  )

  // Child 2 (sad): no output ref yet -> own status word, no image, no gate buttons
  const sad = childSections[2]!
  assert.equal(sad.querySelector('.node-status')?.textContent, 'running')
  assert.equal(sad.querySelector('img'), null)
  assert.equal(sad.querySelector('.decision-cluster'), null)

  // Keyboard Enter on Child 0 Accept targets portraitA.0 with pngSha
  const acceptBtn = calmButtons[0]!
  const rejectBtn = calmButtons[1]!
  await act(async () => {
    acceptBtn.focus()
    acceptBtn.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.deepEqual(decides, [{ executionId: `${portraitA}.0`, sha256: pngSha, action: 'accept' }])

  // Keyboard Enter on Child 0 Reject targets portraitA.0 with action 'reject'
  await act(async () => {
    rejectBtn.focus()
    rejectBtn.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.deepEqual(decides, [
    { executionId: `${portraitA}.0`, sha256: pngSha, action: 'accept' },
    { executionId: `${portraitA}.0`, sha256: pngSha, action: 'reject' },
  ])

  // Child 1 Edit and rerun targets portraitA.1; Raise the bound targets criticA.1
  await act(async () => {
    angryButtons[1]?.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.deepEqual(edits, [
    {
      executionId: `${portraitA}.1`,
      config: { character: 'Kai', emotion: 'angry' },
      checklist: [{ itemId: 'item-1', text: 'Clear expression' }],
    },
  ])
  await act(async () => {
    angryButtons[2]?.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.deepEqual(raises, [{ executionId: `${criticA}.1`, bound: 1 }])

  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.equal(css.includes('grid-template-columns: 320px minmax(0, 1fr) 50%'), false)
  assert.match(css, /\.main\s*\{[^}]*grid-template-columns:\s*320px minmax\(0,\s*1fr\) 400px/s)
  assert.match(css, /\.portrait-gate-sheet\s*\{[^}]*background:\s*var\(--raised\)[^}]*border:\s*1px solid var\(--line\)[^}]*border-radius:\s*4px[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.portrait-gate-child\s*\{[^}]*background:\s*var\(--raised\)[^}]*border:\s*1px solid var\(--line\)[^}]*border-radius:\s*4px[^}]*box-shadow:\s*none/s)

  await view.cleanup()
})

test('grouped portrait gate omits Accept when waiting for approval child fails checksum', async () => {
  const corruptSha = 'f'.repeat(64)
  const portraitType: NodeTypeEntry = {
    typeId: 'game.portrait',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['character', 'emotions'],
      properties: {
        character: { type: 'string', minLength: 1, title: 'Character' },
        emotions: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 }, title: 'Emotions' },
      },
    },
    ports: [
      { id: 'image', direction: 'in', mediaType: 'image', required: false },
      { id: 'image', direction: 'out', mediaType: 'image', required: true },
    ],
    targetMediaType: null,
  }
  const visionCriticType: NodeTypeEntry = {
    typeId: 'core.critic-vision',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      required: ['checklist', 'targetNodeId'],
      properties: {
        checklist: { type: 'array', items: { type: 'object', required: ['itemId', 'text'], properties: { itemId: { type: 'string' }, text: { type: 'string' } } }, title: 'Checklist' },
        targetNodeId: { type: 'string', title: 'Target' },
      },
    },
    ports: [],
    targetMediaType: 'image',
  }
  const graphId = '00000000-0000-4000-8000-000000000301'
  const portraitId = '00000000-0000-4000-8000-000000000302'
  const criticId = '00000000-0000-4000-8000-000000000303'
  const runId = '00000000-0000-4000-8000-000000000304'
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [portraitType, visionCriticType]
    },
    async readBlob() {
      return new Uint8Array([1, 2, 3])
    },
    async list() {
      return [{ id: graphId, name: 'Refused Portrait' }]
    },
    async open() {
      return {
        schemaVersion: 1,
        id: graphId,
        name: 'Refused Portrait',
        nodes: [
          { id: portraitId, typeId: 'game.portrait', position: { x: 80, y: 80 }, config: { character: 'Kai', emotions: ['calm'] } },
          { id: criticId, typeId: 'core.critic-vision', position: { x: 360, y: 80 }, config: { checklist: [{ itemId: 'item-1', text: 'Clear' }], targetNodeId: portraitId } },
        ],
        edges: [],
      }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun(_id, onEvent) {
      onEvent({
        runId,
        executionId: `${portraitId}.0`,
        graphNodeId: portraitId,
        status: 'completed',
        delta: null,
        artifacts: [{ sha256: corruptSha, mediaType: 'image/png', byteLength: 3, meta: { character: 'Kai', emotion: 'calm', canonChecked: 'yes' } }],
        tokenIn: null,
        tokenOut: null,
      })
      onEvent({
        runId,
        executionId: `${criticId}.0`,
        graphNodeId: criticId,
        status: 'waiting for approval',
        delta: null,
        artifacts: [],
        tokenIn: null,
        tokenOut: null,
      })
      return () => {}
    },
    async openRun() {
      return {
        snapshot: {
          plan: {
            executions: [
              { id: `${portraitId}.0`, graphNodeId: portraitId, typeId: 'game.portrait', config: { character: 'Kai', emotion: 'calm' }, meta: { character: 'Kai', emotion: 'calm' } },
              { id: `${criticId}.0`, graphNodeId: criticId, typeId: 'core.critic-vision', config: { checklist: [{ itemId: 'item-1', text: 'Clear' }], targetNodeId: `${portraitId}.0` } },
            ],
          },
        },
        graphNodeStatuses: {},
        executions: [],
        records: [
          { seq: 1, kind: 'checklist-result', at: '2026-11-25T00:00:00.000Z', executionId: `${criticId}.0`, sha256s: [corruptSha], rows: [{ itemId: 'item-1', result: 'met', reason: null }] },
        ],
      }
    },
  })
  await act(async () => {
    button('Graphs').click()
  })
  await act(async () => {
    button('Refused Portrait').click()
  })
  await act(async () => {
    button('Start').click()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  await act(async () => {
    document.querySelector<HTMLElement>(`.react-flow__node[data-id="${portraitId}"]`)?.click()
    for (let attempt = 0; document.querySelector('.portrait-gate-sheet') === null && attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const child = document.querySelector('.portrait-gate-child')
  assert.ok(child)
  assert.equal(child.querySelector('.artifact-read')?.textContent, 'Checksum did not match.')
  const buttons = [...child.querySelectorAll<HTMLButtonElement>('.decision-cluster button')].map((btn) => btn.textContent)
  assert.deepEqual(buttons, ['Reject'])
  await view.cleanup()
})

test('a game.pixel inspector renders geometry fields and a new node saves empty ops', async () => {
  const pixelType: NodeTypeEntry = {
    typeId: 'game.pixel',
    configSchema: geometrySettingsSchema as unknown as NodeTypeEntry['configSchema'],
    ports: [
      { id: 'image', direction: 'in', mediaType: 'image', required: true },
      { id: 'image', direction: 'out', mediaType: 'image', required: true },
    ],
    targetMediaType: null,
  }
  const saves: { nodes: { typeId: string; config: Record<string, unknown> }[] }[] = []
  const view = await render({
    async save(body) {
      saves.push(body)
      return {
        schemaVersion: 1,
        id: savedId,
        name: 'Untitled',
        nodes: body.nodes,
        edges: body.edges,
      }
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [pixelType]
    },
    async open() {
      throw new Error('open should not run')
    },
  })
  await place('game.pixel')
  const labels = [...document.querySelectorAll('.inspector .field-control')].map((item) => item.getAttribute('aria-label'))
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="crop x"]')?.placeholder, 'Pixels')
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="atlas columns"]')?.placeholder, 'How many columns')
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="pixel-grid cellSize"]')?.placeholder, 'Pixels')
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="pixel-fit logicalSize"]')?.placeholder, 'Pixels')
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="pixel-fit finalSize"]')?.placeholder, 'Pixels')
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="atlas cellWidth"]')?.placeholder, 'Pixels')
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="atlas cellHeight"]')?.placeholder, 'Pixels')
  assert.equal(document.querySelector('.inspector input[type="checkbox"]')?.getAttribute('placeholder'), null)
  assert.deepEqual(labels, [
    'remove-background',
    'crop x',
    'crop y',
    'crop width',
    'crop height',
    'resize width',
    'resize height',
    'center width',
    'center height',
    'pixel-fit logicalSize',
    'pixel-fit finalSize',
    'pixel-grid cellSize',
    'atlas columns',
    'atlas cellWidth',
    'atlas cellHeight',
  ])
  assert.equal((document.querySelector('.inspector')?.textContent ?? '').includes('palette'), true)
  const checkbox = document.querySelector('.inspector input[type="checkbox"]')
  assert.ok(checkbox instanceof HTMLInputElement)
  assert.equal(checkbox.checked, false)
  assert.equal(checkbox.parentElement?.classList.contains('field-check'), true)
  assert.ok(document.querySelector('.inspector input[aria-label="crop x"]')?.closest('.field-pair-grid'))
  assert.ok(document.querySelector('.inspector input[aria-label="resize width"]')?.closest('.field-pair-grid'))
  assert.ok(document.querySelector('.inspector input[aria-label="center width"]')?.closest('.field-pair-grid'))
  assert.ok(document.querySelector('.inspector input[aria-label="pixel-fit logicalSize"]')?.closest('.field-pair-grid'))
  assert.ok(document.querySelector('.inspector input[aria-label="atlas columns"]')?.closest('.field-span'))
  assert.ok(document.querySelector('.inspector input[aria-label="atlas cellWidth"]')?.closest('.field-pair-grid'))
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves[0]?.nodes[0]?.config, {})
  await act(async () => {
    checkbox.click()
  })
  for (const [label, value] of [
    ['crop x', '1'],
    ['crop y', '2'],
    ['crop width', '3'],
    ['crop height', '4'],
  ] as const) {
    const field = document.querySelector(`.inspector input[aria-label="${label}"]`)
    assert.ok(field instanceof HTMLInputElement)
    await act(async () => {
      setInputValue(field, value)
    })
  }
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves[1]?.nodes[0]?.config, {
    'remove-background': true,
    crop: { x: 1, y: 2, width: 3, height: 4 },
  })
  assert.equal(Object.hasOwn(saves[1]?.nodes[0]?.config ?? {}, 'palette'), false)
  await act(async () => {
    button('Add').click()
  })
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="palette"]')?.placeholder, '#aabbcc')
  await view.cleanup()
})

test('a game.image inspector stores a PNG or JPEG and clears it', async () => {
  const imageType: NodeTypeEntry = {
    typeId: 'game.image',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      additionalProperties: false,
      properties: {
        sha256: {
          type: 'string',
          pattern: '^[0-9a-f]{64}$',
          title: 'Image',
          contentMediaType: pngMediaType,
        },
      },
    },
    ports: [{ id: 'image', direction: 'out', mediaType: 'image', required: true }],
    targetMediaType: null,
  }
  const sha256 = 'ab'.repeat(32)
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9])
  const uploads: Uint8Array[] = []
  const saves: { nodes: { typeId: string; config: Record<string, unknown> }[] }[] = []
  const view = await render({
    async save(body) {
      saves.push(body)
      return {
        schemaVersion: 1,
        id: savedId,
        name: 'Untitled',
        nodes: body.nodes,
        edges: body.edges,
      }
    },
    async list() {
      return []
    },
    async nodeTypes() {
      return [imageType]
    },
    async open() {
      throw new Error('open should not run')
    },
    async storeImage(bytes) {
      uploads.push(Uint8Array.from(bytes))
      return { sha256, mediaType: pngMediaType, byteLength: bytes.byteLength }
    },
    async readBlob() {
      return png
    },
  })
  await place('game.image')
  const file = document.querySelector('.inspector .node-image-file')
  assert.ok(file instanceof HTMLInputElement)
  assert.equal(file.accept, 'image/png,image/jpeg,.png,.jpg,.jpeg')
  assert.equal(document.querySelector('.inspector textarea'), null)
  assert.equal(
    document.querySelector('.inspector .field-hint')?.textContent,
    'PNG or JPEG file. JPEG is saved as PNG. Connect the output to pixel or portrait.',
  )
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves[0]?.nodes[0]?.config, {})
  await act(async () => {
    setFiles(file, new Uint8Array([1, 2, 3]))
  })
  assert.equal(uploads.length, 0)
  assert.match(document.querySelector('[role="alert"]')?.textContent ?? '', /The image file is not a PNG or JPEG\./)
  await act(async () => {
    setFiles(file, png)
  })
  assert.equal(uploads.length, 1)
  assert.deepEqual([...uploads[0]], [...png])
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])
  await act(async () => {
    setFiles(file, jpeg)
  })
  assert.equal(uploads.length, 2)
  assert.deepEqual([...uploads[1]], [...jpeg])
  const preview = document.querySelector('.node-image-preview')
  assert.ok(preview instanceof HTMLImageElement)
  assert.match(preview.src, /^data:image\/png;base64,/)
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves[1]?.nodes[0]?.config, { sha256 })
  await act(async () => {
    button('Remove').click()
  })
  assert.equal(document.querySelector('.node-image-preview'), null)
  await act(async () => {
    button('Save').click()
  })
  assert.deepEqual(saves[2]?.nodes[0]?.config, {})
  await view.cleanup()
})

test('empty text boxes name the value they want', async () => {
  const hintType: NodeTypeEntry = {
    typeId: 'fixture.hints',
    configSchema: {
      $schema: schemaDialect,
      type: 'object',
      properties: {
        instruction: { type: 'string', title: 'Instruction' },
        emotions: { type: 'array', items: { type: 'string' }, title: 'Emotions' },
      },
    },
    ports: [],
    targetMediaType: null,
  }
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [hintType]
    },
    async listTierRoutes() {
      return { routes: [], credentialPresent: true }
    },
  })
  assert.equal(typeField().placeholder, 'game.text')
  assert.equal(document.querySelector<HTMLInputElement>('.bible-label-field')?.placeholder, 'Version name')
  assert.equal(document.querySelector<HTMLTextAreaElement>('.bible-text')?.placeholder, 'Canon text stored with this version')
  assert.equal(document.querySelector('.exemplar-file')?.getAttribute('placeholder'), null)
  await place('fixture.hints')
  const instruction = document.querySelector<HTMLTextAreaElement>('.inspector textarea')
  assert.ok(instruction)
  assert.equal(instruction.placeholder, 'What this node should write or draw')
  assert.equal(document.querySelector('.field-hint')?.textContent, 'One emotion, for example angry')
  await act(async () => {
    button('Add').click()
  })
  assert.equal(document.querySelector<HTMLInputElement>('.inspector input[aria-label="Emotions"]')?.placeholder, 'One emotion, for example angry')
  assert.equal(document.querySelector('.field-hint'), null)
  await act(async () => {
    button('Tier routes').click()
  })
  const target = document.querySelector<HTMLInputElement>('[aria-label="text target"]')
  assert.ok(target)
  assert.equal(target.placeholder, 'Local URL or OpenRouter model id')
  assert.equal(document.querySelector('[aria-label="text model"]'), null)
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
  })
  assert.equal(document.querySelector<HTMLInputElement>('[aria-label="text target"]')?.placeholder, 'http://127.0.0.1:11434/v1')
  assert.equal(document.querySelector<HTMLInputElement>('[aria-label="text model"]')?.placeholder, 'Local model name')
  assert.equal(document.querySelector<HTMLInputElement>('[aria-label="text concurrency"]')?.placeholder, 'Jobs at once, 1 or more')
  await act(async () => {
    setControlValue(tierMode('text'), 'openrouter')
  })
  assert.equal(document.querySelector<HTMLInputElement>('[aria-label="text target"]')?.placeholder, 'Model id, for example openai/gpt-4o')
  assert.equal(document.querySelector('[aria-label="text model"]'), null)
  assert.equal(document.querySelector<HTMLInputElement>('[data-credential]')?.placeholder, 'Replace the stored key')
  await view.cleanup()
})

test('text critic needs decision keeps normal panel width, shows all rounds with item text, and logs rework misses', async () => {
  let onStatus: ((event: StatusEvent) => void) | null = null
  const executionId = '00000000-0000-4000-8000-0000000000f2'
  const targetId = '00000000-0000-4000-8000-0000000000a1'
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const hashA = 'a'.repeat(64)
  const hashB = 'b'.repeat(64)
  let placedId = nodeId
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType, criticType]
    },
    async listRuns() {
      return [{ id: runId, at: '2026-11-30T00:00:00.000Z', routes: 'text local', hostedCost: '0' }]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async openRun() {
      return {
        snapshot: {
          plan: {
            executions: [
              { id: targetId, graphNodeId: targetId, typeId: 'game.text', config: { kind: 'lore', instruction: 'Write' }, meta: {} },
              {
                id: executionId,
                graphNodeId: placedId,
                typeId: 'core.critic-text',
                config: {
                  checklist: [{ itemId: 'item-1', text: 'Use 1980s tone' }],
                  bound: 1,
                  targetNodeId: targetId,
                },
                meta: {},
              },
            ],
            edges: [],
          },
        },
        graphNodeStatuses: { [targetId]: 'completed', [placedId]: 'needs decision' },
        executions: [
          { id: targetId, graphNodeId: targetId, status: 'completed' },
          { id: executionId, graphNodeId: placedId, status: 'needs decision' },
        ],
        records: [
          { seq: 1, kind: 'model-call', at: '2026-11-30T00:00:00.000Z', executionId: targetId, sha256s: [hashA], tier: 'text', mode: 'local', amount: '0' },
          {
            seq: 2,
            kind: 'checklist-result',
            at: '2026-11-30T00:00:01.000Z',
            executionId,
            sha256s: [hashA],
            rows: [{ itemId: 'item-1', result: 'missed', reason: 'too modern' }],
          },
          {
            seq: 3,
            kind: 'model-call',
            at: '2026-11-30T00:00:02.000Z',
            executionId: targetId,
            sha256s: [hashB],
            misses: [{ itemId: 'item-1', reason: 'too modern' }],
            tier: 'text',
            mode: 'local',
            amount: '0',
          },
          {
            seq: 4,
            kind: 'checklist-result',
            at: '2026-11-30T00:00:03.000Z',
            executionId,
            sha256s: [hashB],
            rows: [{ itemId: 'item-1', result: 'missed', reason: 'still apologetic' }],
          },
        ],
      }
    },
  })
  await place('core.critic-text')
  await act(async () => {
    button('Save').click()
  })
  const node = graphNodes()[0]
  assert.ok(node)
  placedId = node.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  await act(async () => {
    onStatus?.(statusEvent(placedId, 'needs decision', { executionId, delta: 'still apologetic' }))
    for (let attempt = 0; document.querySelectorAll('.checklist-round').length < 2 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const inspector = document.querySelector('.inspector')
  assert.equal(inspector?.getAttribute('data-gate'), 'yes')
  assert.equal(inspector?.getAttribute('data-gate-wide'), 'no')
  assert.equal(document.querySelectorAll('.checklist-round').length, 2)
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-round-title')].map((el) => el.textContent),
    ['Run 1 of 2', 'Run 2 of 2'],
  )
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-item-text')].map((el) => el.textContent),
    ['Use 1980s tone', 'Use 1980s tone'],
  )
  assert.deepEqual(
    [...document.querySelectorAll('.checklist-item-reason')].map((el) => el.textContent),
    ['too modern', 'still apologetic'],
  )

  await act(async () => {
    button('Prior runs').click()
  })
  await act(async () => {
    const runRow = document.querySelector<HTMLButtonElement>('[data-prior-run-row]')
    assert.ok(runRow)
    runRow.click()
  })
  const logText = document.querySelector('.run-record')?.textContent ?? ''
  assert.match(logText, /Rework feedback sent \(1\):/)
  assert.match(logText, /Use 1980s tone: too modern/)
  await view.cleanup()
})

test('Graphs and Prior runs panels allow deleting saved graphs and prior runs', async () => {
  const deletedGraphs: string[] = []
  const deletedRuns: string[] = []
  const graphA = { id: savedId, name: 'Graph A' }
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const view = await render({
    ...quietClient(),
    async list() {
      return deletedGraphs.includes(graphA.id) ? [] : [graphA]
    },
    async open() {
      return { schemaVersion: 1, id: graphA.id, name: graphA.name, nodes: [], edges: [] }
    },
    async deleteGraph(id) {
      deletedGraphs.push(id)
    },
    async listRuns() {
      return deletedRuns.includes(runId)
        ? []
        : [{ id: runId, at: '2026-11-30T00:00:00.000Z', routes: 'text local', hostedCost: '0' }]
    },
    async deleteRun(id) {
      deletedRuns.push(id)
    },
  })
  await act(async () => {
    button('Graphs').click()
  })
  const openBtn = document.querySelector<HTMLButtonElement>('[data-graph-row]')
  assert.ok(openBtn)
  await act(async () => {
    openBtn.click()
  })
  await act(async () => {
    button('Prior runs').click()
  })
  const delRunBtn = document.querySelector<HTMLButtonElement>('[data-prior-run-delete]')
  assert.ok(delRunBtn)
  await act(async () => {
    delRunBtn.click()
  })
  assert.deepEqual(deletedRuns, [runId])
  assert.equal(document.querySelector('[data-prior-run-row]'), null)

  await act(async () => {
    button('Graphs').click()
  })
  const delGraphBtn = document.querySelector<HTMLButtonElement>('[data-graph-delete]')
  assert.ok(delGraphBtn)
  await act(async () => {
    delGraphBtn.click()
  })
  assert.deepEqual(deletedGraphs, [graphA.id])
  assert.equal(document.querySelector('[data-graph-row]'), null)
  assert.equal((button('Prior runs') as HTMLButtonElement).disabled, true)
  await view.cleanup()
})

test('View critic output opens raw critic blob in live run and Accept shows Accepted feedback', async () => {
  let onStatus: ((event: StatusEvent) => void) | null = null
  const executionId = '00000000-0000-4000-8000-0000000000f2'
  const targetId = '00000000-0000-4000-8000-0000000000a1'
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const rawCriticSha = createHash('sha256').update('raw unparseable critic prose').digest('hex')
  const outSha = 'd'.repeat(64)
  let currentStatus: StatusEvent['status'] = 'needs decision'
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType, criticType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async readBlob(sha256) {
      if (sha256 === rawCriticSha) return new TextEncoder().encode('raw unparseable critic prose')
      return new TextEncoder().encode('final letter')
    },
    async decide() {
      return { runId, executionId: targetId }
    },
    async openRun() {
      return {
        snapshot: {
          plan: {
            executions: [
              { id: targetId, graphNodeId: targetId, typeId: 'game.text', config: { kind: 'lore', instruction: 'Write' }, meta: {} },
              {
                id: executionId,
                graphNodeId: placedId,
                typeId: 'core.critic-text',
                config: { checklist: [{ itemId: 'item-1', text: 'Tone' }], bound: 0, targetNodeId: targetId },
                meta: {},
              },
            ],
            edges: [],
          },
        },
        graphNodeStatuses: { [targetId]: 'completed', [placedId]: currentStatus },
        executions: [
          { id: targetId, graphNodeId: targetId, status: 'completed' },
          { id: executionId, graphNodeId: placedId, status: currentStatus },
        ],
        records:
          currentStatus === 'needs decision'
            ? [{ seq: 1, kind: 'model-call', at: '2026-11-30T00:00:00.000Z', executionId, sha256s: [rawCriticSha], tier: 'text', mode: 'local', amount: '0' }]
            : [
                { seq: 1, kind: 'node-finished', at: '2026-11-30T00:00:00.000Z', executionId: targetId, sha256s: [outSha] },
                { seq: 2, kind: 'checklist-result', at: '2026-11-30T00:00:01.000Z', executionId, sha256s: [outSha], rows: [{ itemId: 'item-1', result: 'met', reason: null }] },
              ],
      }
    },
  })
  let placedId = ''
  await place('core.critic-text')
  await act(async () => {
    button('Save').click()
  })
  const node = graphNodes()[0]
  assert.ok(node)
  placedId = node.getAttribute('data-id') ?? ''
  await act(async () => {
    button('Start').click()
  })
  await act(async () => {
    onStatus?.(statusEvent(placedId, 'needs decision', { executionId, delta: 'Critic response was not valid checklist JSON.' }))
    for (let attempt = 0; !document.body.textContent?.includes('View critic output') && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  await act(async () => {
    button('View critic output').click()
    for (let attempt = 0; !document.body.textContent?.includes('raw unparseable critic prose') && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.body.textContent?.includes('raw unparseable critic prose'), true)

  currentStatus = 'waiting for approval'
  await act(async () => {
    onStatus?.(statusEvent(placedId, 'waiting for approval', { executionId, delta: null }))
    for (let attempt = 0; !document.querySelector('.decision-accept') && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  await act(async () => {
    button('Accept').click()
    for (let attempt = 0; !document.body.textContent?.includes('Accepted ✓') && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.equal(document.querySelector<HTMLButtonElement>('.decision-accept')?.textContent, 'Accepted ✓')
  assert.equal(document.querySelector<HTMLButtonElement>('.decision-accept')?.disabled, true)
  assert.equal(document.body.textContent?.includes('Accepted. Ready to export.'), true)
  await view.cleanup()
})

test('Accept on a split critic accepts every waiting child', async () => {
  let onStatus: ((event: StatusEvent) => void) | null = null
  const runId = '00000000-0000-4000-8000-0000000000f1'
  const pixel = '00000000-0000-4000-8000-0000000000b1'
  const calm = 'a'.repeat(64)
  const angry = 'b'.repeat(64)
  const decisions: { executionId: string; sha256: string; action: string }[] = []
  let placedId = ''
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [gameTextType, criticType]
    },
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async startRun() {
      return { runId }
    },
    subscribeRun(_runId, listener) {
      onStatus = listener
      return () => {}
    },
    async decide(_runId, input) {
      decisions.push(input)
      return { runId, executionId: input.executionId }
    },
    async openRun() {
      return {
        snapshot: {
          plan: {
            executions: [
              {
                id: `${pixel}.0`,
                graphNodeId: pixel,
                typeId: 'game.text',
                config: { kind: 'lore', instruction: 'calm' },
                meta: { emotion: 'calm' },
              },
              {
                id: `${pixel}.1`,
                graphNodeId: pixel,
                typeId: 'game.text',
                config: { kind: 'lore', instruction: 'angry' },
                meta: { emotion: 'angry' },
              },
              {
                id: `${placedId}.0`,
                graphNodeId: placedId,
                typeId: 'core.critic-text',
                config: { checklist: [{ itemId: 'item-1', text: 'Tone' }], bound: 0, targetNodeId: `${pixel}.0` },
                meta: {},
              },
              {
                id: `${placedId}.1`,
                graphNodeId: placedId,
                typeId: 'core.critic-text',
                config: { checklist: [{ itemId: 'item-1', text: 'Tone' }], bound: 0, targetNodeId: `${pixel}.1` },
                meta: {},
              },
            ],
            edges: [],
          },
        },
        graphNodeStatuses: {},
        executions: [],
        records: [
          { seq: 1, kind: 'node-finished', at: '2026-11-30T00:00:00.000Z', executionId: `${pixel}.0`, sha256s: [calm] },
          { seq: 2, kind: 'node-finished', at: '2026-11-30T00:00:01.000Z', executionId: `${pixel}.1`, sha256s: [angry] },
        ],
      }
    },
  })
  await place('core.critic-text')
  await act(async () => {
    button('Save').click()
  })
  placedId = graphNodes()[0]?.getAttribute('data-id') ?? ''
  assert.notEqual(placedId, '')
  await act(async () => {
    button('Start').click()
  })
  await act(async () => {
    onStatus?.(statusEvent(placedId, 'waiting for approval', { executionId: `${placedId}.0`, runId }))
    onStatus?.(statusEvent(placedId, 'waiting for approval', { executionId: `${placedId}.1`, runId }))
    for (let attempt = 0; !document.querySelector('.decision-accept') && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  await act(async () => {
    button('Accept').click()
    for (let attempt = 0; decisions.length < 2 && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  assert.deepEqual(
    decisions.map((item) => ({ executionId: item.executionId, sha256: item.sha256, action: item.action })),
    [
      { executionId: `${pixel}.0`, sha256: calm, action: 'accept' },
      { executionId: `${pixel}.1`, sha256: angry, action: 'accept' },
    ],
  )
  assert.equal(document.querySelector<HTMLButtonElement>('.decision-accept')?.textContent, 'Accepted ✓')
  const card = graphNodes().find((node) => node.getAttribute('data-id') === placedId)
  assert.equal(card?.querySelector('.node-status')?.textContent, 'accepted')
  assert.deepEqual(
    [...document.querySelectorAll('.execution-status')].map((item) => item.textContent),
    ['accepted', 'accepted'],
  )
  await view.cleanup()
})

test('Prior runs and Export store a typed OpenRouter key', async () => {
  let secret = ''
  const view = await render({
    ...quietClient(),
    async save(body) {
      return { schemaVersion: 1, id: savedId, name: 'Untitled', nodes: body.nodes, edges: body.edges }
    },
    async listTierRoutes() {
      return { routes: [], credentialPresent: secret !== '' }
    },
    async setOpenRouterCredential(value) {
      secret = value
      return { credentialPresent: true }
    },
    async listRuns() {
      return []
    },
  })
  await act(async () => {
    button('Save').click()
  })
  await act(async () => {
    button('Tier routes').click()
  })
  const credential = document.querySelector('[data-credential]')
  assert.ok(credential instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(credential, 'sk-prior')
  })
  await act(async () => {
    button('Prior runs').click()
  })
  assert.equal(secret, 'sk-prior')
  assert.equal(credential.value, '')
  assert.equal(document.querySelector('.tier-routes-panel'), null)
  await act(async () => {
    button('Tier routes').click()
  })
  const again = document.querySelector('[data-credential]')
  assert.ok(again instanceof HTMLInputElement)
  await act(async () => {
    setInputValue(again, 'sk-export')
  })
  await act(async () => {
    button('Export').click()
  })
  assert.equal(secret, 'sk-export')
  assert.equal(again.value, '')
  await view.cleanup()
})

test('arrow keys leave a focused card in place and the card stays draggable', async () => {
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [listedType]
    },
  })
  await place('fixture.sample')
  const node = graphNodes()[0]
  assert.ok(node)
  const before = nodePosition(node)
  const described = node.getAttribute('aria-describedby')
  const description = described ? document.getElementById(described)?.textContent : ''
  assert.equal(description, 'Press Enter to open the node. Press Tab to move to another node.')
  assert.equal(/arrow|delete|space/i.test(description ?? ''), false)
  node.focus()
  await act(async () => {
    node.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    node.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
  })
  assert.deepEqual(nodePosition(node), before)
  assert.equal(node.classList.contains('draggable'), true)
  await view.cleanup()
})

test('one connect gesture keeps a single edge until the next pointerdown', async () => {
  const view = await render({
    ...quietClient(),
    async nodeTypes() {
      return [linkedType]
    },
  })
  await place('fixture.linked')
  await place('fixture.linked')
  const [first, second] = graphNodes()
  assert.ok(first && second)
  const pane = document.querySelector('.react-flow__pane')
  assert.ok(pane instanceof HTMLElement)
  await act(async () => {
    pane.click()
  })
  assert.equal(document.querySelector('.inspector .field-control'), null)
  const source = portHandle(first, 'source')
  const target = portHandle(second, 'target')
  await act(async () => {
    source.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }))
    source.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }))
  })
  await act(async () => {
    target.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }))
  })
  const once = flowEdgeIds().split(' ').filter((id) => id !== '')
  assert.equal(once.length, 1)
  assert.ok(document.querySelector('.inspector .field-control'))
  await act(async () => {
    source.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }))
  })
  await act(async () => {
    target.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }))
  })
  assert.equal(flowEdgeIds().split(' ').filter((id) => id !== '').length, 1)
  assert.equal(text().includes('edge-refused'), false)
  await act(async () => {
    source.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }))
    source.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }))
  })
  await act(async () => {
    target.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }))
  })
  assert.equal(flowEdgeIds().split(' ').filter((id) => id !== '').length, 1)
  assert.match(text(), /edge-refused/)
  await view.cleanup()
})

test('a tier save follows drafts that change while it is in flight and shows every refusal in the panel', async () => {
  const seen: string[][] = []
  let release: (() => void) | null = null
  const stored = new Map<string, string>()
  const view = await render({
    ...quietClient(),
    async listTierRoutes() {
      return { routes: [], credentialPresent: true }
    },
    async setTierRoutes(inputs) {
      seen.push(inputs.map((input) => `${input.tier}:${input.target}`))
      if (seen.length === 1) await new Promise<void>((resolve) => { release = resolve })
      if (inputs.some((input) => input.target === 'http://bad')) {
        throw new GraphRequestError('list-failed', "Couldn't read the list.")
      }
      for (const input of inputs) stored.set(input.tier, input.target)
      return inputs.map((input) => ({
        tier: input.tier as 'text' | 'image' | 'vision',
        mode: 'local' as const,
        target: input.target,
        concurrency: input.concurrency ?? 1,
        model: 'local',
        imageEndpoint: input.tier === 'image' ? (input.imageEndpoint === 'chat' ? 'chat' : 'images') : null,
      }))
    },
  })
  await act(async () => {
    button('Tier routes').click()
  })
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
  })
  await act(async () => {
    setInputValue(tierTarget('text'), 'http://127.0.0.1:1/v1')
  })
  await act(async () => {
    setControlValue(tierMode('image'), 'local')
  })
  await act(async () => {
    setInputValue(tierTarget('image'), 'http://127.0.0.1:2/v1')
  })
  const save = document.querySelector('.tier-save')
  assert.ok(save instanceof HTMLButtonElement)
  await act(async () => {
    save.click()
  })
  await act(async () => {
    setInputValue(tierTarget('text'), 'http://127.0.0.1:9/v1')
  })
  assert.ok(release)
  await act(async () => {
    release?.()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  assert.deepEqual(seen[0], ['text:http://127.0.0.1:1/v1', 'image:http://127.0.0.1:2/v1'])
  assert.deepEqual(seen[1], ['text:http://127.0.0.1:9/v1', 'image:http://127.0.0.1:2/v1'])
  assert.equal(stored.get('text'), 'http://127.0.0.1:9/v1')
  assert.equal(stored.get('image'), 'http://127.0.0.1:2/v1')
  await act(async () => {
    button('Tier routes').click()
  })
  await act(async () => {
    setControlValue(tierMode('text'), 'local')
    setInputValue(tierTarget('text'), 'http://bad')
  })
  const before = stored.get('text')
  const refusedSave = document.querySelector('.tier-save')
  assert.ok(refusedSave instanceof HTMLButtonElement)
  await act(async () => {
    refusedSave.click()
  })
  assert.equal(stored.get('text'), before)
  assert.ok(document.querySelector('.tier-routes-panel'))
  assert.match(document.querySelector('.tier-routes-panel')?.textContent ?? '', /list-failed/)
  assert.match(document.querySelector('.tier-routes-panel')?.textContent ?? '', /Couldn't read the list\./)
  assert.equal(document.querySelector('.canvas-notices .notice'), null)
  await view.cleanup()
})

test('the exemplar pane shows a png and hides the decision footer', async () => {
  const pngBytes = Uint8Array.from(
    Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex',
    ),
  )
  const pngSha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', pngBytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  const view = await render({
    ...quietClient(),
    async listExemplars() {
      return [{ sha256: pngSha, mediaType: pngMediaType, byteLength: pngBytes.length }]
    },
    async readBlob() {
      return pngBytes
    },
  })
  await act(async () => {
    exemplarButton(pngMediaType).click()
    for (let attempt = 0; document.querySelector('img[aria-label="style exemplar"]') === null && attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  })
  const image = document.querySelector('img[aria-label="style exemplar"]')
  assert.ok(image instanceof HTMLImageElement)
  assert.match(image.getAttribute('src') ?? '', /^data:image\/png/)
  assert.equal(document.querySelector('.inspector-footer'), null)
  await view.cleanup()
})
