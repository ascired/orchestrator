import { spawn } from 'node:child_process'
import { createConnection } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'

const workerUrl = process.env.ORCHESTRATOR_WORKER_BASE_URL?.trim() || 'http://127.0.0.1:9090'
let url
try {
  url = new URL(workerUrl)
} catch {
  console.error('ORCHESTRATOR_WORKER_BASE_URL is not a URL.')
  process.exit(1)
}

const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80))
const host = url.hostname
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('ORCHESTRATOR_WORKER_BASE_URL has no usable port.')
  process.exit(1)
}

let worker = null
let runner = null
let stopping = false

function stop(code) {
  if (stopping) return
  stopping = true
  if (worker && worker.exitCode === null && !worker.killed) worker.kill()
  if (runner && runner.exitCode === null && !runner.killed) runner.kill()
  process.exit(code)
}

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

function portOpen() {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port })
    const done = (open) => {
      socket.removeAllListeners()
      socket.destroy()
      resolve(open)
    }
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
  })
}

if (!(await portOpen())) {
  worker = spawn('uv', ['run', '--directory', 'apps/worker', 'python', '-m', 'worker'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      ORCHESTRATOR_WORKER_HOST: host,
      ORCHESTRATOR_WORKER_PORT: String(port),
    },
  })
  worker.on('exit', (code) => {
    if (!stopping && (runner === null || runner.exitCode === null)) {
      console.error('The geometry worker stopped.')
      stop(code ?? 1)
    }
  })

  const deadline = Date.now() + 120_000
  let up = false
  while (Date.now() < deadline) {
    if (worker.exitCode !== null) break
    if (await portOpen()) {
      up = true
      break
    }
    await delay(200)
  }
  if (!up) {
    console.error('The geometry worker did not start.')
    stop(1)
  }
}

runner = spawn(process.execPath, ['src/server.ts'], {
  cwd: 'apps/runner',
  stdio: 'inherit',
  env: { ...process.env, ORCHESTRATOR_WORKER_BASE_URL: workerUrl },
})
runner.on('exit', (code) => stop(code ?? 0))
