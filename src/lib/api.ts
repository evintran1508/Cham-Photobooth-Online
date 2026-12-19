import type { PoseRound } from '../features/meme-pose/presets'

export interface SessionData {
  id: string
  layoutId: string
  frameId: string
  cols: number
  rows: number
  filterId: string
  countdown: number
  aCells: number[]
  posePlan?: PoseRound[]
  cells: Record<number, string>
  status: 'draft' | 'waiting_b' | 'completed'
  forkedFrom?: string
}

interface UploadSlot {
  uploadUrl: string
  publicUrl: string
  contentType: string
}

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(errText || `HTTP ${res.status}`)
  }
  return res.json()
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl)
  return res.blob()
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function uploadBlobToSlot(slot: UploadSlot, blob: Blob, maxAttempts = 3): Promise<string> {
  const backoffs = [600, 1500]
  let lastError: unknown

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(slot.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': slot.contentType },
        body: blob,
        signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(25_000) : undefined,
      })
      if (res.ok) return slot.publicUrl
      lastError = new Error(`Upload failed (${res.status})`)
      if (!isRetryableStatus(res.status) || attempt === maxAttempts) {
        throw lastError
      }
    } catch (err) {
      lastError = err
      if (attempt === maxAttempts || (err instanceof Error && /^Upload failed \(4\d\d\)$/.test(err.message) && !err.message.includes('408') && !err.message.includes('429'))) {
        throw err
      }
    }
    await sleep(backoffs[attempt - 1] ?? 1500)
  }

  throw lastError instanceof Error ? lastError : new Error('Upload failed')
}

export async function createRelaySession(
  body: {
    layoutId: string
    frameId: string
    cols: number
    rows: number
    totalCells: number
    filterId: string
    countdown: number
    posePlan?: PoseRound[]
    aCells: number[]
  },
  shotDataUrls: Record<number, string>,
): Promise<string> {
  const draft = await parseJson<{ id: string; uploadUrls: Record<number, UploadSlot> }>(
    await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, contentType: 'image/jpeg' }),
    }),
  )

  const uploadedCells: Record<number, string> = {}
  await Promise.all(
    body.aCells.map(async (idx) => {
      const slot = draft.uploadUrls[idx]
      const dataUrl = shotDataUrls[idx]
      if (!slot || !dataUrl) throw new Error(`Missing shot or slot for cell ${idx}`)
      const blob = await dataUrlToBlob(dataUrl)
      uploadedCells[idx] = await uploadBlobToSlot(slot, blob)
    }),
  )

  await parseJson<{ id: string; status: string }>(
    await fetch(`/api/sessions/${draft.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cells: uploadedCells }),
    }),
  )

  return draft.id
}

export function getRelaySession(id: string): Promise<SessionData> {
  return fetch(`/api/sessions/${id}`).then((r) => parseJson<SessionData>(r))
}

export async function completeRelaySession(
  id: string,
  shotDataUrls: Record<number, string>,
): Promise<{ session: SessionData; forked: boolean }> {
  const prep = await parseJson<{ bCells: number[]; uploadUrls: Record<number, UploadSlot> }>(
    await fetch(`/api/sessions/${id}/b-uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: 'image/jpeg' }),
    }),
  )

  const uploadedB: Record<number, string> = {}
  await Promise.all(
    prep.bCells.map(async (idx) => {
      const slot = prep.uploadUrls[idx]
      const dataUrl = shotDataUrls[idx]
      if (!slot || !dataUrl) throw new Error(`Missing B shot for cell ${idx}`)
      const blob = await dataUrlToBlob(dataUrl)
      uploadedB[idx] = await uploadBlobToSlot(slot, blob)
    }),
  )

  return parseJson<{ session: SessionData; forked: boolean }>(
    await fetch(`/api/sessions/${id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cells: uploadedB }),
    }),
  )
}

export interface QrExportData {
  id: string
  status: 'ready'
  imageUrl: string
  videoUrl: string | null
  videoExt: 'mp4' | 'webm' | null
  createdAt: number
  expiresAt: number
}

export async function createQrExport(
  stripBlob: Blob,
  video?: { blob: Blob; ext: 'mp4' | 'webm' } | null,
): Promise<{ id: string; url: string; expiresAt: number }> {
  const videoContentType = video ? (video.ext === 'webm' ? 'video/webm' : 'video/mp4') : undefined
  const prep = await parseJson<{
    id: string
    expiresAt: number
    uploadUrls: { image: UploadSlot; video?: UploadSlot }
  }>(
    await fetch('/api/exports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hasVideo: Boolean(video), videoContentType }),
    }),
  )

  const imageUrl = await uploadBlobToSlot(prep.uploadUrls.image, stripBlob)
  let videoUrl: string | undefined
  if (video && prep.uploadUrls.video) {
    videoUrl = await uploadBlobToSlot(prep.uploadUrls.video, video.blob)
  }

  await parseJson<QrExportData>(
    await fetch(`/api/exports/${prep.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageUrl, videoUrl }),
    }),
  )

  return {
    id: prep.id,
    url: `${window.location.origin}/dl/${prep.id}`,
    expiresAt: prep.expiresAt,
  }
}

export function getQrExport(id: string): Promise<QrExportData> {
  return fetch(`/api/exports/${id}`).then((r) => parseJson<QrExportData>(r))
}
