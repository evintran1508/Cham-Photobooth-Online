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
  countVal: number
  flash: boolean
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
  countVal,
  flash,
  feed,
  largeOverlay,
  children,
}: MobileCapturePreviewProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const viewfinderRef = useRef<HTMLDivElement>(null)
  const cell = activeCell === null ? undefined : layout.cells[activeCell]
  const tallestCell = Math.max(...layout.cells.map(({ h }) => h))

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
    <div className="flex w-full flex-col items-center gap-2">
      <div role="group" aria-label="Cách xem camera" className="silver-panel inline-flex rounded-full p-1">
        <button
          type="button"
          aria-pressed={!showStrip}
          onClick={() => onChangeView(false)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-[#171514] aria-pressed:bg-[#171514] aria-pressed:text-white"
        >
          <Camera className="size-4" /> Cam lớn
        </button>
        <button
          type="button"
          aria-pressed={showStrip}
          onClick={() => onChangeView(true)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-[#171514] aria-pressed:bg-[#171514] aria-pressed:text-white"
        >
          <LayoutGrid className="size-4" /> Theo khung
        </button>
      </div>

      <div
        className={`silver-bezel relative w-full rounded-2xl p-2 ${showStrip ? 'pt-14' : 'max-w-[min(28rem,calc(44dvh*4/3))]'}`}
        style={showStrip ? { maxWidth: `min(360px, calc((52dvh - 16px) * ${layout.width / tallestCell} + 28px))` } : undefined}
      >
        {showStrip && (
          <span className="absolute top-2 left-3 flex min-h-11 max-w-[calc(100%-4rem)] items-center text-xs font-bold text-[#171514]" role="status">
            {status}
          </span>
        )}
        <div
          ref={viewportRef}
          className={showStrip ? 'max-h-[52dvh] overflow-y-auto rounded-xl bg-[#1b1817] p-1.5' : ''}
        >
          <div
            className={`relative w-full overflow-hidden ${showStrip ? 'rounded-sm bg-white' : 'rounded-xl bg-[#1a1817]'}`}
            style={{ aspectRatio: showStrip ? `${layout.width} / ${layout.height}` : '4 / 3' }}
          >
            {showStrip && children}
            <div
              ref={viewfinderRef}
              data-viewfinder={showStrip ? 'strip' : 'large'}
              data-active-cell={activeCell ?? undefined}
              className={`pointer-events-none absolute z-20 rounded-sm ${showStrip
                ? cell ? 'ring-2 ring-[#ff4655]' : 'invisible inset-0'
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
        <button
          type="button"
          disabled={shooting}
          onClick={onSwitchCamera}
          aria-label="Đổi camera"
          title="Đổi camera"
          className="absolute top-2 right-2 z-30 grid size-11 place-items-center rounded-full bg-black/75 text-white ring-1 ring-white/50 disabled:opacity-50"
        >
          <SwitchCamera className="size-5" />
        </button>
      </div>
    </div>
  )
}
