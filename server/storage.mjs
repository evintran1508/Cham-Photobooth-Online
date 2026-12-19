import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createBlobStorage } from './blobStorage.mjs'

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024
const ALLOWED_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/png', 'png'],
  ['video/mp4', 'mp4'],
  ['video/webm', 'webm'],
])
const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/

export function detectImageMime(buf) {
  if (!buf || buf.length < 3) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

export function detectMediaMime(buf) {
  const imageMime = detectImageMime(buf)
  if (imageMime) return imageMime
  if (!buf || buf.length < 12) return null
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'video/mp4'
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return 'video/webm'
  }
  return null
}

async function readBinaryBody(req, maxBytes = MAX_UPLOAD_BYTES) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) {
      throw Object.assign(new Error('File exceeds 12MB limit'), { status: 413 })
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function hmacSign(secret, payload) {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

function signToken(secret, data) {
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url')
  const sig = hmacSign(secret, encoded)
  return `${encoded}.${sig}`
}

function verifyToken(secret, token) {
  const parts = String(token || '').split('.')
  if (parts.length !== 2) return null
  const [encoded, sig] = parts
  const expected = hmacSign(secret, encoded)
  const a = Buffer.from(sig, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null
    return parsed
  } catch {
    return null
  }
}

/**
 * Storage abstraction supporting LocalBlobStorage (default) and S3/R2 SigV4 Presigned URLs
 * when S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY are provided.
 */
export function createStorage(options = {}) {
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN
  if (blobToken && !options.forceLocal) {
    return createBlobStorage({ token: blobToken, maxUploadBytes: MAX_UPLOAD_BYTES })
  }

  const uploadsDir = options.uploadsDir
  const secret = options.secret || process.env.UPLOAD_SIGNING_SECRET || randomBytes(32).toString('hex')

  const s3Endpoint = process.env.S3_ENDPOINT
  const s3Bucket = process.env.S3_BUCKET
  const s3AccessKey = process.env.S3_ACCESS_KEY_ID
  const s3SecretKey = process.env.S3_SECRET_ACCESS_KEY
  const s3Region = process.env.S3_REGION || 'auto'
  const s3PublicBase = process.env.S3_PUBLIC_URL || ''

  const useS3 = Boolean(s3Endpoint && s3Bucket && s3AccessKey && s3SecretKey && !options.forceLocal)

  if (useS3) {
    // Dynamic import of node:crypto createHash for SigV4 presigned URLs
    const signS3Url = async (method, key, expiresSec = 300) => {
      const { createHash } = await import('node:crypto')
      const hash = (val) => createHash('sha256').update(val).digest('hex')
      const hmac = (k, val) => createHmac('sha256', k).update(val).digest()

      const endpointUrl = new URL(s3Endpoint)
      const now = new Date()
      const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
      const dateStamp = amzDate.slice(0, 8)
      const credentialScope = `${dateStamp}/${s3Region}/s3/aws4_request`
      const cleanPath = `/${s3Bucket}/${key}`.replace(/\/+/g, '/')

      const params = new URLSearchParams({
        'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
        'X-Amz-Credential': `${s3AccessKey}/${credentialScope}`,
        'X-Amz-Date': amzDate,
        'X-Amz-Expires': String(expiresSec),
        'X-Amz-SignedHeaders': 'host',
      })
      params.sort()

      const canonicalRequest = [
        method,
        cleanPath,
        params.toString(),
        `host:${endpointUrl.host}\n`,
        'host',
        'UNSIGNED-PAYLOAD',
      ].join('\n')

      const stringToSign = [
        'AWS4-HMAC-SHA256',
        amzDate,
        credentialScope,
        hash(canonicalRequest),
      ].join('\n')

      const kDate = hmac(`AWS4${s3SecretKey}`, dateStamp)
      const kRegion = hmac(kDate, s3Region)
      const kService = hmac(kRegion, 's3')
      const kSigning = hmac(kService, 'aws4_request')
      const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex')

      params.set('X-Amz-Signature', signature)
      return `${endpointUrl.origin}${cleanPath}?${params.toString()}`
    }

    return {
      mode: 's3',
      async createUploadSlot(sessionId, filename, contentType = 'image/jpeg') {
        if (!ALLOWED_TYPES.has(contentType)) {
          throw Object.assign(new Error('Unsupported content type'), { status: 400 })
        }
        const key = `sessions/${sessionId}/${filename}`
        const uploadUrl = await signS3Url('PUT', key, 300)
        const publicUrl = s3PublicBase
          ? `${s3PublicBase.replace(/\/$/, '')}/${key}`
          : await signS3Url('GET', key, 7 * 24 * 3600)
        return { uploadUrl, publicUrl, contentType }
      },
      async handleLocalUpload() {
        return false
      },
      async handleLocalServe() {
        return false
      },
      async cleanupExpired() {
        // Handled by S3/R2 Bucket Lifecycle Rules
      },
    }
  }

  return {
    mode: 'local',
    async createUploadSlot(sessionId, filename, contentType = 'image/jpeg') {
      if (!ALLOWED_TYPES.has(contentType)) {
        throw Object.assign(new Error('Unsupported content type'), { status: 400 })
      }
      if (!SAFE_SEGMENT_RE.test(sessionId) || !SAFE_SEGMENT_RE.test(filename)) {
        throw Object.assign(new Error('Invalid file identifier'), { status: 400 })
      }
      const token = signToken(secret, {
        sessionId,
        filename,
        contentType,
        exp: Date.now() + 5 * 60 * 1000,
      })
      return {
        uploadUrl: `/api/uploads/${token}`,
        publicUrl: `/api/uploads/${sessionId}/${filename}`,
        contentType,
      }
    },

    async handleLocalUpload(token, req, res) {
      const payload = verifyToken(secret, token)
      if (!payload) {
        res.statusCode = 403
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Invalid or expired upload token' }))
        return true
      }

      const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
      if (ct && !ALLOWED_TYPES.has(ct)) {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Unsupported image MIME type' }))
        return true
      }

      const buf = await readBinaryBody(req, MAX_UPLOAD_BYTES)
      if (buf.length < 16) {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Empty image payload' }))
        return true
      }

      const detected = detectMediaMime(buf)
      if (!detected || (payload.contentType && detected !== payload.contentType) || (ct && detected !== ct)) {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Invalid media file signature' }))
        return true
      }

      const dir = path.join(uploadsDir, payload.sessionId)
      await mkdir(dir, { recursive: true })
      await writeFile(path.join(dir, payload.filename), buf)

      res.statusCode = 200
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ ok: true, publicUrl: `/api/uploads/${payload.sessionId}/${payload.filename}` }))
      return true
    },

    async handleLocalServe(sessionId, filename, _req, res) {
      if (!SAFE_SEGMENT_RE.test(sessionId) || !SAFE_SEGMENT_RE.test(filename)) {
        res.statusCode = 400
        res.end('Bad path')
        return true
      }
      const filePath = path.join(uploadsDir, sessionId, filename)
      try {
        const buf = await readFile(filePath)
        const ext = path.extname(filename).toLowerCase()
        const mime =
          ext === '.webp'
            ? 'image/webp'
            : ext === '.png'
              ? 'image/png'
              : ext === '.mp4'
                ? 'video/mp4'
                : ext === '.webm'
                  ? 'video/webm'
                  : 'image/jpeg'
        res.statusCode = 200
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
        res.setHeader('Cache-Control', 'public, max-age=86400')
        res.setHeader('Content-Type', mime)
        res.end(buf)
        return true
      } catch {
        res.statusCode = 404
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'File not found' }))
        return true
      }
    },

    async cleanupExpired(ttlMs) {
      try {
        const entries = await readdir(uploadsDir, { withFileTypes: true })
        const now = Date.now()
        for (const entry of entries) {
          if (!entry.isDirectory()) continue
          const full = path.join(uploadsDir, entry.name)
          const info = await stat(full)
          if (now - info.mtimeMs > ttlMs) {
            await rm(full, { recursive: true, force: true })
          }
        }
      } catch {
        // uploads dir may not exist yet
      }
    },
  }
}
