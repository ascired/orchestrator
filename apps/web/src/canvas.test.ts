import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { GraphClient } from './api.ts'
import type { GraphDocument, GraphSummary, NodeTypeEntry } from '@orchestrator/contracts'

GlobalRegistrator.register({ url: 'http://127.0.0.1:5173/' })
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const { act } = await import('react')
const { createRoot } = await import('react-dom/client')
const { Canvas } = await import('./canvas.tsx')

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

type CanvasClient = Omit<GraphClient, 'nodeTypes'> & { nodeTypes?: GraphClient['nodeTypes'] }

async function render(client: CanvasClient) {
  const ready: GraphClient = {
    save: client.save,
    list: client.list,
    open: client.open,
    nodeTypes: client.nodeTypes ?? (async () => []),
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
  assert.equal(document.querySelector('input'), null)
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
  const field = document.querySelector('.name-field')
  assert.ok(field instanceof HTMLInputElement)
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

  await act(async () => {
    setInputValue(field, 'Nope')
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  })
  assert.equal(field.value, 'Lore')
  assert.equal(document.querySelector('.graphs-panel') !== null, true)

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
  await act(async () => {
    button('Place').click()
  })
  assert.equal(document.querySelector('[data-type-refusal]')?.textContent, 'That Node type is not registered.')
  assert.equal(nodeCount(), '0')
  assert.equal(saved, 0)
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
  await act(async () => {
    button('Place').click()
  })
  assert.equal(document.querySelector('[data-type-refusal]'), null)
  assert.equal(text().includes('That Node type is not registered.'), false)
  assert.equal(nodeCount(), '0')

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

async function place(typeId: string) {
  await act(async () => {
    setInputValue(typeField(), typeId)
  })
  await act(async () => {
    button('Place').click()
  })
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
  const toolbar = document.querySelector('.toolbar')
  assert.ok(toolbar)
  assert.equal((toolbar.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0, true)
  assert.equal(node.classList.contains('selected'), true)
  assert.equal(node.classList.contains('draggable'), false)
  assert.equal(node.querySelector('.node-status')?.textContent, 'idle')
  assert.equal(node.querySelector('.node-instruction')?.textContent, '')
  assert.equal(node.textContent?.includes('fixture.sample'), false)
  assert.equal(node.querySelector('button, a, input'), null)
  assert.deepEqual(nodePosition(node), { x: 0, y: 0 })
  const labels = [...document.querySelectorAll('.inspector .field-label')].map(labelTitle)
  assert.deepEqual(labels, ['Mood', 'Line'])
  const [mood, line] = inspectorControls()
  assert.ok(mood instanceof HTMLSelectElement)
  assert.ok(line instanceof HTMLTextAreaElement)
  assert.deepEqual([...mood.options].map((option) => option.value), ['calm', 'sharp'])
  assert.equal(mood.value, 'calm')
  assert.equal(line.value, '')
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
  assert.deepEqual(posted.position, { x: 0, y: 0 })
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
  assert.deepEqual(nodePosition(reopened), { x: 0, y: 0 })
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
            position: { x: 32, y: 32 },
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
    { x: 32, y: 32 },
    { x: 64, y: 64 },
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
  assert.equal(node.querySelector('.node-status')?.textContent, 'idle')
  assert.equal(node.textContent?.includes('fixture.enum'), false)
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
  assert.equal(critic.querySelector('.react-flow__handle'), null)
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
