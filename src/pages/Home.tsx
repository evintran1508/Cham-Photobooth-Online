import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBooth, type Mode } from '../store'

const MODES: Array<{
  id: Mode
  title: string
  subtitle: string
  image: string
}> = [
  {
    id: 'solo',
    title: 'Chụp một mình',
    subtitle: 'Tự tạo dáng với máy ảnh cá nhân',
    image: '/modes/mode-solo.jpg',
  },
  {
    id: 'live',
    title: 'Chụp trực tiếp cùng bạn',
    subtitle: 'Chụp chung trực tiếp ngay lúc này',
    image: '/modes/mode-live.jpg',
  },
  {
    id: 'relay',
    title: 'Chụp nối tiếp qua link',
    subtitle: 'Chụp trước, gửi link bạn chụp tiếp',
    image: '/modes/mode-relay.jpg',
  },
]

export default function Home() {
  const nav = useNavigate()
  const { mode, setMode } = useBooth()
  const [roomCode, setRoomCode] = useState('')

  const chooseMode = (selected: Mode) => {
    setMode(selected)
    nav('/setup')
  }

  const joinLiveByCode = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = roomCode.trim().toUpperCase()
    if (clean.length >= 4) nav(`/live/${clean}`)
  }

  return (
    <section className="space-y-8 pb-10">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-[#171214] px-4 py-5 ring-1 ring-white/15 sm:gap-8 sm:px-8 sm:py-6">
        <div className="space-y-2">
          <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl">
            Chọn kiểu chụp của bạn
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-[#e1cdd0]">
            Chọn chế độ chụp, bố cục khung và màu sắc cho bộ ảnh của bạn.
          </p>
        </div>
        <div className="border-l border-white/15 pl-3 sm:pr-2 sm:pl-8">
          <img
            src="/cham-logo.png"
            alt="CHẠM Photobooth Online"
            width={376}
            height={500}
            className="h-24 w-auto sm:h-36"
          />
        </div>
      </div>

      {/* 3 Brushed-Silver Mode Cards */}
      <div className="grid gap-5 md:grid-cols-3">
        {MODES.map((m) => {
          const selected = mode === m.id
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => chooseMode(m.id)}
              className={`silver-panel group flex h-full flex-col overflow-hidden rounded-2xl p-2.5 text-left transition duration-150 hover:-translate-y-0.5 ${
                selected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#7c1016]' : ''
              }`}
            >
              <div className="overflow-hidden rounded-xl bg-[#f6f1eb] ring-1 ring-black/15">
                <img src={m.image} alt={m.title} className="aspect-[4/3] w-full object-cover" />
              </div>

              <div className="flex flex-1 items-start justify-between gap-3 px-2.5 pt-3.5 pb-2">
                <div>
                  <h2 className="text-base font-bold text-[#171514]">{m.title}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#4a433d]">{m.subtitle}</p>
                </div>
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#171514] text-white transition duration-150 group-hover:bg-[#9e1a22]">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Quick Join Existing Room */}
      <form
        onSubmit={joinLiveByCode}
        className="silver-panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <label htmlFor="room-code-input" className="text-sm font-bold text-[#171514]">
          Đã có mã phòng từ bạn bè?
        </label>
        <div className="flex gap-2">
          <input
            id="room-code-input"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            placeholder="Nhập mã phòng"
            maxLength={8}
            className="w-full rounded-full bg-white px-4 py-2 text-xs font-semibold tracking-widest text-[#171514] uppercase ring-1 ring-black/15 placeholder:normal-case placeholder:tracking-normal placeholder:text-[#575049] sm:w-48"
          />
          <button
            type="submit"
            disabled={roomCode.trim().length < 4}
            className="shrink-0 rounded-full bg-[#9e1a22] px-5 py-2 text-xs font-bold text-white transition duration-150 hover:bg-[#171514] disabled:cursor-not-allowed disabled:bg-[#b8b0a7] disabled:text-[#2e2925]"
          >
            Vào phòng
          </button>
        </div>
      </form>
    </section>
  )
}
