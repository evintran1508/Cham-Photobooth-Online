import { validPosePlan } from './posePlan.mjs'
import { normalizeCountdown } from '../src/lib/countdown.mjs'
import { randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const SESSION_TTL_MS = 7 * 24 * 3600 * 1000
const MAX_CELLS = 16
const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const ID_RE = /^[a-z0-9]{10,16}$/

function generateId(length = 12) {
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length]
  }
  return out
}

function normalizeUrlMap(cells, allowedIndices, total) {
  if (!cells || typeof cells !== 'object') {
    throw Object.assign(new Error('cells object required'), { status: 400 })
  }
  const out = {}
  for (const [key, val] of Object.entries(cells)) {
    const idx = Number(key)
    if (
      !Number.isInteger(idx) ||
      idx < 0 ||
      idx >= total ||
      !allowedIndices.includes(idx) ||
      typeof val !== 'string' ||
      (!val.startsWith('/api/uploads/') && !val.startsWith('https://') && !val.startsWith('http://'))
    ) {
      throw Object.assign(new Error(`Invalid cell URL at index ${key}`), { status: 400 })
    }
    out[idx] = val
  }
  if (Object.keys(out).length !== allowedIndices.length) {
    throw Object.assign(new Error('Missing uploaded cells'), { status: 400 })
  }
  return out
}

class SessionConflict extends Error {}

export function createSessionStore({ dataDir, storage, records, ttlMs = SESSION_TTL_MS }) {
  const locks = new Map()

  const filePath = (id) => path.join(dataDir, `${id}.json`)

  async function withLock(id, fn) {
    if (records) {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          return await fn()
        } catch (error) {
          if (!(error instanceof SessionConflict)) throw error
        }
      }
      throw Object.assign(new Error('Session changed. Please try again.'), { status: 409 })
    }

    const prev = locks.get(id) || Promise.resolve()
    let release
    const next = new Promise((res) => {
      release = res
    })
    locks.set(id, next)
    await prev
    try {
      return await fn()
    } finally {
      release()
      if (locks.get(id) === next) {
        locks.delete(id)
      }
    }
  }

  async function readSession(id) {
    if (!ID_RE.test(id)) return null
    if (records) {
      const record = await records.read(id)
      return record && Date.now() < record.value.expiresAt ? record : null
    }
    try {
      const raw = await readFile(filePath(id), 'utf8')
      const session = JSON.parse(raw)
      if (Date.now() > session.expiresAt) return null
      return { value: session }
    } catch {
      return null
    }
  }

  async function writeSession(session, version) {
    if (records) {
      if (!await records.write(session.id, session, session.expiresAt, version)) throw new SessionConflict()
      return
    }
    await mkdir(dataDir, { recursive: true })
    await writeFile(filePath(session.id), JSON.stringify(session), 'utf8')
  }

  async function createDraftSession(input) {
    const cols = Number(input.cols || 1)
    const rows = Number(input.rows || 1)
    const total = Number(input.totalCells || cols * rows)
    if (!Number.isInteger(total) || total < 2 || total > MAX_CELLS) {
      throw Object.assign(new Error('Invalid layout grid'), { status: 400 })
    }
    const aCells = Array.isArray(input.aCells) ? input.aCells.map(Number) : []
    if (
      aCells.length < 1 ||
      aCells.length >= total ||
      new Set(aCells).size !== aCells.length ||
      aCells.some((idx) => !Number.isInteger(idx) || idx < 0 || idx >= total)
    ) {
      throw Object.assign(new Error('Invalid aCells selection'), { status: 400 })
    }

    const id = generateId(12)
    const contentType = input.contentType === 'image/webp' ? 'image/webp' : 'image/jpeg'
    const ext = contentType === 'image/webp' ? 'webp' : 'jpg'

    const uploadUrls = Object.fromEntries(await Promise.all(aCells.map(async (idx) => [
      idx, await storage.createUploadSlot(id, `a-${idx}.${ext}`, contentType),
    ])))

    const now = Date.now()
    const session = {
      id,
      layoutId: String(input.layoutId || '1x4').slice(0, 20),
      frameId: String(input.frameId || 'solid-white').slice(0, 40),
      cols,
      rows,
      totalCells: total,
      filterId: String(input.filterId || 'none').slice(0, 30),
      countdown: normalizeCountdown(input.countdown),
      ...(validPosePlan(input.posePlan, total) ? { posePlan: input.posePlan } : {}),
      aCells: [...aCells].sort((a, b) => a - b),
      cells: {},
      status: 'draft',
      createdAt: now,
      expiresAt: now + ttlMs,
    }

    await writeSession(session)
    return { id, uploadUrls, session }
  }

  async function finalizeSessionA(id, cellsMap) {
    return withLock(id, async () => {
      const { value: session, version } = (await readSession(id)) ?? {}
      if (!session) throw Object.assign(new Error('Session not found'), { status: 404 })
      if (session.status !== 'draft') {
        throw Object.assign(new Error('Session already published'), { status: 409 })
      }
      const total = session.totalCells || session.cols * session.rows
      session.cells = normalizeUrlMap(cellsMap, session.aCells, total)
      await storage.verifyPhotos?.(session.id, session.cells, 'a')
      session.status = 'waiting_b'
      await writeSession(session, version)
      return session
    })
  }

  async function getSession(id) {
    const session = (await readSession(id))?.value
    if (!session || session.status === 'draft') return null
    return session
  }

  async function requestUploadUrlsB(id, contentType = 'image/jpeg') {
    const session = (await readSession(id))?.value
    if (!session || session.status === 'draft') {
      throw Object.assign(new Error('Session not found'), { status: 404 })
    }
    const total = session.totalCells || session.cols * session.rows
    const bCells = Array.from({ length: total }, (_, i) => i).filter((i) => !session.aCells.includes(i))
    const validType = contentType === 'image/webp' ? 'image/webp' : 'image/jpeg'
    const ext = validType === 'image/webp' ? 'webp' : 'jpg'
    const nonce = randomBytes(4).toString('hex')

    const uploadUrls = Object.fromEntries(await Promise.all(bCells.map(async (idx) => [
      idx, await storage.createUploadSlot(id, `b-${nonce}-${idx}.${ext}`, validType),
    ])))
    return { bCells, uploadUrls }
  }

  async function completeSessionB(id, bCellsMap) {
    return withLock(id, async () => {
      const { value: session, version } = (await readSession(id)) ?? {}
      if (!session || session.status === 'draft') {
        throw Object.assign(new Error('Session not found'), { status: 404 })
      }
      const total = session.totalCells || session.cols * session.rows
      const bIndices = Array.from({ length: total }, (_, i) => i).filter((i) => !session.aCells.includes(i))
      const normalizedB = normalizeUrlMap(bCellsMap, bIndices, total)
      if (session.status === 'completed' && bIndices.every((idx) => session.cells[idx] === normalizedB[idx])) {
        return { session, forked: false }
      }
      await storage.verifyPhotos?.(session.id, normalizedB, 'b')

      if (session.status === 'waiting_b') {
        session.cells = { ...session.cells, ...normalizedB }
        session.status = 'completed'
        session.completedAt = Date.now()
        await writeSession(session, version)
        return { session, forked: false }
      }

      // Concurrent Person B arrived after session was already completed -> fork a new session
      const aOnlyCells = {}
      for (const idx of session.aCells) {
        aOnlyCells[idx] = session.cells[idx]
      }
      const forkedId = generateId(12)
      const cells = { ...aOnlyCells, ...normalizedB }
      const forkedSession = {
        ...session,
        id: forkedId,
        forkedFrom: session.id,
        cells: storage.copyForkPhotos ? await storage.copyForkPhotos(cells, session.id, forkedId) : cells,
        status: 'completed',
        createdAt: Date.now(),
        completedAt: Date.now(),
        expiresAt: Date.now() + ttlMs,
      }
      await writeSession(forkedSession)
      return { session: forkedSession, forked: true }
    })
  }

  async function cleanupExpired() {
    try {
      const files = await readdir(dataDir)
      const now = Date.now()
      for (const f of files) {
        if (!f.endsWith('.json')) continue
        const p = path.join(dataDir, f)
        const info = await stat(p)
        if (now - info.mtimeMs > ttlMs) {
          await rm(p, { force: true })
        }
      }
    } catch {
      // dataDir may not exist yet
    }
    await storage.cleanupExpired(ttlMs)
  }

  return {
    createDraftSession,
    finalizeSessionA,
    getSession,
    requestUploadUrlsB,
    completeSessionB,
    cleanupExpired,
  }
}
