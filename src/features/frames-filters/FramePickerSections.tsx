import { ChevronLeft, ChevronRight, Shuffle } from 'lucide-react'
import { useRef, type RefObject } from 'react'
import type { FrameTheme } from '../../lib/frames'
import { FOOTER, type Layout } from '../../lib/layouts'

interface FramePickerSectionsProps {
  layout: Layout
  selectedTheme: FrameTheme
  solidFrames: FrameTheme[]
  specialFrames: FrameTheme[]
  onSelectFrame: (frameId: string) => void
  onShuffleDecor: () => void
}

function SolidFramePreview({ layout, theme }: { layout: Layout; theme: FrameTheme }) {
  const scale = Math.min(72 / layout.width, 82 / layout.height)
  const boxW = Math.round(layout.width * scale)
  const boxH = Math.round(layout.height * scale)
  const footerH = Math.max(4, Math.round(FOOTER * scale))

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-[3px] shadow-xs ring-1 ring-black/15"
      style={{
        width: `${boxW}px`,
        height: `${boxH}px`,
        backgroundColor: theme.bg,
      }}
    >
      {layout.cells.map((c, idx) => (
        <span
          key={idx}
          className="absolute bg-[#d5cfc6] ring-1 ring-black/14 ring-inset"
          style={{
            left: `${c.x * scale}px`,
            top: `${c.y * scale}px`,
            width: `${Math.max(c.w * scale, 2)}px`,
            height: `${Math.max(c.h * scale, 2)}px`,
            borderRadius: `${Math.max(1, Math.round(theme.cellRadius * scale * 2))}px`,
          }}
        />
      ))}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center"
        style={{ height: `${footerH}px` }}
      >
        <span
          className="h-[2px] w-[46%] rounded-full"
          style={{ backgroundColor: theme.fg, opacity: 0.55 }}
        />
      </div>
    </div>
  )
}

export function FramePickerSections({
  layout,
  selectedTheme,
  solidFrames,
  specialFrames,
  onSelectFrame,
  onShuffleDecor,
}: FramePickerSectionsProps) {
  const solidScrollRef = useRef<HTMLDivElement>(null)
  const specialScrollRef = useRef<HTMLDivElement>(null)

  const scrollRow = (ref: RefObject<HTMLDivElement | null>, dir: -1 | 1) => {
    ref.current?.scrollBy({ left: dir * 248, behavior: 'smooth' })
  }

  return (
    <>
      {/* Default Solid Frames */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#171514]">Mặc định</h2>
            <p className="text-[11px] text-[#4a433d]">
              Khung màu trơn · Kéo ngang để xem thêm {solidFrames.length} màu
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {selectedTheme.kind === 'solid' && (
              <button
                type="button"
                onClick={onShuffleDecor}
                aria-label="Đổi vị trí chữ"
                title="Đổi vị trí chữ"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-white text-[11px] font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white sm:h-auto sm:w-auto sm:px-3 sm:py-1"
              >
                <Shuffle className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                <span className="hidden sm:inline">Đổi vị trí chữ</span>
              </button>
            )}
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                aria-label="Cuộn trái khung mặc định"
                onClick={() => scrollRow(solidScrollRef, -1)}
                className="grid h-7 w-7 place-items-center rounded-full bg-white/85 text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Cuộn phải khung mặc định"
                onClick={() => scrollRow(solidScrollRef, 1)}
                className="grid h-7 w-7 place-items-center rounded-full bg-white/85 text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div
          ref={solidScrollRef}
          className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1 pt-1 pb-2 touch-pan-x"
        >
          {solidFrames.map((t) => {
            const active = t.id === selectedTheme.id
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectFrame(t.id)}
                className={`flex w-[100px] shrink-0 snap-start flex-col items-center gap-2 rounded-xl p-2 text-center transition sm:w-[112px] sm:p-2.5 ${
                  active
                    ? 'bg-white shadow-sm ring-2 ring-[#9e1a22]'
                    : 'bg-white/70 ring-1 ring-black/10 hover:bg-white'
                }`}
              >
                <div className="flex h-24 w-full items-center justify-center overflow-hidden rounded-lg bg-[#d9d3cb]/70 p-1.5">
                  <SolidFramePreview layout={layout} theme={t} />
                </div>
                <span className="w-full truncate text-xs font-semibold text-[#171514]">
                  {t.label}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Special Uploaded Frames (only for layouts that have special frames) */}
      {specialFrames.length > 0 && (
        <div className="space-y-3 border-t border-black/10 pt-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#171514]">Đặc biệt</h2>
              <p className="text-[11px] text-[#4a433d]">
                {specialFrames.length} mẫu đặc biệt · Kéo ngang để xem thêm
              </p>
            </div>
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                aria-label="Cuộn trái khung đặc biệt"
                onClick={() => scrollRow(specialScrollRef, -1)}
                className="grid h-7 w-7 place-items-center rounded-full bg-white/85 text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Cuộn phải khung đặc biệt"
                onClick={() => scrollRow(specialScrollRef, 1)}
                className="grid h-7 w-7 place-items-center rounded-full bg-white/85 text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            ref={specialScrollRef}
            className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1 pt-1 pb-2 touch-pan-x"
          >
            {specialFrames.map((t) => {
              const active = t.id === selectedTheme.id
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectFrame(t.id)}
                  className={`flex w-[100px] shrink-0 snap-start flex-col items-center gap-2 rounded-xl p-2 text-center transition sm:w-[112px] sm:p-2.5 ${
                    active
                      ? 'bg-white shadow-sm ring-2 ring-[#9e1a22]'
                      : 'bg-white/70 ring-1 ring-black/10 hover:bg-white'
                  }`}
                >
                  <div className="flex h-24 w-full items-center justify-center overflow-hidden rounded-lg bg-[#d9d3cb]/70 p-1.5">
                    {t.overlayUrl && (
                      <img
                        src={t.overlayUrl}
                        alt={t.label}
                        className="h-full w-auto max-w-full object-contain"
                      />
                    )}
                  </div>
                  <span className="w-full truncate text-xs font-semibold text-[#171514]">
                    {t.label}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}
