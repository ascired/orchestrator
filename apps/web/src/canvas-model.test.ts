import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { listMessage, nameKey, renameBody, rowKey, saveBody, saveKey } from './canvas-model.ts'

const opened = {
  schemaVersion: 1 as const,
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Letter',
  nodes: [
    {
      id: '00000000-0000-4000-8000-000000000010',
      typeId: 'note',
      position: { x: 1, y: 2 },
      config: {},
    },
  ],
  edges: [],
}

test('the list stays withheld until the read returns', () => {
  assert.equal(listMessage('unread', 0), null)
  assert.equal(listMessage('loading', 0), null)
  assert.equal(listMessage('ready', 0), 'No saved Graphs.')
  assert.equal(listMessage('failed', 0), "Couldn't read the list.")
  assert.notEqual(listMessage('failed', 0), 'No saved Graphs.')
  assert.equal(listMessage('ready', 0, 'No prior Runs.'), 'No prior Runs.')
  assert.equal(listMessage('failed', 0, 'No prior Runs.'), "Couldn't read the list.")
  assert.notEqual(listMessage('failed', 0, 'No prior Runs.'), 'No prior Runs.')
})

test('the first save omits id and name, and a rename keeps the same id', () => {
  assert.deepEqual(saveBody({ schemaVersion: 1, nodes: [], edges: [] }), {
    schemaVersion: 1,
    nodes: [],
    edges: [],
  })
  assert.equal(saveKey('Enter'), 'save')
  assert.deepEqual(renameBody(opened, '   '), {
    schemaVersion: 1,
    id: opened.id,
    name: '   ',
    nodes: opened.nodes,
    edges: opened.edges,
  })
  assert.equal(nameKey('Enter'), 'rename')
  assert.equal(nameKey('Escape'), 'cancel-rename')
  assert.equal(rowKey('Enter'), 'reopen')
  assert.equal(rowKey('Escape'), 'close-list')
})

test('the stylesheet carries the tokens, the type, and the outside focus ring', () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  for (const token of ['#F3F4F6', '#FFFFFF', '#1B1E23', '#5E6772', '#767C88', '#0E6B56', '#8E2A2A', '#1E4D78', '#5C3D7A']) {
    assert.equal(css.includes(token), true, token)
  }
  assert.match(css, /IBM Plex Sans/)
  assert.match(css, /font-size:\s*14px/)
  assert.match(css, /font-weight:\s*400/)
  assert.match(css, /line-height:\s*1\.45/)
  assert.match(css, /outline:\s*2px solid var\(--ink\)/)
  assert.match(css, /outline-offset:\s*2px/)
  assert.match(css, /360px/)
  assert.equal(css.toLowerCase().includes('box-shadow: none') || css.includes('box-shadow: none'), true)
  assert.equal(existsSync(new URL('./fonts/IBMPlexSans-Regular.woff2', import.meta.url)), true)
  assert.match(css, /IBMPlexSans-Regular\.woff2/)
  assert.equal(existsSync(new URL('./fonts/IBMPlexSans-SemiBold.woff2', import.meta.url)), true)
  assert.match(css, /IBMPlexSans-SemiBold\.woff2/)
  assert.match(css, /font-weight:\s*600/)
  assert.match(css, /\.react-flow__node\s*\{[^}]*padding:\s*12px/s)
  assert.match(css, /\.react-flow__node\s*\{[^}]*border-radius:\s*4px/s)
  assert.match(css, /\.react-flow__node\s*\{[^}]*background:\s*var\(--raised\)/s)
  const nodeRule = css.match(/\.react-flow__node\s*\{[^}]*\}/s)?.[0] ?? ''
  assert.equal(nodeRule.includes('#1E4D78'), false)
  assert.equal(nodeRule.includes('#5C3D7A'), false)
  assert.equal(nodeRule.includes('var(--local)'), false)
  assert.equal(nodeRule.includes('var(--hosted)'), false)
  assert.equal(nodeRule.includes('#8E2A2A'), false)
  assert.equal(nodeRule.includes('var(--danger)'), false)
  assert.match(css, /\.inspector\s*\{[^}]*padding:\s*16px/s)
  assert.match(css, /\.field-label\s*\{[^}]*font-size:\s*12px/s)
  assert.match(css, /\.field-label\s*\{[^}]*font-weight:\s*600/s)
  assert.match(css, /\.field-label\s*\{[^}]*line-height:\s*1\.3/s)
  assert.match(css, /\.field-label\s*\{[^}]*letter-spacing:\s*0\.04em/s)
  assert.match(css, /textarea/)
  assert.match(css, /select/)
})
