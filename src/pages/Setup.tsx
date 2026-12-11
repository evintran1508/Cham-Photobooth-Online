import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Link2,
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
    else nav('/booth')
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
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#9e1a22]" />
            <span className="hidden sm:inline">Đổi loại chụp</span>
          </button>

          <span className="silver-panel inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold">
            <ModeIcon className="h-3.5 w-3.5 text-[#9e1a22]" />
            <span className="font-editorial text-lg leading-none font-bold tracking-[0.03em] text-[#171514]">
              {activeModeMeta.title}
            </span>
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl">
            Thiết lập khung chụp
          </h1>
          <p className="text-sm text-[#f4ccd0]">
            Màu lọc và họa tiết trang trí sẽ được chọn sau khi chụp xong.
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
                <h2 className="text-sm font-bold text-[#171514]">Bố cục dải ảnh</h2>
                <p className="text-xs text-[#4a433d]">Kéo ngang để xem thêm {LAYOUTS.length} kiểu khung</p>
              </div>
              <div className="hidden items-center gap-1.5 sm:flex">
                <button
                  type="button"
                  aria-label="Cuộn trái"
                  onClick={() => scrollLayouts(-1)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/85 text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Cuộn phải"
                  onClick={() => scrollLayouts(1)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/85 text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={scrollRef}
              className="flex snap-x snap-mandatory gap-3 overflow-x-auto pt-1 pb-2 touch-pan-x"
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
                    onClick={() => setLayout(l.id)}
                    className={`flex w-[118px] shrink-0 snap-start flex-col items-center justify-between gap-2.5 rounded-xl p-3 transition duration-150 sm:w-[134px] ${
                      active
                        ? 'bg-white shadow-md ring-2 ring-[#9e1a22]'
                        : 'bg-white/70 ring-1 ring-black/10 hover:bg-white'
                    }`}
                  >
                    <div className="flex h-[88px] w-full items-center justify-center overflow-hidden">
                      <div
                        className="relative shrink-0 overflow-hidden rounded-[3px] bg-[#171514] shadow-xs"
                        style={{ width: `${boxW}px`, height: `${boxH}px` }}
                      >
                        {l.cells.map((c, idx) => (
                          <span
                            key={idx}
                            className="absolute rounded-[1.5px] bg-white/45"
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
                      <div className="text-xs font-bold tabular-nums text-[#171514]">{l.tag}</div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {mode === 'relay' && (
            <div className="border-t border-black/10 pt-5">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="mx-auto w-36 shrink-0 sm:mx-0">
                  <CellPicker layout={layout} aCells={aCells} onToggle={toggle} />
                </div>
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-[#171514]">Bạn muốn chụp ô nào trước?</h3>
                  <p className="text-xs leading-relaxed text-[#4a433d]">
                    Chạm vào từng ô bên trái để đổi. Các ô còn lại sẽ để bạn của bạn chụp nối tiếp
                    qua link.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {presets.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setACells(p.cells)}
                        className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs font-bold tabular-nums text-[#9e1a22]">
                    Bạn chụp {aCells.length} ô · Bạn của bạn chụp {total - aCells.length} ô
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Brushed Silver Summary & Start Dock */}
        <aside className="silver-panel space-y-5 rounded-2xl p-5">
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-[#171514]">Đếm ngược mỗi tấm</h2>
            <div className="grid grid-cols-3 rounded-full bg-[#c4bdb4] p-1">
              {[3, 5, 10].map((sec) => {
                const active = countdown === sec
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setCountdown(sec)}
                    className={`rounded-full py-1.5 text-xs font-bold tabular-nums transition ${
                      active
                        ? 'bg-white text-[#171514] shadow-xs'
                        : 'text-[#332e2a] hover:text-[#171514]'
                    }`}
                  >
                    {sec}s
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-2 rounded-xl bg-white/65 p-3.5 text-xs ring-1 ring-black/8">
            <div className="flex justify-between">
              <span className="text-[#4a433d]">Kiểu chụp</span>
              <span className="font-bold text-[#171514]">{activeModeMeta.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4a433d]">Số ảnh</span>
              <span className="font-bold tabular-nums text-[#171514]">{total} tấm</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4a433d]">Đếm ngược</span>
              <span className="font-bold tabular-nums text-[#171514]">{countdown} giây</span>
            </div>
          </div>

          <button
            type="button"
            onClick={goCapture}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#9e1a22] py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514]"
          >
            {mode === 'live' ? 'Tạo phòng chụp chung' : 'Vào phòng chụp'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </aside>
      </div>
    </section>
  )
}
