import { QrCode, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { CopyTextButton } from './CopyTextButton'

export function InviteQrButton({ url, mode, className, preview = false }: {
  url: string
  mode: 'live' | 'relay'
  className: string
  preview?: boolean
}) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [error, setError] = useState(false)

  const qrNeeded = preview || open
  useEffect(() => {
    if (!qrNeeded) return
    let active = true
    import('qrcode')
      .then(({ toDataURL }) => toDataURL(url, { width: 360, margin: 4 }))
      .then((image) => { if (active) setQr(image) })
      .catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [url, qrNeeded])

  return (
    <>
      <button ref={triggerRef} type="button" className={className} aria-haspopup="dialog" aria-label="Hiện mã QR" onClick={() => setOpen(true)}>
        {preview ? (
          qr ? <img src={qr} alt="Mã QR phòng Live" width={40} height={40} className="size-10 rounded-sm bg-white [image-rendering:pixelated]" />
            : <QrCode className="size-5 shrink-0" />
        ) : (
          <><QrCode className="size-4 shrink-0" /> <span>Hiện mã QR</span></>
        )}
      </button>
      {open && (
        <InviteDialog url={url} mode={mode} qr={qr} error={error} onClose={() => {
          setOpen(false)
          triggerRef.current?.focus()
        }} />
      )}
    </>
  )
}

function InviteDialog({ url, mode, qr, error, onClose }: {
  url: string
  mode: 'live' | 'relay'
  qr: string | null
  error: boolean
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  const close = () => {
    dialogRef.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      className="silver-panel fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-3xl p-4 text-[#2B1810] shadow-2xl backdrop:bg-black/65 sm:p-6"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="font-display text-lg font-bold">Mời bạn chụp cùng</h2>
        <button type="button" aria-label="Đóng mã QR" onClick={close}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FAF5ED] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1]">
          <X className="size-5" />
        </button>
      </header>
      <div className="my-4 text-center">
        {qr && (
          <>
            <img src={qr} width={224} height={224} alt="Mã QR của liên kết mời" className="mx-auto aspect-square w-full max-w-[224px] rounded-xl bg-white" />
            <p className="mt-2 text-sm">{mode === 'live' ? 'Quét để vào phòng Live' : 'Quét để chụp tiếp cùng bạn'}</p>
          </>
        )}
        {!qr && <p role="status" className="text-sm">{error ? 'Không tạo được mã QR. Bạn có thể gửi link mời bên dưới.' : 'Đang tạo mã QR…'}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FAF5ED] p-2.5 ring-1 ring-[#3B2218]/12">
        <p className="min-w-0 flex-1 select-all break-all font-mono text-xs">{url}</p>
        <CopyTextButton
          value={url}
          subject="link mời"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FFC83D] text-[#3B2218] transition hover:bg-[#FFB703] active:bg-[#E5A300]"
        />
      </div>
    </dialog>
  )
}
