import { Archive, Download, Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPhotoArchive } from '../lib/photoArchive'
import { triggerBlobDownload } from '../lib/stripRenderer'

const actionClass = 'inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition disabled:opacity-60'

function supportsShare(files: File[]) {
  try {
    return typeof navigator.share === 'function' && navigator.canShare?.({ files }) === true
  } catch {
    return false
  }
}

export function PhotoDownloads({ base, stripBlob, cellBlobs, expectedCells, light = false, shareStrip = false }: {
  base: string
  stripBlob: Blob
  cellBlobs: Blob[] | null
  expectedCells: number
  light?: boolean
  shareStrip?: boolean
}) {
  const [busy, setBusy] = useState<'zip' | 'share' | null>(null)
  const [error, setError] = useState('')
  const busyRef = useRef(false)
  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  const strip = new File([stripBlob], `${base}.png`, { type: 'image/png' })
  const complete = cellBlobs?.length === expectedCells && cellBlobs.every((blob) => blob?.size > 0)
  const files = complete ? [
    strip,
    ...cellBlobs.map((blob, i) => new File([blob], `${base}-anh-${i + 1}.png`, { type: 'image/png' })),
  ] : []
  const primary = light ? 'bg-white text-[#171514] hover:bg-[#f6f1eb]' : 'bg-[#9e1a22] text-white hover:bg-[#171514]'
  const secondary = light ? 'bg-black/35 text-white ring-1 ring-white/25 hover:bg-black/55' : 'bg-white text-[#171514] ring-1 ring-black/12 hover:bg-[#f6f1eb]'

  const downloadArchive = async () => {
    if (busyRef.current || !complete) return
    busyRef.current = true
    setBusy('zip')
    setError('')
    try {
      const zip = await createPhotoArchive(files)
      if (mountedRef.current) triggerBlobDownload(zip, `${base}.zip`)
    } catch {
      setError('Không tạo được tệp ZIP. Bạn có thể thử lại hoặc tải ảnh ghép.')
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  const share = async (images: File[]) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy('share')
    setError('')
    try {
      await navigator.share({ title: 'Ảnh từ CHẠM', files: images })
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(complete
          ? 'Không chia sẻ được ảnh. Bạn có thể tải cả bộ dưới dạng ZIP.'
          : 'Không chia sẻ được ảnh. Bạn có thể tải ảnh ghép.')
      }
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  return (
    <div className="space-y-2">
      <div className={`flex flex-wrap gap-2 ${light ? 'justify-center' : ''}`}>
        <button type="button" disabled={busy !== null} className={`${actionClass} ${primary}`} onClick={() => {
          if (!busyRef.current) triggerBlobDownload(strip, strip.name)
        }}>
          <Download className="size-4 shrink-0" />
          Tải ảnh ghép (PNG)
        </button>
        {complete && (
          <button type="button" disabled={busy !== null} className={`${actionClass} ${secondary}`} onClick={downloadArchive}>
            <Archive className="size-4 shrink-0" />
            {busy === 'zip' ? 'Đang tạo ZIP…' : `Tải cả bộ (ZIP · ${files.length} ảnh)`}
          </button>
        )}
        {complete && supportsShare(files) && (
          <button type="button" disabled={busy !== null} className={`${actionClass} ${secondary}`} onClick={() => void share(files)}>
            <Share2 className="size-4 shrink-0" />
            Chia sẻ cả bộ
          </button>
        )}
        {shareStrip && supportsShare([strip]) && (
          <button type="button" disabled={busy !== null} className={`${actionClass} ${secondary}`} onClick={() => void share([strip])}>
            <Share2 className="size-4 shrink-0" />
            Chia sẻ ảnh ghép
          </button>
        )}
      </div>
      <p className="text-xs opacity-85" role="status">
        {error || (complete ? 'Giải nén ZIP để lấy từng ảnh.' : cellBlobs === null ? 'Đang chuẩn bị ảnh lẻ…' : 'Bộ này thiếu ảnh lẻ. Bạn vẫn có thể tải ảnh ghép.')}
      </p>
    </div>
  )
}
