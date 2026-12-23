import { Camera, LayoutGrid } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { desktopStripWidthCss, type Layout } from '../../lib/layouts'

export function CaptureViewToggle({
  showStrip,
  onChangeView,
}: {
  showStrip: boolean
  onChangeView: (showStrip: boolean) => void
}) {
  return (
    <div
      role="group"
      aria-label="Chế độ xem"
      className="inline-flex items-center gap-0.5 rounded-full bg-[#26150E] p-1 ring-1 ring-[#F1E6D6]/12"
    >
      <button
        type="button"
        aria-pressed={!showStrip}
        onClick={() => onChangeView(false)}
        className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${
          !showStrip
            ? 'bg-[#FFC83D] text-[#3B2218] shadow-xs'
            : 'text-[#F1E6D6]/85 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Camera className="size-3.5 shrink-0" />
        <span>Cam lớn</span>
      </button>
      <button
        type="button"
        aria-pressed={showStrip}
        onClick={() => onChangeView(true)}
        className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${
          showStrip
            ? 'bg-[#FFC83D] text-[#3B2218] shadow-xs'
            : 'text-[#F1E6D6]/85 hover:bg-white/10 hover:text-white'
        }`}
      >
        <LayoutGrid className="size-3.5 shrink-0" />
        <span>Theo khung</span>
      </button>
    </div>
  )
}

export function DesktopStripViewport({
  layout,
  activeCell,
  pip,
  children,
}: {
  layout: Layout
  activeCell: number | null
  pip?: ReactNode
  children: ReactNode
}) {
  const viewportRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (activeCell === null) return
    const viewport = viewportRef.current
    if (!viewport) return

    const revealCell = () => {
      const target = viewport.querySelector<HTMLElement>(`[data-strip-cell="${activeCell}"]`)
      if (!target) return
      const view = viewport.getBoundingClientRect()
      const rect = target.getBoundingClientRect()
      const inset = 12
      if (rect.top < view.top + inset) {
        viewport.scrollTop += rect.top - view.top - inset
      } else if (rect.bottom > view.bottom - inset) {
        viewport.scrollTop += rect.bottom - view.bottom + inset
      }
    }

    revealCell()
    const observer = new ResizeObserver(revealCell)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [activeCell, layout.id])

  return (
    <div className="relative h-[clamp(360px,56dvh,540px)] w-full overflow-hidden rounded-xl bg-[#1D100B] shadow-[inset_0_8px_24px_rgba(0,0,0,0.8)] [container-type:size]">
      <div
        ref={viewportRef}
        className="h-full w-full overflow-y-auto overscroll-contain p-2"
      >
        <div className="flex min-h-full w-full items-center justify-center">
          <div
            className="relative shrink-0 overflow-hidden rounded-sm bg-white shadow-lg"
            style={{
              width: desktopStripWidthCss(layout),
              aspectRatio: `${layout.width} / ${layout.height}`,
            }}
          >
            {children}
          </div>
        </div>
      </div>
      {pip && <div className="absolute right-3 bottom-3 z-30">{pip}</div>}
    </div>
  )
}
