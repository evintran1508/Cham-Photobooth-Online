import { ChevronUp, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

export function CaptureToolsButton({ open, onOpen, disabled }: {
  open: boolean
  onOpen: () => void
  disabled?: boolean
}) {
  return (
    <button type="button" aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={onOpen}
      className="col-start-3 row-start-1 grid min-h-11 w-full place-content-center justify-items-center rounded-xl bg-white/85 text-[9px] leading-none font-bold disabled:opacity-50">
      <ChevronUp className="size-4" />
      Công cụ
    </button>
  )
}

export function CaptureToolsSheet({ open, onClose, children, title = 'Công cụ chụp' }: {
  open: boolean
  onClose: () => void
  children: ReactNode
  title?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    const opener = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none overflow-visible bg-transparent p-0 backdrop:bg-black/60"
    >
      <div className="silver-panel mx-auto flex max-h-[min(80dvh,36rem)] w-full max-w-xl flex-col rounded-t-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-black/10 px-4 py-1">
          <h2 className="font-display text-base font-bold">{title}</h2>
          <button type="button" autoFocus aria-label={title === 'Công cụ chụp' ? 'Thu công cụ' : `Đóng ${title.toLowerCase()}`} onClick={onClose}
            className="grid size-11 place-items-center rounded-full bg-white">
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [&_button]:min-h-11">
          {children}
        </div>
      </div>
    </dialog>
  )
}
