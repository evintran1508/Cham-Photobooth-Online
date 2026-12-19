import { CountdownPicker } from '../components/CountdownPicker'
import { countdownLabel } from '../lib/countdown.mjs'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Link2,
  Upload,
  Video,
} from 'lucide-react'
import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import CellPicker from '../components/CellPicker'
import { cellCount, getLayout, LAYOUTS } from '../lib/layouts'
import { useBooth } from '../store'

const MODE_LABELS = {
  solo: { title: 'Solo', icon: Camera },
  live: { title: 'Live', icon: Video },
  relay: { title: 'Relay', icon: Link2 },
  upload: { title: 'Upload', icon: Upload },
} as const

export default function Setup() {
  const nav = useNavigate()
  const scrollRef = useRef<HTMLDivElement>(null)
  const {
    mode,
    layoutId,
    setLayout,
    countdown,
    setCountdown,
    aCells,
    setACells,
    setPhotos,
    setMotionClips,
  } = useBooth()

  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const all = Array.from({ length: total }, (_, i) => i)
  const activeModeMeta = MODE_LABELS[mode]
  const ModeIcon = activeModeMeta.icon

  const toggle = (i: number) => {
    const next = aCells.includes(i) ? aCells.filter((x) => x !== i) : [...aCells, i]
    if (next.length >= 1 && next.length < total) setACells(next.sort((a, b) => a - b))
  }

  const presets = [
    { label: 'Xen kẽ', cells: all.filter((i) => i % 2 === 0) },
    { label: 'Nửa đầu', cells: all.slice(0, Math.ceil(total / 2)) },
    { label: 'Nửa sau', cells: all.slice(Math.floor(total / 2)) },
  ]

  const scrollLayouts = (dir: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: dir * 280, behavior: 'smooth' })
  }

  const goCapture = () => {
    if (mode === 'live') nav('/live')
    else if (mode === 'upload') nav('/upload')
    else {
      setPhotos([])
      setMotionClips({})
      nav('/booth')
    }
  }

  return (
    <section className="space-y-6 pb-10">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => nav('/')}
            aria-label="Đổi loại chụp"
            title="Đổi loại chụp"
            className="silver-panel inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-bold transition hover:brightness-105 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#3B2218]" />
            <span className="hidden sm:inline">Đổi loại chụp</span>
          </button>

          <span className="silver-panel inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold">
            <ModeIcon className="h-3.5 w-3.5 text-[#3B2218]" />
            <span className="font-editorial text-lg leading-none font-bold tracking-[0.03em] text-[#2B1810]">
              {activeModeMeta.title}
            </span>
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-[#F1E6D6] sm:text-4xl">
            Thiết lập khung chụp
          </h1>
          <p className="text-sm text-[#D8C4AE]">
            Màu lọc và họa tiết trang trí sẽ được chọn sau khi hoàn tất chọn ảnh.
          </p>
        </div>
      </div>

      {/* Logical 2-Column Studio Setup */}
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_260px] md:items-start lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-6">
        {/* Left: Horizontal Layout Carousel + Mode Specific Settings */}
        <div className="silver-panel min-w-0 space-y-6 rounded-2xl p-5 sm:p-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#2B1810]">Bố cục dải ảnh</h2>
                <p className="text-xs text-[#63483B]">Kéo ngang để xem thêm {LAYOUTS.length} kiểu khung</p>
              </div>
              <div className="hidden items-center gap-1.5 sm:flex">
                <button
                  type="button"
                  aria-label="Cuộn trái"
                  onClick={() => scrollLayouts(-1)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Cuộn phải"
                  onClick={() => scrollLayouts(1)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative">
              <div
                ref={scrollRef}
                className="flex snap-x snap-mandatory gap-3 overflow-x-auto pt-1 pr-6 pb-2 touch-pan-x"
              >
                {LAYOUTS.map((l) => {
                  const active = l.id === layoutId
                  const scale = Math.min(76 / l.width, 80 / l.height)
                  const boxW = Math.round(l.width * scale)
                  const boxH = Math.round(l.height * scale)

                  return (
                    <button
                      key={l.id}
                      type="button"
                      aria-label={`${l.label} · ${l.tag}`}
                      aria-pressed={active}
                      onClick={() => setLayout(l.id)}
                      className={`flex w-[118px] shrink-0 snap-start flex-col items-center justify-between gap-2.5 rounded-xl border-2 p-3 transition duration-150 focus-visible:-outline-offset-4 focus-visible:outline-[#3B2218] sm:w-[134px] ${
                        active
                          ? 'border-[#3B2218] bg-[#FFF8E6] ring-2 ring-[#FFC83D] shadow-md'
                          : 'border-[#3B2218]/12 bg-[#FAF5ED]/80 hover:border-[#3B2218]/45 hover:bg-[#FAF5ED]'
                      }`}
                    >
                      <div className="flex h-[88px] w-full items-center justify-center overflow-hidden">
                        <div
                          className="relative shrink-0 overflow-hidden rounded-[3px] bg-[#2B1810] shadow-xs"
                          style={{ width: `${boxW}px`, height: `${boxH}px` }}
                        >
                          {l.cells.map((c, idx) => (
                            <span
                              key={idx}
                              className={`absolute rounded-[1.5px] ${
                                active ? 'bg-[#FFC83D]/70' : 'bg-[#F1E6D6]/50'
                              }`}
                              style={{
                                left: `${c.x * scale}px`,
                                top: `${c.y * scale}px`,
                                width: `${Math.max(c.w * scale, 2)}px`,
                                height: `${Math.max(c.h * scale, 2)}px`,
                              }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="w-full text-center">
                        <div className="text-xs font-bold tabular-nums text-[#2B1810]">{l.tag}</div>
                      </div>
                    </button>
                  )
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#EFE2D0] to-transparent"
              />
            </div>
          </div>

          {mode === 'relay' && (
            <div className="border-t border-[#3B2218]/12 pt-5">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="mx-auto w-36 shrink-0 sm:mx-0">
                  <CellPicker layout={layout} aCells={aCells} onToggle={toggle} />
                </div>
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-[#2B1810]">Bạn muốn chụp ô nào trước?</h3>
                  <p className="text-xs leading-relaxed text-[#63483B]">
                    Chạm vào từng ô bên trái để đổi. Các ô còn lại sẽ để bạn của bạn chụp nối tiếp
                    qua link.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {presets.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setACells(p.cells)}
                        className="rounded-full bg-[#FAF5ED] px-3.5 py-1.5 text-xs font-semibold text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-[#FFF4D1]"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs font-bold tabular-nums text-[#8C4F00]">
                    Bạn chụp {aCells.length} ô · Bạn của bạn chụp {total - aCells.length} ô
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Cream Summary & Start Dock */}
        <aside className="silver-panel space-y-5 rounded-2xl p-5">
          {mode !== 'upload' && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-bold text-[#2B1810]">Đếm ngược mỗi tấm</h2>
              <CountdownPicker value={countdown} onChange={setCountdown} />
            </div>
          )}

          <div className="space-y-2 rounded-xl bg-[#FAF5ED] p-3.5 text-xs ring-1 ring-[#3B2218]/10">
            <div className="flex justify-between">
              <span className="text-[#63483B]">Kiểu chụp</span>
              <span className="font-bold text-[#2B1810]">{activeModeMeta.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#63483B]">Số ảnh</span>
              <span className="font-bold tabular-nums text-[#2B1810]">{total} tấm</span>
            </div>
            {mode !== 'upload' && (
              <div className="flex justify-between">
                <span className="text-[#63483B]">Đếm ngược</span>
                <span className="font-bold tabular-nums text-[#2B1810]">{countdownLabel(countdown)}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={goCapture}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FFC83D] py-3.5 text-sm font-bold text-[#3B2218] shadow-sm transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]"
          >
            {mode === 'live'
              ? 'Tạo phòng chụp chung'
              : mode === 'upload'
                ? 'Tải ảnh lên'
                : 'Vào phòng chụp'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </aside>
      </div>
    </section>
  )
}
