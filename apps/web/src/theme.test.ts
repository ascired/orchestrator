import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { GraphClient } from './api.ts'

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) {
      return { format: 'module', source: 'export {}', shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})

GlobalRegistrator.register({ url: 'http://127.0.0.1:5173/' })
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const { act } = await import('react')
const { createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { Canvas } = await import('./canvas.tsx')
const { applyStoredTheme, applyTheme } = await import('./theme.ts')

function resetTheme() {
  document.documentElement.removeAttribute('data-theme')
  localStorage.removeItem('ui-theme')
}

function quietClient(): GraphClient {
  const unused = async () => {
    throw new Error('unused')
  }
  return {
    save: unused,
    list: async () => [],
    nodeTypes: async () => [],
    open: unused,
    deleteGraph: unused,
    listBibleVersions: async () => [],
    storeBibleVersion: unused,
    deleteBibleVersion: unused,
    listExemplars: async () => [],
    storeExemplar: unused,
    storeImage: unused,
    readBlob: unused,
    listRuns: async () => [],
    deleteRun: unused,
    deleteArtifact: unused,
    deleteExemplar: unused,
    listTierRoutes: async () => ({ routes: [], credentialPresent: false }),
    setTierRoute: unused,
    setTierRoutes: unused,
    setOpenRouterCredential: unused,
    clearOpenRouterCredential: unused,
    startRun: unused,
    retryExecution: unused,
    decide: unused,
    exportRun: unused,
    editAndRerun: unused,
    raiseTheBound: unused,
    openRun: unused,
    subscribeRun: () => () => {},
  }
}

test('a missing theme opens light and stores light', () => {
  resetTheme()
  assert.equal(applyStoredTheme(), 'light')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'light')
  assert.equal(localStorage.getItem('ui-theme'), 'light')
  resetTheme()
})

test('a stored theme is applied before the canvas is created', () => {
  const main = readFileSync(new URL('./main.tsx', import.meta.url), 'utf8')
  const applyAt = main.indexOf('applyStoredTheme()')
  const createAt = main.indexOf('createRoot(')
  assert.ok(applyAt !== -1)
  assert.ok(createAt !== -1)
  assert.ok(applyAt < createAt)
  resetTheme()
  localStorage.setItem('ui-theme', 'dark')
  assert.equal(applyStoredTheme(), 'dark')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'dark')
  localStorage.setItem('ui-theme', 'light')
  assert.equal(applyStoredTheme(), 'light')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'light')
  resetTheme()
})

test('any other stored value is light', () => {
  resetTheme()
  localStorage.setItem('ui-theme', 'neon')
  assert.equal(applyStoredTheme(), 'light')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'light')
  assert.equal(localStorage.getItem('ui-theme'), 'light')
  resetTheme()
})

test('the theme control switches the stored theme', async () => {
  resetTheme()
  applyTheme('dark')
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(Canvas, { client: quietClient() }))
  })
  const toggle = document.querySelector('[aria-label="Toggle color theme"]')
  assert.ok(toggle instanceof HTMLButtonElement)
  assert.equal(toggle.textContent?.trim(), '')
  assert.equal(toggle.nextElementSibling?.textContent, 'Export')
  assert.equal(toggle.getAttribute('aria-pressed'), 'true')
  assert.ok(toggle.querySelector('circle'))
  assert.ok(document.querySelector('.react-flow__background'))
  assert.ok(document.querySelector('.react-flow__controls'))
  assert.equal(document.querySelector('.react-flow__controls-interactive'), null)
  await act(async () => {
    toggle.click()
  })
  assert.equal(document.documentElement.getAttribute('data-theme'), 'light')
  assert.equal(localStorage.getItem('ui-theme'), 'light')
  assert.equal(toggle.getAttribute('aria-pressed'), 'false')
  assert.equal(toggle.querySelector('circle'), null)
  assert.match(toggle.querySelector('path')?.getAttribute('d') ?? '', /M20 14\.5/)
  await act(async () => {
    root.unmount()
  })
  container.remove()
  resetTheme()
})

test('dark theme sets color-scheme and the decided tokens', () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\[data-theme="dark"\]\s*\{[^}]*color-scheme:\s*dark/)
  assert.match(css, /--bg-canvas:\s*#F8FAFC/)
  assert.match(css, /--accent-primary:\s*#0E6B56/)
  assert.match(css, /--accent-warning:\s*#8A4B08/)
  assert.match(css, /--accent-danger:\s*#8E2A2A/)
  assert.match(css, /--bg-canvas:\s*#09090B/)
  assert.match(css, /--bg-surface:\s*#111113/)
  assert.match(css, /--bg-surface-elevated:\s*#18181B/)
  assert.match(css, /--border-subtle:\s*#27272A/)
  assert.match(css, /--text-primary:\s*#FAFAFA/)
  assert.match(css, /--text-secondary:\s*#A1A1AA/)
  assert.match(css, /--accent-primary:\s*#10B981/)
  assert.match(css, /--accent-warning:\s*#F59E0B/)
  assert.match(css, /--accent-danger:\s*#EF4444/)
  assert.match(css, /--diff-add:\s*rgba\(16,\s*185,\s*129,\s*0\.14\)/)
  assert.match(css, /--diff-del:\s*rgba\(239,\s*68,\s*68,\s*0\.14\)/)
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
  resetTheme()
  applyTheme('light')
  const lightAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent-primary').trim()
  const lightForeground = getComputedStyle(document.documentElement).getPropertyValue('--accent-foreground').trim()
  applyTheme('dark')
  const darkAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent-primary').trim()
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  const raised = getComputedStyle(document.documentElement).getPropertyValue('--raised').trim()
  const secondary = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim()
  const darkCanvas = getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim()
  const chip = document.createElement('span')
  chip.className = 'node-status'
  chip.setAttribute('data-status', 'running')
  const bible = document.createElement('div')
  bible.className = 'bible-control'
  const flow = document.createElement('div')
  flow.className = 'react-flow'
  document.body.append(chip, bible, flow)
  const chipColor = getComputedStyle(chip).color.replace(/\s/g, '')
  const bibleBackground = getComputedStyle(bible).backgroundColor.replace(/\s/g, '')
  const edgeStroke = getComputedStyle(flow).getPropertyValue('--xy-edge-stroke').trim()
  chip.remove()
  bible.remove()
  flow.remove()
  style.remove()
  resetTheme()
  assert.equal(lightAccent, '#0E6B56')
  assert.equal(lightForeground, '#FFFFFF')
  assert.equal(darkAccent, '#10B981')
  assert.equal(accent, '#10B981')
  assert.equal(raised, '#111113')
  assert.equal(darkCanvas, '#09090B')
  assert.notEqual(chipColor, 'rgb(14,107,86)')
  assert.notEqual(bibleBackground, 'rgb(255,255,255)')
  assert.equal(secondary, '#A1A1AA')
  assert.equal(edgeStroke, secondary)
})

test('startup applies a stored dark theme before paint', async () => {
  resetTheme()
  localStorage.setItem('ui-theme', 'dark')
  const root = document.createElement('div')
  root.id = 'root'
  document.body.appendChild(root)
  await import('./main.tsx')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'dark')
  root.remove()
  resetTheme()
})
