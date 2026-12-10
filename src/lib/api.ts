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

async function uploadBlobToSlot(slot: UploadSlot, blob: Blob): Promise<string> {
  const res = await fetch(slot.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': slot.contentType },
    body: blob,
  })
  if (!res.ok) {
    throw new Error(`Upload failed (${res.status})`)
  }
  return slot.publicUrl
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
