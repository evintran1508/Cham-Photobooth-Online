import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

export function CaptureSettingsDialog({ title, onClose, children, closeLabel = 'Đóng cài đặt' }: {
  title: string
  onClose: () => void
  children: ReactNode
  closeLabel?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
      className="fixed inset-0 m-auto w-[calc(100%-1.5rem)] max-w-md overflow-visible bg-transparent p-0 backdrop:bg-black/65"
    >
      <div className="silver-panel flex max-h-[min(85dvh,38rem)] flex-col overflow-hidden rounded-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-black/10 px-4 py-1.5">
          <h2 className="font-display text-base font-bold">{title}</h2>
          <button type="button" autoFocus aria-label={closeLabel} onClick={onClose}
            className="grid size-11 place-items-center rounded-full bg-white">
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 [&_button]:min-h-11">
          {children}
        </div>
      </div>
    </dialog>
  )
}
