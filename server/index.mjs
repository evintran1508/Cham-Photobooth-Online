import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Emitter } from '@socket.io/redis-emitter'
import { createSessionStore } from './sessionStore.mjs'
import { createExportStore } from './extraStores.mjs'
import { attachSocketServer } from './socketServer.mjs'
import { createStorage } from './storage.mjs'
import { createRedisRecords, getRedis, SOCKET_REDIS_KEY } from './redis.mjs'
import { createRateLimiter, getClientIp } from './rateLimit.mjs'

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
  let body = {}
  try {
    if (chunks.length) body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 })
  }
  if (!body || typeof body !== 'object') {
    throw Object.assign(new Error('JSON object required'), { status: 400 })
  }
  return body
}

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]

const RESTRICTED_ICE_PORT_RE = /^(?:stuns?|turns?):(?:\/\/)?(?:\[[^\]]+\]|[^/?#:]+):53(?:$|\?)/i

function hasTurnUrl(servers) {
  return servers.some((entry) => {
    const urls = Array.isArray(entry?.urls) ? entry.urls : [entry?.urls]
    return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u))
  })
}

export function sanitizeIceServers(servers) {
  if (!Array.isArray(servers)) return []
  const seenStunUrls = new Set()
  const result = []

  for (const entry of servers) {
    if (!entry || typeof entry !== 'object') continue
    const isArrayInput = Array.isArray(entry.urls)
    const rawUrls = isArrayInput ? entry.urls : [entry.urls]
    const hasAuth = Boolean(entry.username || entry.credential)
    const seenInEntry = new Set()
    const kept = []

    for (const raw of rawUrls) {
      if (typeof raw !== 'string') continue
      const url = raw.trim()
      if (!url || RESTRICTED_ICE_PORT_RE.test(url)) continue
      if (seenInEntry.has(url)) continue
      if (!hasAuth && seenStunUrls.has(url)) continue
      seenInEntry.add(url)
      if (!hasAuth) seenStunUrls.add(url)
      kept.push(url)
    }

    if (kept.length === 0) continue

    const sanitized = { urls: isArrayInput ? kept : kept[0] }
    if (entry.username !== undefined) sanitized.username = entry.username
    if (entry.credential !== undefined) sanitized.credential = entry.credential
    if (entry.credentialType !== undefined) sanitized.credentialType = entry.credentialType
    result.push(sanitized)
  }

  return result
}

export async function resolveIceServers({ env = process.env, fetchImpl = fetch } = {}) {
  // 1. Cloudflare Realtime TURN (1,000 GB/month free tier)
  const cfKeyId = env.CLOUDFLARE_TURN_KEY_ID?.trim()
  const cfToken = env.CLOUDFLARE_TURN_API_TOKEN?.trim()
  if (cfKeyId && cfToken) {
    try {
      const r = await fetchImpl(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfKeyId)}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 86400 }),
          signal: AbortSignal.timeout(4500),
        },
      )
      if (r.ok) {
        const data = await r.json()
        const list = Array.isArray(data?.iceServers)
          ? data.iceServers
          : data?.iceServers
            ? [data.iceServers]
            : []
        if (list.length > 0) {
          const merged = sanitizeIceServers([...DEFAULT_STUN_SERVERS, ...list])
          if (merged.length > 0) {
            return { iceServers: merged, hasTurn: hasTurnUrl(merged), provider: 'cloudflare' }
          }
        }
      } else {
        console.error('Cloudflare TURN fetch failed:', r.status)
      }
    } catch (err) {
      console.error('Cloudflare TURN fetch error:', err?.name || 'Error')
    }
  }

  // 2. Metered TURN (20 GB/month free tier)
  const meteredDomain = env.METERED_TURN_DOMAIN?.trim()
  const meteredKey = env.METERED_TURN_API_KEY?.trim()
  if (meteredDomain && meteredKey) {
    try {
      const host = meteredDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
      const r = await fetchImpl(
        `https://${host}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
        { signal: AbortSignal.timeout(4500) },
      )
      if (r.ok) {
        const list = await r.json()
        if (Array.isArray(list) && list.length > 0) {
          const merged = sanitizeIceServers([...DEFAULT_STUN_SERVERS, ...list])
          if (merged.length > 0) {
            return { iceServers: merged, hasTurn: hasTurnUrl(merged), provider: 'metered' }
          }
        }
      } else {
        console.error('Metered TURN fetch failed:', r.status)
      }
    } catch (err) {
      console.error('Metered TURN fetch error:', err?.name || 'Error')
    }
  }

  // 3. Static server-side ICE_SERVERS_JSON
  const rawJson = env.ICE_SERVERS_JSON?.trim()
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson)
      if (Array.isArray(parsed) && parsed.length > 0) {
        const sanitized = sanitizeIceServers(parsed)
        if (sanitized.length > 0) {
          return { iceServers: sanitized, hasTurn: hasTurnUrl(sanitized), provider: 'custom' }
        }
      }
    } catch {
      // fall through to default STUN
    }
  }

  return { iceServers: DEFAULT_STUN_SERVERS, hasTurn: false, provider: 'stun-only' }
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
    options.dataDir || (isVercel ? path.join(os.tmpdir(), 'cham-data') : path.join(__dirname, 'data'))
  const uploadsDir =
    options.uploadsDir ||
    (isVercel ? path.join(os.tmpdir(), 'cham-uploads') : path.join(__dirname, 'uploads'))
  const distDir = options.distDir || path.join(ROOT_DIR, 'dist')
  const shouldAttachSocket = options.attachSocket ?? true
  const shouldServeStatic = options.serveStatic ?? !isVercel
  const shouldEnableCleanup = options.enableCleanupTimer ?? !isVercel

  const storage = createStorage({ uploadsDir, forceLocal: options.forceLocal })
  const redis = options.forceLocal ? undefined : getRedis()
  const records = redis && createRedisRecords(redis, 'cham:relay:')
  const exportRecords = redis && createRedisRecords(redis, 'cham:export:')
  const store = createSessionStore({ dataDir, storage, records })
  const exportStore = createExportStore({
    dataDir: path.join(dataDir, 'exports'),
    storage,
    records: exportRecords,
  })
  const sessionCreateLimiter = createRateLimiter(
    options.rateLimits?.sessionCreate ?? { windowMs: 60_000, max: 30 },
  )
  const uploadWriteLimiter = createRateLimiter(
    options.rateLimits?.uploadWrite ?? { windowMs: 60_000, max: 120 },
  )

  function enforceRateLimit(limiter, req, res) {
    const result = limiter.check(getClientIp(req))
    if (result.ok) return true
    res.setHeader('Retry-After', String(result.retryAfterSec))
    sendJson(res, 429, { error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.' })
    return false
  }

  let cleanupTimer = null
  if (shouldEnableCleanup && !records) {
    store.cleanupExpired()
    exportStore.cleanupExpired()
    cleanupTimer = setInterval(() => {
      store.cleanupExpired()
      exportStore.cleanupExpired()
    }, 3600 * 1000)
    cleanupTimer.unref()
  }

  let notifyRelayCompleted = async (session) => {
    if (!redis) return
    let published
    const emitter = new Emitter({
      publish(channel, message) {
        published = redis.publish(channel, message)
      },
    }, { key: SOCKET_REDIS_KEY })
    emitter.to(`relay:${session.id}`).emit('relay:completed', session)
    await published
  }

  const httpServer = createServer(async (req, res) => {
    let pathname
    try {
      ;({ pathname } = new URL(req.url ?? '/', 'http://localhost'))
    } catch {
      return sendJson(res, 400, { error: 'Invalid URL' })
    }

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
        return sendJson(res, 200, { ok: true, storageMode: storage.mode, sessionMode: records ? 'redis' : 'local' })
      }

      if (pathname === '/api/ice-servers' && req.method === 'GET') {
        const config = await resolveIceServers()
        res.setHeader('Cache-Control', 'no-store')
        return sendJson(res, 200, config)
      }

      if (process.env.VERCEL_ENV === 'production' && !options.forceLocal &&
          (!records || storage.mode !== 'blob') &&
          (pathname.startsWith('/api/sessions') ||
            pathname.startsWith('/api/uploads/') ||
            pathname.startsWith('/api/exports'))) {
        return sendJson(res, 503, { error: 'Relay storage is temporarily unavailable' })
      }

      // PUT /api/uploads/:token
      const uploadPutMatch = pathname.match(/^\/api\/uploads\/([^/]+)$/)
      if (uploadPutMatch && req.method === 'PUT') {
        if (!enforceRateLimit(uploadWriteLimiter, req, res)) return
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
        if (!enforceRateLimit(sessionCreateLimiter, req, res)) return
        const body = await readJsonBody(req)
        const draft = await store.createDraftSession(body)
        return sendJson(res, 201, { id: draft.id, uploadUrls: draft.uploadUrls })
      }

      // POST /api/sessions/:id/publish -> finalize A's uploads
      const publishMatch = pathname.match(/^\/api\/sessions\/([a-z0-9]+)\/publish$/)
      if (publishMatch && req.method === 'POST') {
        if (!enforceRateLimit(uploadWriteLimiter, req, res)) return
        const body = await readJsonBody(req)
        const session = await store.finalizeSessionA(publishMatch[1], body.cells)
        return sendJson(res, 200, { id: session.id, status: session.status })
      }

      // POST /api/sessions/:id/b-uploads -> allocate upload URLs for B
      const bUploadMatch = pathname.match(/^\/api\/sessions\/([a-z0-9]+)\/b-uploads$/)
      if (bUploadMatch && req.method === 'POST') {
        if (!enforceRateLimit(sessionCreateLimiter, req, res)) return
        const body = await readJsonBody(req)
        const result = await store.requestUploadUrlsB(bUploadMatch[1], body.contentType)
        return sendJson(res, 200, result)
      }

      // POST /api/sessions/:id/complete -> atomic completion or fork
      const completeMatch = pathname.match(/^\/api\/sessions\/([a-z0-9]+)\/complete$/)
      if (completeMatch && req.method === 'POST') {
        if (!enforceRateLimit(uploadWriteLimiter, req, res)) return
        const body = await readJsonBody(req)
        const result = await store.completeSessionB(completeMatch[1], body.cells)
        if (!result.forked) {
          try {
            await notifyRelayCompleted(result.session)
          } catch (error) {
            console.error('Relay notification failed:', error.name)
          }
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

      // POST /api/exports -> allocate 24h QR download slots
      if (pathname === '/api/exports' && req.method === 'POST') {
        if (!enforceRateLimit(sessionCreateLimiter, req, res)) return
        const body = await readJsonBody(req)
        const created = await exportStore.createExport(body)
        return sendJson(res, 201, created)
      }

      // POST /api/exports/:id/publish
      const expPubMatch = pathname.match(/^\/api\/exports\/([a-z0-9]+)\/publish$/)
      if (expPubMatch && req.method === 'POST') {
        if (!enforceRateLimit(uploadWriteLimiter, req, res)) return
        const body = await readJsonBody(req)
        const rec = await exportStore.publishExport(expPubMatch[1], body)
        return sendJson(res, 200, rec)
      }

      // GET /api/exports/:id
      const expGetMatch = pathname.match(/^\/api\/exports\/([a-z0-9]+)$/)
      if (expGetMatch && req.method === 'GET') {
        const rec = await exportStore.getExport(expGetMatch[1])
        if (!rec) return sendJson(res, 404, { error: 'Export not found or expired' })
        return sendJson(res, 200, rec)
      }

      if (pathname.startsWith('/api/') || !shouldServeStatic) {
        return sendJson(res, 404, { error: pathname.startsWith('/api/') ? 'API route not found' : 'Not found' })
      }

      // Static SPA fallback for built production bundle
      await serveStaticDist(distDir, pathname, res)
    } catch (err) {
      if (res.headersSent || res.destroyed) return res.destroy()
      if (err?.status) return sendJson(res, err.status, { error: err.message })
      console.error('Photobooth API error:', err?.name)
      return sendJson(res, 500, { error: 'Internal server error' })
    }
  })

  const socketBundle = shouldAttachSocket
    ? attachSocketServer(httpServer, { redis, rateLimits: options.rateLimits?.socket })
    : null
  if (socketBundle) {
    notifyRelayCompleted = socketBundle.notifyRelayCompleted
  }

  return {
    httpServer,
    io: socketBundle?.io ?? null,
    store,
    storage,
    close: async () => {
      if (cleanupTimer) clearInterval(cleanupTimer)
      if (socketBundle) {
        await socketBundle.io.close()
        await socketBundle.closeSubscriber()
        return
      }
      await new Promise((resolve) => httpServer.close(resolve))
    },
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
