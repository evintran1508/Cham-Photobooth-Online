import { BlobNotFoundError, copy, get, head, issueSignedToken, presignUrl } from '@vercel/blob'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const photoRoute = /^\/api\/uploads\/([a-z0-9]{10,16})\/(a-\d+|b-[a-f0-9]{8}-\d+)\.(jpg|webp)$/
const ttlDays = 7

export function createBlobStorage({ token, maxUploadBytes }) {
  const access = 'private'
  const pathname = (id, filename) => `relay/photos/${id}/${filename}`
  const photoUrl = (id, filename) => `/api/uploads/${id}/${filename}`

  return {
    mode: 'blob',
    async createUploadSlot(id, filename, contentType) {
      const path = pathname(id, filename)
      const validUntil = Date.now() + 5 * 60 * 1000
      const limits = { validUntil, allowedContentTypes: [contentType], maximumSizeInBytes: maxUploadBytes }
      const credentials = await issueSignedToken({ token, pathname: path, operations: ['put'], ...limits })
      const { presignedUrl } = await presignUrl(credentials, {
        operation: 'put', pathname: path, access, ttlDays, ...limits,
      })
      return { uploadUrl: presignedUrl, publicUrl: photoUrl(id, filename), contentType }
    },
    async handleLocalUpload() {
      return false
    },
    async handleLocalServe(id, filename, _req, res) {
      const url = photoUrl(id, filename)
      const photo = photoRoute.test(url) && await get(pathname(id, filename), { token, access })
      if (!photo?.stream) return false

      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Cache-Control', 'private, no-store')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Content-Type', filename.endsWith('.webp') ? 'image/webp' : 'image/jpeg')
      await pipeline(Readable.fromWeb(photo.stream), res)
      return true
    },
    async verifyPhotos(id, cells, role) {
      await Promise.all(Object.entries(cells).map(async ([cell, url]) => {
        const match = photoRoute.exec(url)
        if (!match || match[1] !== id || !match[2].startsWith(`${role}-`) || !match[2].endsWith(`-${cell}`)) {
          throw Object.assign(new Error('Invalid relay photo'), { status: 400 })
        }
        try {
          await head(pathname(id, `${match[2]}.${match[3]}`), { token })
        } catch (error) {
          if (!(error instanceof BlobNotFoundError)) throw error
          throw Object.assign(new Error('Relay photo upload is missing'), { status: 409 })
        }
      }))
    },
    async copyForkPhotos(cells, sourceId, forkId) {
      const entries = await Promise.all(Object.entries(cells).map(async ([cell, url]) => {
        const match = photoRoute.exec(url)
        if (!match || match[1] !== sourceId) {
          throw Object.assign(new Error('Invalid relay photo'), { status: 400 })
        }
        const filename = `${match[2]}.${match[3]}`
        await copy(pathname(sourceId, filename), pathname(forkId, filename), { token, access, ttlDays })
        return [cell, photoUrl(forkId, filename)]
      }))
      return Object.fromEntries(entries)
    },
    async cleanupExpired() {
      // Blob expires each photo automatically.
    },
  }
}
