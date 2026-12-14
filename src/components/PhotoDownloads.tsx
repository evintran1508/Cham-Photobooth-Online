import { Download, Share2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { triggerBlobDownload } from '../lib/photoDownload'

const actionClass = 'inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold transition disabled:opacity-60'

function supportsShare(photo: File) {
  try {
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [photo] }) === true
  } catch {
    return false
  }
}

export function PhotoDownloads({ base, stripBlob, light = false, shareStrip = false, extraAction }: {
  base: string
  stripBlob: Blob
  light?: boolean
  shareStrip?: boolean
  extraAction?: ReactNode
}) {
  const [sharing, setSharing] = useState(false)
  const [error, setError] = useState('')
  const filename = `${base}.png`
  const sharePhoto = shareStrip ? new File([stripBlob], filename, { type: 'image/png' }) : null
  const primary = light
    ? 'bg-[#FFC83D] text-[#3B2218] hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]'
    : 'bg-[#FFC83D] text-[#3B2218] hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]'
  const secondary = light
    ? 'bg-[#26150E]/65 text-[#F1E6D6] ring-1 ring-[#F1E6D6]/25 hover:bg-[#26150E]/85'
    : 'bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1]'

  const share = async (photo: File) => {
    setSharing(true)
    setError('')
    try {
      await navigator.share({ title: 'Ảnh từ CHẠM', files: [photo] })
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError('Không chia sẻ được ảnh. Bạn có thể thử lại hoặc dùng nút Tải Ảnh.')
      }
    } finally {
      setSharing(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className={`flex flex-wrap items-center gap-2.5 ${light ? 'justify-center' : ''}`}>
        <button
          type="button"
          className={`${actionClass} ${primary}`}
          onClick={() => triggerBlobDownload(stripBlob, filename)}
        >
          <Download className="size-4 shrink-0" />
          Tải Ảnh
        </button>
        {sharePhoto && supportsShare(sharePhoto) && (
          <button type="button" disabled={sharing} className={`${actionClass} ${secondary}`} onClick={() => void share(sharePhoto)}>
            <Share2 className="size-4 shrink-0" />
            Chia sẻ
          </button>
        )}
        {extraAction}
      </div>
      {error && <p className="text-center text-xs opacity-85" role="status">{error}</p>}
    </div>
  )
}
