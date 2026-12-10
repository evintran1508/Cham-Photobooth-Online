import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js')

const serverProc = spawn(process.execPath, [path.join(__dirname, 'index.mjs')], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, PORT: process.env.PORT || '3001' },
})

const viteProc = spawn(process.execPath, [viteBin], {
  cwd: rootDir,
  stdio: 'inherit',
  env: process.env,
})

let exiting = false
function shutdown(code = 0) {
  if (exiting) return
  exiting = true
  serverProc.kill()
  viteProc.kill()
  process.exit(code)
}

serverProc.on('exit', (code) => shutdown(code ?? 0))
viteProc.on('exit', (code) => shutdown(code ?? 0))
process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
