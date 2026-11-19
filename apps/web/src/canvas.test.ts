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

const listedType: NodeTypeEntry = {
  typeId: 'fixture.sample',
  configSchema: { $schema: 'https://json-schema.org/draft/2020-12/schema' },
  ports: [{ id: 'out', direction: 'out', mediaType: 'text', required: true }],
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

test('a listed id adds no node and does not show the refusal', async () => {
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
  const field = typeField()
  await act(async () => {
    setInputValue(field, 'fixture.sample')
  })
  await act(async () => {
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
  assert.equal(saved, 0)
  await view.cleanup()
})
