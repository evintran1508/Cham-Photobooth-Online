import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSessionStore } from './sessionStore.mjs'
import { attachSocketServer } from './socketServer.mjs'
import { createStorage } from './storage.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.mjs', 'application/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.json', 'application/json; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.mp3', 'audio/mpeg'],
])

async function readJsonBody(req, maxBytes = 512 * 1024) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) {
      throw Object.assign(new Error('Payload too large'), { status: 413 })
    }
    chunks.push(chunk)
  }
  try {
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 })
  }
}

function sendJson(res, status, data) {
  res.statusCode = status
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

async function serveStaticDist(distDir, pathname, res) {
  const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
  const candidate = path.resolve(distDir, safeRel)
  if (!candidate.startsWith(distDir)) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }

  let target = candidate
  try {
    const info = await stat(target)
    if (info.isDirectory()) target = path.join(distDir, 'index.html')
  } catch {
    target = path.join(distDir, 'index.html')
  }

  try {
    const buf = await readFile(target)
    const ext = path.extname(target).toLowerCase()
    res.statusCode = 200
    res.setHeader('Content-Type', MIME_TYPES.get(ext) || 'application/octet-stream')
    res.end(buf)
  } catch {
    res.statusCode = 404
    res.end('Not found')
  }
}

export function createPhotoboothServer(options = {}) {
  const isVercel = Boolean(process.env.VERCEL)
  const dataDir =
    options.dataDir || (isVercel ? path.join(os.tmpdir(), 'snapora-data') : path.join(__dirname, 'data'))
  const uploadsDir =
    options.uploadsDir ||
    (isVercel ? path.join(os.tmpdir(), 'snapora-uploads') : path.join(__dirname, 'uploads'))
  const distDir = options.distDir || path.join(ROOT_DIR, 'dist')
  const shouldAttachSocket = options.attachSocket ?? true
  const shouldServeStatic = options.serveStatic ?? !isVercel
  const shouldEnableCleanup = options.enableCleanupTimer ?? !isVercel

  const storage = createStorage({ uploadsDir, forceLocal: options.forceLocal })
  const store = createSessionStore({ dataDir, storage })

  let cleanupTimer = null
  if (shouldEnableCleanup) {
    store.cleanupExpired()
    cleanupTimer = setInterval(() => {
      store.cleanupExpired()
    }, 3600 * 1000)
    cleanupTimer.unref()
  }

  let notifyRelayCompleted = () => {}

  const httpServer = createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://localhost')
    const { pathname } = reqUrl

    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      res.end()
      return
    }

    try {
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, storageMode: storage.mode })
      }

      // PUT /api/uploads/:token
      const uploadPutMatch = pathname.match(/^\/api\/uploads\/([^/]+)$/)
      if (uploadPutMatch && req.method === 'PUT') {
        const handled = await storage.handleLocalUpload(uploadPutMatch[1], req, res)
        if (handled) return
      }

      // GET /api/uploads/:sessionId/:filename
      const uploadGetMatch = pathname.match(/^\/api\/uploads\/([^/]+)\/([^/]+)$/)
      if (uploadGetMatch && req.method === 'GET') {
        const handled = await storage.handleLocalServe(uploadGetMatch[1], uploadGetMatch[2], req, res)
        if (handled) return
      }

      // POST /api/sessions -> create draft + upload URLs
      if (pathname === '/api/sessions' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const draft = await store.createDraftSession(body)
        return sendJson(res, 201, { id: draft.id, uploadUrls: draft.uploadUrls })
      }

      // POST /api/sessions/:id/publish -> finalize A's uploads
      const publishMatch = pathname.match(/^\/api\/sessions\/([a-z0-9]+)\/publish$/)
      if (publishMatch && req.method === 'POST') {
        const body = await readJsonBody(req)
        const session = await store.finalizeSessionA(publishMatch[1], body.cells)
        return sendJson(res, 200, { id: session.id, status: session.status })
      }

      // POST /api/sessions/:id/b-uploads -> allocate upload URLs for B
      const bUploadMatch = pathname.match(/^\/api\/sessions\/([a-z0-9]+)\/b-uploads$/)
      if (bUploadMatch && req.method === 'POST') {
        const body = await readJsonBody(req)
        const result = await store.requestUploadUrlsB(bUploadMatch[1], body.contentType)
        return sendJson(res, 200, result)
      }

      // POST /api/sessions/:id/complete -> atomic completion or fork
      const completeMatch = pathname.match(/^\/api\/sessions\/([a-z0-9]+)\/complete$/)
      if (completeMatch && req.method === 'POST') {
        const body = await readJsonBody(req)
        const result = await store.completeSessionB(completeMatch[1], body.cells)
        if (!result.forked) {
          notifyRelayCompleted(result.session)
        }
        return sendJson(res, 200, result)
      }

      // GET /api/sessions/:id
      const getMatch = pathname.match(/^\/api\/sessions\/([a-z0-9]+)$/)
      if (getMatch && req.method === 'GET') {
        const session = await store.getSession(getMatch[1])
        if (!session) return sendJson(res, 404, { error: 'Session not found' })
        return sendJson(res, 200, session)
      }

      if (pathname.startsWith('/api/') || !shouldServeStatic) {
        return sendJson(res, 404, { error: pathname.startsWith('/api/') ? 'API route not found' : 'Not found' })
      }

      // Static SPA fallback for built production bundle
      await serveStaticDist(distDir, pathname, res)
    } catch (err) {
      return sendJson(res, err?.status || 500, { error: err?.message || 'Internal server error' })
    }
  })

  const socketBundle = shouldAttachSocket ? attachSocketServer(httpServer) : null
  if (socketBundle) {
    notifyRelayCompleted = socketBundle.notifyRelayCompleted
  }

  return {
    httpServer,
    io: socketBundle?.io ?? null,
    store,
    storage,
    close: () =>
      new Promise((resolve) => {
        if (cleanupTimer) clearInterval(cleanupTimer)
        if (socketBundle) socketBundle.io.close()
        httpServer.close(() => resolve())
      }),
  }
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isEntrypoint) {
  const port = Number(process.env.PORT || 3001)
  const app = createPhotoboothServer()
  app.httpServer.listen(port, () => {
    console.log(`[photobooth-server] listening on http://127.0.0.1:${port}`)
  })
}
