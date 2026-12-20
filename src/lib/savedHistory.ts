export interface SavedStripRecord {
  id: string
  createdAt: number
  layoutId: string
  frameId: string
  filterId: string
  caption: string
  dateText: string
  stripBlob: Blob
  cellBlobs: Blob[]
  title?: string
  videoBlob?: Blob
  videoExt?: 'mp4' | 'webm'
}

export const HISTORY_CHANGED_EVENT = 'cham-history-changed'

const DB_NAME = 'cham-photobooth-history'
const DB_VERSION = 1
const STORE_NAME = 'strips'
const DEFAULT_TITLE_PATTERN = /^Chạm Photobooth #(\d+)$/i

export function computeNextDefaultPhotoTitle(
  existing: Array<{ title?: string; caption?: string }>,
): string {
  let maxNum = 0
  for (const rec of existing) {
    for (const candidate of [rec.title, rec.caption]) {
      if (typeof candidate !== 'string') continue
      const match = candidate.trim().match(DEFAULT_TITLE_PATTERN)
      if (match) {
        const num = Number.parseInt(match[1], 10)
        if (Number.isFinite(num) && num > maxNum) maxNum = num
      }
    }
  }
  const nextNum = Math.max(existing.length + 1, maxNum + 1)
  return `Chạm Photobooth #${nextNum}`
}

function notifyHistoryChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(HISTORY_CHANGED_EVENT))
  }
}

function makeRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `strip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function openHistoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('Trình duyệt không hỗ trợ bộ nhớ đệm IndexedDB.'))
      return
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Không mở được bộ nhớ kho ảnh.'))
  })
}

export async function getNextDefaultPhotoTitle(): Promise<string> {
  try {
    const records = await listSavedStrips()
    return computeNextDefaultPhotoTitle(records)
  } catch {
    return 'Chạm Photobooth #1'
  }
}

export async function saveStripRecord(
  input: Omit<SavedStripRecord, 'id' | 'createdAt'>,
): Promise<SavedStripRecord> {
  const db = await openHistoryDb()
  const providedTitle = typeof input.title === 'string' ? input.title.trim() : ''

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    let savedRecord: SavedStripRecord | null = null

    const writeRecord = (resolvedTitle: string) => {
      savedRecord = {
        ...input,
        title: resolvedTitle,
        id: makeRecordId(),
        createdAt: Date.now(),
      }
      store.put(savedRecord)
    }

    if (providedTitle) {
      writeRecord(providedTitle)
    } else {
      const allReq = store.getAll()
      allReq.onsuccess = () => {
        const existing = Array.isArray(allReq.result)
          ? (allReq.result as SavedStripRecord[])
          : []
        writeRecord(computeNextDefaultPhotoTitle(existing))
      }
      allReq.onerror = () => {
        writeRecord('Chạm Photobooth #1')
      }
    }

    tx.oncomplete = () => {
      db.close()
      notifyHistoryChanged()
      resolve(savedRecord!)
    }
    tx.onerror = () => {
      const err = tx.error ?? new Error('Không lưu được ảnh vào bộ nhớ máy.')
      db.close()
      reject(err)
    }
  })
}

export async function updateSavedStripMedia(
  id: string,
  patch: {
    videoBlob?: Blob
    videoExt?: 'mp4' | 'webm'
    title?: string
    stripBlob?: Blob
    cellBlobs?: Blob[]
    layoutId?: string
    frameId?: string
    filterId?: string
    caption?: string
    dateText?: string
  },
): Promise<SavedStripRecord | null> {
  const db = await openHistoryDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    const getReq = store.get(id)
    let updatedRecord: SavedStripRecord | null = null

    getReq.onsuccess = () => {
      const existing = getReq.result as SavedStripRecord | undefined
      if (!existing) return
      const updated: SavedStripRecord = { ...existing }
      if (patch.videoBlob !== undefined) updated.videoBlob = patch.videoBlob
      if (patch.videoExt !== undefined) updated.videoExt = patch.videoExt
      if (patch.title !== undefined && patch.title.trim()) updated.title = patch.title.trim()
      if (patch.stripBlob !== undefined) updated.stripBlob = patch.stripBlob
      if (patch.cellBlobs !== undefined) updated.cellBlobs = patch.cellBlobs
      if (patch.layoutId !== undefined) updated.layoutId = patch.layoutId
      if (patch.frameId !== undefined) updated.frameId = patch.frameId
      if (patch.filterId !== undefined) updated.filterId = patch.filterId
      if (patch.caption !== undefined) updated.caption = patch.caption
      if (patch.dateText !== undefined) updated.dateText = patch.dateText
      updatedRecord = updated
      store.put(updated)
    }

    tx.oncomplete = () => {
      db.close()
      notifyHistoryChanged()
      resolve(updatedRecord)
    }
    tx.onerror = () => {
      const err = tx.error ?? new Error('Không cập nhật được dữ liệu ảnh.')
      db.close()
      reject(err)
    }
  })
}

export async function listSavedStrips(): Promise<SavedStripRecord[]> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return []
  const db = await openHistoryDb()

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).getAll()
    req.onsuccess = () => {
      const items = (req.result as SavedStripRecord[]).sort((a, b) => b.createdAt - a.createdAt)
      db.close()
      resolve(items)
    }
    req.onerror = () => {
      const err = req.error ?? new Error('Không đọc được kho ảnh.')
      db.close()
      reject(err)
    }
  })
}

export async function countSavedStrips(): Promise<number> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return 0
  try {
    const db = await openHistoryDb()
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).count()
      req.onsuccess = () => {
        db.close()
        resolve(req.result || 0)
      }
      req.onerror = () => {
        db.close()
        resolve(0)
      }
    })
  } catch {
    return 0
  }
}

export async function deleteSavedStrip(id: string): Promise<void> {
  const db = await openHistoryDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(id)
    tx.oncomplete = () => {
      db.close()
      notifyHistoryChanged()
      resolve()
    }
    tx.onerror = () => {
      const err = tx.error ?? new Error('Không xóa được ảnh.')
      db.close()
      reject(err)
    }
  })
}

export async function clearSavedStrips(): Promise<void> {
  const db = await openHistoryDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).clear()
    tx.oncomplete = () => {
      db.close()
      notifyHistoryChanged()
      resolve()
    }
    tx.onerror = () => {
      const err = tx.error ?? new Error('Không xóa được kho ảnh.')
      db.close()
      reject(err)
    }
  })
}
