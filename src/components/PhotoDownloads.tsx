import { Download, Share2 } from 'lucide-react'
import { useState } from 'react'
import { triggerBlobDownload } from '../lib/photoDownload'

const actionClass = 'inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition disabled:opacity-60'

function supportsShare(photo: File) {
  try {
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [photo] }) === true
  } catch {
    return false
  }
}

export function PhotoDownloads({ base, stripBlob, light = false, shareStrip = false }: {
  base: string
  stripBlob: Blob
  light?: boolean
  shareStrip?: boolean
}) {
  const [sharing, setSharing] = useState(false)
  const [error, setError] = useState('')
  const filename = `${base}.png`
  const sharePhoto = shareStrip ? new File([stripBlob], filename, { type: 'image/png' }) : null
  const primary = light ? 'bg-white text-[#171514] hover:bg-[#f6f1eb]' : 'bg-[#9e1a22] text-white hover:bg-[#171514]'
  const secondary = light ? 'bg-black/35 text-white ring-1 ring-white/25 hover:bg-black/55' : 'bg-white text-[#171514] ring-1 ring-black/12 hover:bg-[#f6f1eb]'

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
      <div className={`flex flex-wrap gap-2 ${light ? 'justify-center' : ''}`}>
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
            Chia sẻ ảnh ghép
          </button>
        )}
      </div>
      {error && <p className="text-center text-xs opacity-85" role="status">{error}</p>}
    </div>
  )
}
