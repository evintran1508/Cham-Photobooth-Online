import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import CellPicker from '../components/CellPicker'
import { CopyTextButton } from '../components/CopyTextButton'
import { InviteQrButton } from '../components/InviteDialog'
import { getRelaySession, type SessionData } from '../lib/api'
import { getLayout } from '../lib/layouts'
import { openEditor } from '../lib/navigation'
import { createSocket } from '../lib/socket'

export default function Share() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [s, setS] = useState<SessionData | null>(null)
  const [missing, setMissing] = useState(false)
  const link = `${location.origin}/join/${id}`

  useEffect(() => {
    let alive = true

    const fetchLatest = () =>
      getRelaySession(id)
        .then((d) => {
          if (!alive) return
          setS((prev) => prev?.id === d.id && prev.status === 'completed' ? prev : d)
          setMissing(false)
        })
        .catch(() => {
          if (alive) setMissing(true)
        })

    fetchLatest()

    const socket = createSocket()
    socket.on('connect', () => {
      socket.emit('relay:watch', id)
    })
    socket.on('relay:completed', (completedSession: SessionData) => {
      if (alive && completedSession?.id === id) {
        setS(completedSession)
      }
    })

    const timer = window.setInterval(fetchLatest, 10000)
    return () => {
      alive = false
      window.clearInterval(timer)
      socket.disconnect()
    }
  }, [id])

  if (missing) {
    return (
      <section className="silver-panel mx-auto max-w-xl rounded-2xl p-6 text-sm font-semibold text-[#9e1a22]">
        Không tìm thấy phòng này hoặc phòng đã hết hạn.
      </section>
    )
  }

  if (!s) {
    return (
      <section className="mx-auto max-w-3xl space-y-6">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-white/15" />
        <div className="grid gap-6 md:grid-cols-[220px_1fr]">
          <div className="h-80 animate-pulse rounded-2xl bg-white/15" />
          <div className="h-48 animate-pulse rounded-2xl bg-white/15" />
        </div>
      </section>
    )
  }

  const layout = getLayout(s.layoutId)
  const done = s.status === 'completed'

  return (
    <section className="mx-auto max-w-3xl space-y-6 pb-10">
      <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl">
        {done ? 'Bạn của bạn đã chụp xong' : 'Gửi link cho bạn của bạn'}
      </h1>

      <div className="grid gap-6 md:grid-cols-[220px_1fr] md:items-start">
        <div className="silver-bezel mx-auto w-full max-w-[240px] rounded-2xl p-3 md:mx-0 md:max-w-none">
          <CellPicker layout={layout} aCells={s.aCells} photos={s.cells} />
        </div>

        <div className="silver-panel space-y-4 rounded-2xl p-6">
          {!done ? (
            <>
              <p className="text-sm leading-relaxed text-[#4a433d]">
                Gửi đường link bên dưới cho bạn của bạn. Khi họ mở lên, ảnh của bạn sẽ nằm sẵn trong
                khung để họ chụp tiếp các ô còn trống.
              </p>
              <div className="rounded-xl bg-white p-3.5 font-mono text-xs break-all select-all text-[#171514] ring-1 ring-black/12">
                {link}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CopyTextButton
                  key={link}
                  value={link}
                  subject="link mời"
                  className="inline-flex items-center gap-2 rounded-full bg-[#171514] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#9e1a22]"
                  labelClassName="inline"
                />
                <InviteQrButton
                  key={`qr-${link}`}
                  url={link}
                  mode="relay"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-3 text-sm font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#f6f1eb]"
                />
              </div>
              <p className="text-xs text-[#4a433d]">
                Trang này tự cập nhật ngay khi bạn của bạn chụp xong. Link có hiệu lực trong 7 ngày.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm leading-relaxed text-[#4a433d]">
                Tuyệt vời! Cả hai đã hoàn thành đủ các ô ảnh. Tiếp tục chọn khung họa tiết và nhận
                ảnh.
              </p>
              <button
                type="button"
                onClick={() => openEditor(s, nav)}
                className="inline-flex items-center gap-2 rounded-full bg-[#9e1a22] px-7 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514]"
              >
                <ArrowRight className="h-4 w-4" /> Tiếp tục chỉnh sửa
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
