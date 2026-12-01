import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { runnerClient } from './api.ts'
import { Canvas } from './canvas.tsx'
import './styles.css'
import { applyStoredTheme } from './theme.ts'

applyStoredTheme()

const root = document.getElementById('root')
if (!root) throw new Error('The page is missing its root element.')

createRoot(root).render(
  <StrictMode>
    <ReactFlowProvider>
      <Canvas client={runnerClient} />
    </ReactFlowProvider>
  </StrictMode>,
)
