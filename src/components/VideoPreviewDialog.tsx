import { Download, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { triggerBlobDownload } from '../lib/photoDownload'

interface VideoPreviewDialogProps {
  open: boolean
  title: string
  url: string
  blob: Blob
  ext: 'mp4' | 'webm'
  filename: string
  onClose: () => void
}

export function VideoPreviewDialog({
  open,
  title,
  url,
  blob,
  ext,
  filename,
  onClose,
}: VideoPreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      videoRef.current?.pause()
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const videoEl = videoRef.current
    return () => {
      videoEl?.pause()
    }
  }, [])

  if (!open) return null

  return (
    <dialog
      ref={dialogRef}
      aria-label="Xem video hậu trường"
      onCancel={(e) => {
        e.preventDefault()
        videoRef.current?.pause()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          videoRef.current?.pause()
          onClose()
        }
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-3xl bg-transparent p-0 backdrop:bg-black/75"
    >
      <div className="silver-panel space-y-4 rounded-3xl p-4 text-center text-[#2B1810]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate font-display text-base font-bold">{title}</h2>
          <button
            type="button"
            aria-label="Đóng video"
            onClick={() => {
              videoRef.current?.pause()
              onClose()
            }}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FAF5ED] ring-1 ring-[#3B2218]/12 transition hover:bg-[#FFF4D1]"
          >
            <X className="size-4" />
          </button>
        </div>
        <video
          ref={videoRef}
          src={url}
          controls
          playsInline
          autoPlay
          loop
          className="mx-auto max-h-[62dvh] w-full rounded-xl bg-[#160C08]"
        />
        <button
          type="button"
          onClick={() => triggerBlobDownload(blob, filename)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FFC83D] px-5 py-2.5 text-xs font-bold text-[#2B1810] transition hover:bg-[#FFB703]"
        >
          <Download className="h-4 w-4" />
          Tải video ({ext.toUpperCase()})
        </button>
      </div>
    </dialog>
  )
}
