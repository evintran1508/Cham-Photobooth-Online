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
    title: 'Solo',
    subtitle: 'Tự tạo dáng với máy ảnh cá nhân',
    image: '/modes/mode-solo.jpg',
  },
  {
    id: 'live',
    title: 'Live',
    subtitle: 'Chụp chung trực tiếp ngay lúc này',
    image: '/modes/mode-live.jpg',
  },
  {
    id: 'relay',
    title: 'Relay',
    subtitle: 'Chụp trước, gửi link bạn chụp tiếp các ô còn lại',
    image: '/modes/mode-relay.jpg',
  },
  {
    id: 'upload',
    title: 'Upload',
    subtitle: 'Tải ảnh từ máy lên ghép khung và chỉnh màu',
    image: '/modes/mode-upload.svg',
  },
]

export default function Home() {
  const nav = useNavigate()
  const { mode, setMode, setPhotos, setMotionClips } = useBooth()
  const [roomCode, setRoomCode] = useState('')

  const chooseMode = (selected: Mode) => {
    if (selected !== mode) {
      setPhotos([])
      setMotionClips({})
    }
    setMode(selected)
    if (selected === 'upload') nav('/upload')
    else nav('/setup')
  }

  const joinLiveByCode = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = roomCode.trim().toUpperCase()
    if (clean.length >= 4) nav(`/live/${clean}`)
  }

  return (
    <section className="space-y-6 pb-10 sm:space-y-8">
      <div className="space-y-2 py-1 sm:py-2">
        <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-[#F1E6D6] sm:text-4xl">
          Chọn kiểu chụp của bạn
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-[#D8C4AE]">
          Chọn chế độ chụp hoặc tải ảnh từ máy để ghép vào khung và chọn bộ lọc cho bộ ảnh của bạn.
        </p>
      </div>

      {/* 4 Cream Mode Cards above the fold */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 md:gap-5">
        {MODES.map((m) => {
          const selected = mode === m.id
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => chooseMode(m.id)}
              className={`silver-panel group flex h-full flex-col overflow-hidden rounded-2xl p-2.5 text-left transition duration-150 hover:-translate-y-0.5 ${
                selected ? 'ring-2 ring-[#FFC83D] ring-offset-2 ring-offset-[#3B2218]' : ''
              }`}
            >
              <div className="overflow-hidden rounded-xl bg-[#FAF5ED] ring-1 ring-[#3B2218]/15">
                <img src={m.image} alt={m.title} className="aspect-[4/3] w-full object-cover" />
              </div>

              <div className="flex flex-1 items-start justify-between gap-3 px-2.5 pt-3.5 pb-2">
                <div>
                  <h2 className="font-editorial text-2xl leading-none font-bold tracking-[0.03em] text-[#2B1810] sm:text-[28px]">
                    {m.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#63483B]">{m.subtitle}</p>
                </div>
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FFC83D] text-[#3B2218] transition duration-150 group-hover:scale-105 group-hover:bg-[#FFB703]">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Quick Join Existing Room below mode cards */}
      <form
        onSubmit={joinLiveByCode}
        className="silver-panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <label htmlFor="room-code-input" className="text-sm font-bold text-[#2B1810]">
          Đã có mã phòng Live từ bạn bè?
        </label>
        <div className="flex gap-2">
          <input
            id="room-code-input"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            placeholder="Nhập mã phòng"
            maxLength={8}
            className="w-full rounded-full bg-[#FAF5ED] px-4 py-2 text-xs font-semibold tracking-widest text-[#2B1810] uppercase ring-1 ring-[#3B2218]/15 placeholder:normal-case placeholder:tracking-normal placeholder:text-[#63483B]/75 sm:w-48"
          />
          <button
            type="submit"
            disabled={roomCode.trim().length < 4}
            className="shrink-0 rounded-full bg-[#FFC83D] px-5 py-2 text-xs font-bold text-[#3B2218] shadow-xs transition duration-150 hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300] disabled:cursor-not-allowed disabled:bg-[#DFD0BC] disabled:text-[#63483B] disabled:shadow-none"
          >
            Vào phòng
          </button>
        </div>
      </form>
    </section>
  )
}
