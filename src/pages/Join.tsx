import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import CellPicker from '../components/CellPicker'
import { BoothSession } from '../features/wysiwyg-booth/BoothSession'
import { completeRelaySession, getRelaySession, type SessionData } from '../lib/api'
import { cellCount, getLayout } from '../lib/layouts'
import { openEditor } from '../lib/navigation'
import { useBooth } from '../store'

export default function Join() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [s, setS] = useState<SessionData | null>(null)
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [forkNotice, setForkNotice] = useState(false)

  useEffect(() => {
    getRelaySession(id)
      .then((d) => {
        setS(d)
        const st = useBooth.getState()
        st.setLayout(d.layoutId)
        st.setFrameId(d.frameId || 'classic-white')
        st.setFilter(d.filterId || 'none')
        st.setCountdown(d.countdown || 3)
      })
      .catch(() => setMissing(true))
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
      <section className="mx-auto max-w-4xl space-y-6">
        <div className="h-9 w-72 animate-pulse rounded-xl bg-white/15" />
        <div className="mx-auto h-96 max-w-md animate-pulse rounded-2xl bg-white/15" />
      </section>
    )
  }

  const layout = getLayout(s.layoutId)
  const total = cellCount(layout)
  const mine = Array.from({ length: total }, (_, i) => i).filter((i) => !s.aCells.includes(i))

  if (s.status === 'completed') {
    return (
      <section className="mx-auto max-w-3xl space-y-6 pb-10">
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-white sm:text-3xl">
          Dải ảnh chung đã hoàn thành
        </h1>
        <div className="grid gap-6 md:grid-cols-[220px_1fr] md:items-start">
          <div className="silver-bezel rounded-2xl p-3">
            <CellPicker layout={layout} aCells={s.aCells} photos={s.cells} />
          </div>
          <div className="silver-panel space-y-4 rounded-2xl p-6">
            <p className="text-sm leading-relaxed text-[#4a433d]">
              Cả hai bạn đã hoàn thành đủ các ô ảnh. Mở trình trang trí để chọn khung và nhận ảnh
              ngay.
            </p>
            <button
              type="button"
              onClick={() => openEditor(s, nav)}
              className="inline-flex items-center gap-2 rounded-full bg-[#9e1a22] px-7 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514]"
            >
              <Sparkles className="h-4 w-4" /> Tiếp tục chỉnh sửa
            </button>
          </div>
        </div>
      </section>
    )
  }

  const finish = async (shots: Record<number, string>) => {
    setBusy(true)
    setErr('')
    try {
      const result = await completeRelaySession(id, shots)
      if (result.forked) {
        setForkNotice(true)
        setTimeout(() => openEditor(result.session, nav), 1200)
      } else {
        openEditor(result.session, nav)
      }
    } catch {
      setErr('Không gửi được ảnh. Vui lòng thử lại.')
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3 md:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold tracking-[-0.02em] text-white sm:text-3xl">
          Nửa còn lại là của bạn
        </h1>
        <span className="silver-panel rounded-full px-3 py-1 text-xs font-bold tabular-nums sm:px-3.5 sm:py-1.5">
          Chụp {mine.length}/{total} ô
        </span>
      </div>

      {forkNotice && (
        <div className="silver-panel rounded-2xl p-3.5 text-sm font-semibold text-[#9e1a22]">
          Phòng gốc đã có người hoàn thành trước — hệ thống đã tự tạo một bản hoàn chỉnh riêng cho
          bạn và người gửi link.
        </div>
      )}

      {err && (
        <div className="silver-panel rounded-2xl p-3.5 text-sm font-semibold text-[#9e1a22]">
          {err}
        </div>
      )}

      <BoothSession
        indices={mine}
        relayFirstCells={s.posePlan ? s.aCells : undefined}
        sharedPoses={s.posePlan}
        preFilledShots={s.cells}
        busy={busy}
        onFinish={finish}
        finishLabel="Tiếp tục chỉnh sửa"
      />
    </section>
  )
}
