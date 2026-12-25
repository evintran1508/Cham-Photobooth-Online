import { randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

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

function isValidMediaUrl(url, id, storageMode) {
  if (typeof url !== 'string' || !url) return false
  return url.startsWith(`/api/uploads/${id}/`) || (storageMode === 's3' && url.startsWith('https://'))
}

export function createExportStore({ dataDir, storage, records, ttlMs = 24 * 3600 * 1000 }) {
  const filePath = (id) => path.join(dataDir, `${id}.json`)

  async function read(id) {
    if (!ID_RE.test(id)) return null
    if (records) {
      const rec = await records.read(id)
      return rec && Date.now() < rec.value.expiresAt ? rec : null
    }
    try {
      const raw = await readFile(filePath(id), 'utf8')
      const value = JSON.parse(raw)
      if (!value || Date.now() > value.expiresAt) return null
      return { value }
    } catch {
      return null
    }
  }

  async function write(value, version) {
    if (records) {
      if (!await records.write(value.id, value, value.expiresAt, version)) {
        throw Object.assign(new Error('Export changed. Please try again.'), { status: 409 })
      }
      return
    }
    await mkdir(dataDir, { recursive: true })
    await writeFile(filePath(value.id), JSON.stringify(value), 'utf8')
  }

  return {
    async createExport(input = {}) {
      const id = generateId(12)
      const hasVideo = Boolean(input.hasVideo)
      const videoContentType = input.videoContentType === 'video/webm' ? 'video/webm' : 'video/mp4'
      const videoExt = videoContentType === 'video/webm' ? 'webm' : 'mp4'

      const imageSlot = await storage.createUploadSlot(id, 'exp-strip.png', 'image/png', 1)
      const videoSlot = hasVideo
        ? await storage.createUploadSlot(id, `exp-video.${videoExt}`, videoContentType, 1)
        : null

      const now = Date.now()
      const record = {
        id,
        status: 'draft',
        imageUrl: null,
        videoUrl: null,
        videoExt: hasVideo ? videoExt : null,
        createdAt: now,
        expiresAt: now + ttlMs,
      }
      await write(record)
      return {
        id,
        expiresAt: record.expiresAt,
        uploadUrls: {
          image: imageSlot,
          ...(videoSlot ? { video: videoSlot } : {}),
        },
      }
    },

    async publishExport(id, body = {}) {
      const { value: rec, version } = (await read(id)) ?? {}
      if (!rec) throw Object.assign(new Error('Export not found'), { status: 404 })
      if (!isValidMediaUrl(body.imageUrl, id, storage.mode)) {
        throw Object.assign(new Error('Invalid image URL'), { status: 400 })
      }
      if (body.videoUrl && !isValidMediaUrl(body.videoUrl, id, storage.mode)) {
        throw Object.assign(new Error('Invalid video URL'), { status: 400 })
      }
      rec.imageUrl = body.imageUrl
      rec.videoUrl = body.videoUrl || null
      rec.status = 'ready'
      await write(rec, version)
      return rec
    },

    async getExport(id) {
      const rec = (await read(id))?.value
      if (!rec || rec.status !== 'ready') return null
      return rec
    },

    async cleanupExpired() {
      if (records) return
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
        // Directory may not exist yet
      }
    },
  }
}
