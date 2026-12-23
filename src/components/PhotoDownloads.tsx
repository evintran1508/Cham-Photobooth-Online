import { Download, Share2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { blobToDataUrl, isIosInAppWebView, triggerBlobDownload } from '../lib/photoDownload'

const actionClass =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2.5 text-xs font-bold transition disabled:opacity-60 sm:px-4'

function supportsShare(photo: File) {
  try {
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [photo] }) === true
  } catch {
    return false
  }
}

export function PhotoDownloads({
  base,
  stripBlob,
  light = false,
  shareStrip = false,
  fullWidth = false,
  disabled = false,
  extraAction,
}: {
  base: string
  stripBlob: Blob
  light?: boolean
  shareStrip?: boolean
  fullWidth?: boolean
  disabled?: boolean
  extraAction?: ReactNode
}) {
  const [sharing, setSharing] = useState(false)
  const [error, setError] = useState('')
  const [webViewImageUrl, setWebViewImageUrl] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const filename = `${base}.png`
  const fileForShare = useMemo(
    () => (shareStrip || isIosInAppWebView() ? new File([stripBlob], filename, { type: 'image/png' }) : null),
    [filename, shareStrip, stripBlob],
  )
  const sharePhoto = shareStrip ? fileForShare : null
  const primary = light
    ? 'bg-[#FFC83D] text-[#3B2218] hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]'
    : 'bg-[#FFC83D] text-[#3B2218] hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]'
  const secondary = light
    ? 'bg-[#26150E]/65 text-[#F1E6D6] ring-1 ring-[#F1E6D6]/25 hover:bg-[#26150E]/85'
    : 'bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1]'

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (webViewImageUrl && !dialog.open) {
      dialog.showModal()
    } else if (!webViewImageUrl && dialog.open) {
      dialog.close()
    }
  }, [webViewImageUrl])

  const share = async (photo: File) => {
    setSharing(true)
    setError('')
    try {
      await navigator.share({ title: 'Ảnh từ CHẠM', files: [photo] })
      return true
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return true
      setError('Không chia sẻ được ảnh. Bạn có thể thử lại hoặc dùng nút Tải ảnh.')
      return false
    } finally {
      setSharing(false)
    }
  }

  const handleDownload = async () => {
    setError('')
    if (!isIosInAppWebView()) {
      triggerBlobDownload(stripBlob, filename)
      return
    }

    if (fileForShare && supportsShare(fileForShare)) {
      const handled = await share(fileForShare)
      if (handled) return
    }

    try {
      const dataUrl = await blobToDataUrl(stripBlob)
      setError('')
      setWebViewImageUrl(dataUrl)
    } catch {
      setError('Không mở được ảnh để lưu. Hãy mở trang bằng Safari rồi nhấn Tải ảnh.')
    }
  }

  return (
    <div className={fullWidth ? 'w-full space-y-2' : 'space-y-2'}>
      <div
        className={`flex flex-wrap items-center gap-2 ${
          fullWidth ? 'w-full' : light ? 'justify-center' : ''
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          className={`${actionClass} ${primary} ${fullWidth ? 'min-h-10 flex-1 sm:flex-none' : ''}`}
          onClick={() => void handleDownload()}
        >
          <Download className="size-4 shrink-0" />
          Tải ảnh
        </button>
        {sharePhoto && supportsShare(sharePhoto) && (
          <button
            type="button"
            disabled={disabled || sharing}
            className={`${actionClass} ${secondary} ${fullWidth ? 'min-h-10 flex-1 sm:flex-none' : ''}`}
            onClick={() => void share(sharePhoto)}
          >
            <Share2 className="size-4 shrink-0" />
            Chia sẻ
          </button>
        )}
        {extraAction}
      </div>
      {error && <p className="text-center text-xs opacity-85" role="status">{error}</p>}

      {webViewImageUrl && (
        <dialog
          ref={dialogRef}
          aria-label="Lưu ảnh trong trình duyệt ứng dụng"
          onCancel={(e) => {
            e.preventDefault()
            setWebViewImageUrl(null)
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setWebViewImageUrl(null)
          }}
          className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-transparent p-0 backdrop:bg-black/75"
        >
          <div className="silver-panel space-y-3 rounded-2xl p-4 text-center">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#2B1810]">Lưu ảnh vào máy</h3>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setWebViewImageUrl(null)}
                className="grid size-9 place-items-center rounded-full bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#63483B]">
              Nhấn giữ vào ảnh bên dưới rồi chọn Lưu vào Ảnh, hoặc mở trang bằng Safari để tải trực tiếp.
            </p>
            <img
              src={webViewImageUrl}
              alt="Dải ảnh photobooth để nhấn giữ lưu"
              className="mx-auto max-h-[60dvh] w-auto rounded-sm shadow-md"
            />
          </div>
        </dialog>
      )}
    </div>
  )
}
