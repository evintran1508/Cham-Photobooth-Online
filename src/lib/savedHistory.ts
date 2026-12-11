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
}

export const HISTORY_CHANGED_EVENT = 'cham-history-changed'

const DB_NAME = 'cham-photobooth-history'
const DB_VERSION = 1
const STORE_NAME = 'strips'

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
    req.onerror = () => reject(req.error ?? new Error('Không mở được bộ nhớ lịch sử.'))
  })
}

export async function saveStripRecord(
  input: Omit<SavedStripRecord, 'id' | 'createdAt'>,
): Promise<SavedStripRecord> {
  const db = await openHistoryDb()
  const record: SavedStripRecord = {
    ...input,
    id: makeRecordId(),
    createdAt: Date.now(),
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => {
      db.close()
      notifyHistoryChanged()
      resolve(record)
    }
    tx.onerror = () => {
      const err = tx.error ?? new Error('Không lưu được ảnh vào bộ nhớ máy.')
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
      const err = req.error ?? new Error('Không đọc được lịch sử ảnh.')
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
      const err = tx.error ?? new Error('Không xóa được lịch sử ảnh.')
      db.close()
      reject(err)
    }
  })
}
