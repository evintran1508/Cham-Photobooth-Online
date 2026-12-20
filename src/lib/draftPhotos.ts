const DB_NAME = 'cham-photobooth-draft'
const DB_VERSION = 1
const STORE_NAME = 'drafts'
const CURRENT_KEY = 'current'
const CLIPS_KEY = 'current-clips'
const LEGACY_KEYS = ['cham-photos-v1', 'snapora-photos-v1']

type DraftEntry = Blob | string

interface DraftRecord {
  id: string
  entries: DraftEntry[]
  updatedAt: number
}

interface DraftClipsRecord {
  id: string
  clips: Record<number, DraftEntry[]>
  updatedAt: number
}

const activeDraftUrls = new Set<string>()
const activeClipUrls = new Set<string>()

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB is unavailable'))
      return
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open draft DB'))
  })
}

function dataUrlToBlobSync(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',')
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : ''
  const payload = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl
  const mimeMatch = header.match(/data:([^;]+)/i)
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg'
  if (/;base64/i.test(header)) {
    const bin = atob(payload)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new Blob([bytes], { type: mime })
  }
  return new Blob([decodeURIComponent(payload)], { type: mime })
}

async function photoStringToEntry(src: string): Promise<DraftEntry> {
  if (src.startsWith('data:')) {
    try {
      const res = await fetch(src)
      return await res.blob()
    } catch {
      return dataUrlToBlobSync(src)
    }
  }
  if (src.startsWith('blob:')) {
    const res = await fetch(src)
    return await res.blob()
  }
  return src
}

function removeLegacySessionPhotos(): void {
  if (typeof window === 'undefined') return
  try {
    for (const key of LEGACY_KEYS) {
      window.sessionStorage.removeItem(key)
    }
  } catch {
    // Ignore storage access errors
  }
}

function readLegacySessionPhotos(): string[] {
  if (typeof window === 'undefined') return []
  try {
    for (const key of LEGACY_KEYS) {
      const raw = window.sessionStorage.getItem(key)
      if (!raw) continue
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string')
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return []
}

function revokeAllDraftUrls(): void {
  for (const url of activeDraftUrls) {
    URL.revokeObjectURL(url)
  }
  activeDraftUrls.clear()
}

export async function saveDraftPhotos(photos: string[]): Promise<void> {
  if (!hasIndexedDb()) return

  if (photos.length === 0) {
    const db = await openDraftDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(CURRENT_KEY)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        const err = tx.error ?? new Error('Failed to clear draft photos')
        db.close()
        reject(err)
      }
    })
    removeLegacySessionPhotos()
    revokeAllDraftUrls()
    return
  }

  const entries = await Promise.all(photos.map((src) => photoStringToEntry(src)))
  const db = await openDraftDb()
  const record: DraftRecord = {
    id: CURRENT_KEY,
    entries,
    updatedAt: Date.now(),
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      const err = tx.error ?? new Error('Failed to save draft photos')
      db.close()
      reject(err)
    }
  })

  removeLegacySessionPhotos()

  const keepSet = new Set(photos)
  for (const url of [...activeDraftUrls]) {
    if (!keepSet.has(url)) {
      URL.revokeObjectURL(url)
      activeDraftUrls.delete(url)
    }
  }
}

export async function loadDraftPhotos(): Promise<string[]> {
  if (!hasIndexedDb()) return []

  const db = await openDraftDb()
  const record = await new Promise<DraftRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(CURRENT_KEY)
    req.onsuccess = () => {
      db.close()
      resolve(req.result as DraftRecord | undefined)
    }
    req.onerror = () => {
      const err = tx.error ?? new Error('Failed to load draft photos')
      db.close()
      reject(err)
    }
  })

  if (record && Array.isArray(record.entries) && record.entries.length > 0) {
    revokeAllDraftUrls()
    const restored: string[] = []
    for (const entry of record.entries) {
      if (entry instanceof Blob) {
        const url = URL.createObjectURL(entry)
        activeDraftUrls.add(url)
        restored.push(url)
      } else if (typeof entry === 'string') {
        restored.push(entry)
      }
    }
    return restored
  }

  const legacy = readLegacySessionPhotos()
  if (legacy.length > 0) {
    void saveDraftPhotos(legacy).catch(() => {})
    return legacy
  }

  return []
}

function revokeAllClipUrls(): void {
  for (const url of activeClipUrls) {
    URL.revokeObjectURL(url)
  }
  activeClipUrls.clear()
}

export async function saveDraftMotionClips(clips: Record<number, string[]>): Promise<void> {
  if (!hasIndexedDb()) return
  const keys = Object.keys(clips)
  if (keys.length === 0) {
    const db = await openDraftDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(CLIPS_KEY)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        const err = tx.error ?? new Error('Failed to clear draft clips')
        db.close()
        reject(err)
      }
    })
    revokeAllClipUrls()
    return
  }

  const encoded: Record<number, DraftEntry[]> = {}
  const keepSet = new Set<string>()
  for (const [key, frames] of Object.entries(clips)) {
    if (!Array.isArray(frames) || frames.length === 0) continue
    frames.forEach((f) => keepSet.add(f))
    encoded[Number(key)] = await Promise.all(frames.map((src) => photoStringToEntry(src)))
  }

  const db = await openDraftDb()
  const record: DraftClipsRecord = {
    id: CLIPS_KEY,
    clips: encoded,
    updatedAt: Date.now(),
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      const err = tx.error ?? new Error('Failed to save draft clips')
      db.close()
      reject(err)
    }
  })

  for (const url of [...activeClipUrls]) {
    if (!keepSet.has(url)) {
      URL.revokeObjectURL(url)
      activeClipUrls.delete(url)
    }
  }
}

export async function loadDraftMotionClips(): Promise<Record<number, string[]>> {
  if (!hasIndexedDb()) return {}
  const db = await openDraftDb()
  const record = await new Promise<DraftClipsRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(CLIPS_KEY)
    req.onsuccess = () => {
      db.close()
      resolve(req.result as DraftClipsRecord | undefined)
    }
    req.onerror = () => {
      const err = tx.error ?? new Error('Failed to load draft clips')
      db.close()
      reject(err)
    }
  })

  if (!record || !record.clips || typeof record.clips !== 'object') return {}
  revokeAllClipUrls()
  const restored: Record<number, string[]> = {}
  for (const [key, entries] of Object.entries(record.clips)) {
    if (!Array.isArray(entries)) continue
    const urls: string[] = []
    for (const entry of entries) {
      if (entry instanceof Blob) {
        const url = URL.createObjectURL(entry)
        activeClipUrls.add(url)
        urls.push(url)
      } else if (typeof entry === 'string') {
        urls.push(entry)
      }
    }
    if (urls.length > 0) restored[Number(key)] = urls
  }
  return restored
}

export async function clearDraftPhotos(): Promise<void> {
  removeLegacySessionPhotos()
  await saveDraftPhotos([])
  await saveDraftMotionClips({})
}
