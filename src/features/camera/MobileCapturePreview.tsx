import { Camera, LayoutGrid, SwitchCamera } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { cellPositionPercent, type Layout } from '../../lib/layouts'

interface MobileCapturePreviewProps {
  layout: Layout
  showStrip: boolean
  onChangeView: (showStrip: boolean) => void
  onSwitchCamera: () => void
  shooting: boolean
  activeCell: number | null
  hasShot: boolean
  status: string
  visuallyHideStatus?: boolean
  showActiveOutline?: boolean
  countVal: number
  flash: boolean
  reorderable?: boolean
  feed: ReactNode
  largeOverlay?: ReactNode
  children: ReactNode
}

export function MobileCapturePreview({
  layout,
  showStrip,
  onChangeView,
  onSwitchCamera,
  shooting,
  activeCell,
  hasShot,
  status,
  visuallyHideStatus,
  showActiveOutline = true,
  countVal,
  flash,
  reorderable,
  feed,
  largeOverlay,
  children,
}: MobileCapturePreviewProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const viewfinderRef = useRef<HTMLDivElement>(null)
  const cell = activeCell === null ? undefined : layout.cells[activeCell]
  const tallestCell = Math.max(...layout.cells.map(({ h }) => h))
  const stripWidth = `max(0px, calc((100cqh - 44px) * ${layout.width / tallestCell}))`

  useEffect(() => {
    if (!showStrip || !cell) return
    const viewport = viewportRef.current
    const viewfinder = viewfinderRef.current
    if (!viewport || !viewfinder) return
    const revealCell = () => {
      const view = viewport.getBoundingClientRect()
      const target = viewfinder.getBoundingClientRect()
      const inset = 8
      if (target.top < view.top + inset) {
        viewport.scrollTop += target.top - view.top - inset
      } else if (target.bottom > view.bottom - inset) {
        viewport.scrollTop += target.bottom - view.bottom + inset
      }
    }
    revealCell()
    const observer = new ResizeObserver(revealCell)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [showStrip, cell])

  return (
    <div className="capture-viewfinder grid size-full min-h-0 place-items-center [container-type:size]">
      <div className={`grid max-h-full w-full grid-rows-[44px_minmax(0,1fr)] overflow-hidden rounded-xl bg-[#190e10] ${showStrip ? '' : 'capture-viewfinder-large h-full'}`}
        style={showStrip ? { maxWidth: `max(270px, ${stripWidth})` } : undefined}
      >
        <div className="grid grid-cols-[auto_minmax(0,1fr)_44px] items-center gap-1 px-1 text-white">
          <div role="group" aria-label="Chế độ xem" className="flex items-center gap-0.5">
            <button type="button" aria-pressed={!showStrip} onClick={() => onChangeView(false)}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-1.5 text-[11px] font-bold aria-pressed:bg-white/15">
              <Camera className="size-3.5" /> Cam lớn
            </button>
            <button type="button" aria-pressed={showStrip} onClick={() => onChangeView(true)}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-1.5 text-[11px] font-bold aria-pressed:bg-white/15">
              <LayoutGrid className="size-3.5" /> Theo khung
            </button>
          </div>
          <span className={visuallyHideStatus ? 'sr-only' : 'text-center text-[11px] leading-tight font-bold'} role="status">{status}</span>
          <button
            type="button"
            disabled={shooting}
            onClick={onSwitchCamera}
            aria-label="Đổi camera"
            title="Đổi camera"
            className="col-start-3 grid size-11 place-items-center rounded-xl text-white hover:bg-white/15 disabled:opacity-50"
          >
            <SwitchCamera className="size-5" />
          </button>
        </div>
        <div
          ref={viewportRef}
          data-turn-scroll={reorderable && showStrip ? '' : undefined}
          className={`mx-auto min-h-0 w-full ${showStrip ? 'overflow-y-auto' : 'overflow-hidden'}`}
          style={showStrip ? { maxWidth: stripWidth } : undefined}
        >
          <div
            className={`relative w-full overflow-hidden ${showStrip ? 'bg-white' : 'h-full bg-[#1a1817]'}`}
            style={showStrip ? { aspectRatio: `${layout.width} / ${layout.height}` } : undefined}
          >
            {showStrip && children}
            <div
              ref={viewfinderRef}
              data-viewfinder={showStrip ? 'strip' : 'large'}
              data-active-cell={activeCell ?? undefined}
              className={`pointer-events-none absolute z-20 rounded-sm ${showStrip
                ? cell ? (showActiveOutline ? 'ring-2 ring-[#ff4655]' : '') : 'invisible inset-0'
                : 'inset-0'}`}
              style={showStrip && cell ? cellPositionPercent(layout, cell) : undefined}
            >
              <div className={`relative h-full w-full overflow-hidden rounded-[inherit] ${showStrip && hasShot ? 'invisible' : ''}`}>
                {feed}
              </div>
              {!showStrip && largeOverlay}
              {countVal > 0 && (
                <div className="absolute inset-0 z-30 grid place-items-center rounded-[inherit] bg-black/25">
                  <span className={`font-display font-black tabular-nums text-white drop-shadow-md ${showStrip ? 'text-4xl' : 'text-7xl'}`}>
                    {countVal}
                  </span>
                </div>
              )}
              {flash && <div className="absolute inset-0 z-40 rounded-[inherit] bg-white" />}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
