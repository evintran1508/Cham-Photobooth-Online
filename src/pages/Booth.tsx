import type { PoseRound } from '../features/meme-pose/presets'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BoothSession } from '../features/wysiwyg-booth/BoothSession'
import { createRelaySession } from '../lib/api'
import { cellCount, getLayout } from '../lib/layouts'
import { useBooth } from '../store'

export default function Booth() {
  const nav = useNavigate()
  const { layoutId, frameId, mode, aCells, filterId, countdown, setPhotos } = useBooth()
  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const isRelay = mode === 'relay'
  const indices = isRelay
    ? [...aCells].sort((a, b) => a - b)
    : Array.from({ length: total }, (_, i) => i)

  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const finish = async (shots: Record<number, string>, posePlan: PoseRound[]) => {
    if (!isRelay) {
      setPhotos(Array.from({ length: total }, (_, i) => shots[i]))
      nav('/edit')
      return
    }

    setBusy(true)
    setErr('')
    try {
      const id = await createRelaySession(
        {
          layoutId,
          frameId,
          cols: layout.cols,
          rows: layout.rows,
          totalCells: total,
          filterId,
          countdown,
          aCells: indices,
          posePlan,
        },
        shots,
      )
      nav(`/share/${id}`)
    } catch {
      setErr('Không gửi được ảnh. Vui lòng thử lại.')
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3 md:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => nav('/setup')}
            className="inline-flex items-center gap-1 rounded-md text-xs font-semibold text-[#f4ccd0] transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Đổi khung ảnh
          </button>
          <h1 className="text-lg font-bold tracking-[-0.02em] text-white sm:text-3xl">
            {isRelay
              ? `Chụp phần của bạn (${indices.length}/${total} ô)`
              : 'Căn góc và tạo dáng'}
          </h1>
        </div>

        <span className="silver-panel rounded-full px-3 py-1 text-xs font-bold sm:px-3.5 sm:py-1.5">
          {layout.label}
        </span>
      </div>

      {err && (
        <div className="silver-panel rounded-2xl p-3.5 text-sm font-semibold text-[#9e1a22]">
          {err}
        </div>
      )}

      <BoothSession
        indices={indices}
        relayFirstCells={isRelay ? indices : undefined}
        busy={busy}
        onFinish={finish}
        finishLabel={isRelay ? 'Tạo link gửi bạn' : 'Tiếp tục chỉnh sửa'}
      />
    </section>
  )
}
