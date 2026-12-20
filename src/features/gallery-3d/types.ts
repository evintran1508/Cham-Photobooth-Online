import type { SavedStripRecord } from '../../lib/savedHistory'
import { DEFAULT_STRIP_CAPTION, stripCaptionText } from '../../lib/stripCaption'

export interface Gallery3DItem {
  id: string
  isMock: boolean
  title: string
  createdAt: number
  dateLabel: string
  shortDate: string
  stripBlob: Blob
  stripUrl: string
  cellBlobs: Blob[]
  videoBlob?: Blob
  videoExt?: 'mp4' | 'webm'
  record?: SavedStripRecord
}

export function formatGalleryDate(ts: number): string {
  return new Date(ts).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatGalleryDateShort(ts: number): string {
  return new Date(ts).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function recordToGalleryItem(record: SavedStripRecord, fallbackNumber = 1): Gallery3DItem {
  const cellBlobs = (record.cellBlobs ?? []).filter(
    (blob) => blob instanceof Blob && blob.size > 0,
  )
  const stripUrl = URL.createObjectURL(record.stripBlob)

  const trimmedTitle = typeof record.title === 'string' ? record.title.trim() : ''
  const normalizedCaption = stripCaptionText(record.caption)
  const resolvedTitle =
    trimmedTitle ||
    (normalizedCaption !== DEFAULT_STRIP_CAPTION
      ? normalizedCaption
      : `Chạm Photobooth #${Math.max(1, fallbackNumber)}`)

  return {
    id: record.id,
    isMock: false,
    title: resolvedTitle,
    createdAt: record.createdAt,
    dateLabel: formatGalleryDate(record.createdAt),
    shortDate: formatGalleryDateShort(record.createdAt),
    stripBlob: record.stripBlob,
    stripUrl,
    cellBlobs,
    videoBlob: record.videoBlob,
    videoExt: record.videoExt,
    record: { ...record, cellBlobs },
  }
}
