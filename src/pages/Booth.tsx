import type { PoseRound } from '../features/meme-pose/presets'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BoothSession } from '../features/wysiwyg-booth/BoothSession'
import { createRelaySession } from '../lib/api'
import { cellCount, getLayout } from '../lib/layouts'
import { useBooth } from '../store'

export default function Booth() {
  const nav = useNavigate()
  const {
    layoutId,
    frameId,
    mode,
    aCells,
    filterId,
    countdown,
    photos,
    photosHydrated,
    motionClips,
    setPhotos,
    setMotionClips,
  } = useBooth()
  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const isRelay = mode === 'relay'
  const indices = isRelay
    ? [...aCells].sort((a, b) => a - b)
    : Array.from({ length: total }, (_, i) => i)

  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const finish = async (
    shots: Record<number, string>,
    posePlan: PoseRound[],
    clips?: Record<number, string[]>,
  ) => {
    if (!isRelay) {
      setMotionClips(clips ?? {})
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

  if (!isRelay && !photosHydrated) {
    return (
      <section className="mx-auto max-w-5xl space-y-4">
        <div className="h-12 w-full animate-pulse rounded-2xl bg-white/15" />
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_260px]">
          <div className="h-[420px] animate-pulse rounded-2xl bg-white/15" />
          <div className="h-[420px] animate-pulse rounded-2xl bg-white/15" />
        </div>
      </section>
    )
  }

  const hasRestorablePhotos = !isRelay && photos.length === total && photos.every(Boolean)
  const initialShots = hasRestorablePhotos
    ? Object.fromEntries(photos.map((photo, idx) => [idx, photo]))
    : undefined
  const initialClips = hasRestorablePhotos ? motionClips : undefined

  return (
    <section className="space-y-3 md:space-y-4">
      {err && (
        <div className="silver-panel mx-auto max-w-5xl rounded-2xl p-3.5 text-sm font-semibold text-[#A62C1E]">
          {err}
        </div>
      )}

      <BoothSession
        indices={indices}
        relayFirstCells={isRelay ? indices : undefined}
        initialShots={initialShots}
        initialClips={initialClips}
        busy={busy}
        modeLabel={isRelay ? 'Relay' : 'Solo'}
        otherOwnerLabel="Phần bạn kia"
        onExit={() => {
          setPhotos([])
          setMotionClips({})
          nav('/setup')
        }}
        exitLabel="Thoát về chọn khung"
        onFinish={finish}
        finishLabel={isRelay ? 'Tạo link gửi bạn' : 'Chỉnh sửa & xuất ảnh'}
      />
    </section>
  )
}
