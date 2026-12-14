import { Settings, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AutoSaveToggle } from './AutoSaveToggle'

interface SaveSettingsButtonProps {
  className?: string
}

export function SaveSettingsButton({ className = '' }: SaveSettingsButtonProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Cài đặt lưu ảnh"
        title="Cài đặt lưu ảnh"
        className={`silver-panel grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#2B1810] transition hover:brightness-105 ${className}`}
      >
        <Settings className="h-4 w-4 text-[#3B2218]" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
        >
          <div className="silver-panel max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#3B2218]/12 pb-3">
              <div className="flex items-center gap-2 text-base font-bold text-[#2B1810]">
                <Settings className="h-4.5 w-4.5 text-[#3B2218]" />
                Cài đặt
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng cài đặt"
                title="Đóng"
                className="inline-flex size-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#FAF5ED] text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-white sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Đóng</span>
              </button>
            </div>

            <AutoSaveToggle noDivider />
          </div>
        </div>
      )}
    </>
  )
}
