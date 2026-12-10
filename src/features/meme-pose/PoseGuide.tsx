import { useEffect, useRef, useState } from 'react'
import { COUPLE_IDS, poseImage, shuffled, SOLO_IDS, type PoseRound } from './presets'
import { PosePromptModal } from './PosePromptModal'
import { useBooth } from '../../store'

interface Props {
  rounds: PoseRound[]
  cell: number | null
  shots: Record<number, string>
  shooting: boolean
  turnLabel?: string
  onChange?: (rounds: PoseRound[]) => void
}

export function PoseGuide({ rounds, cell, shots, shooting, turnLabel, onChange }: Props) {
  const enabled = useBooth((s) => s.poseGuideEnabled)
  const update = useBooth((s) => s.setPoseGuideEnabled)
  const [prompt, setPrompt] = useState(true)
  const [coupleTab, setCoupleTab] = useState(false)
  const [error, setError] = useState('')
  const [custom, setCustom] = useState<{ id: string; couple: boolean }[]>([])
  const enlarged = useRef<HTMLDialogElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const round = rounds.find((r) => cell !== null && r.cells.includes(cell))
  const side = round && cell !== null ? round.cells.indexOf(cell) : 0
  const paired = round?.cells.length === 2
  const couple = paired && round.images.length === 1
  const current = round?.images[couple ? 0 : side]
  const partnerTaken = paired && Boolean(shots[round.cells[1 - side]])
  const pairedCell = paired ? round.cells[1 - side] : null
  const canEdit = onChange && !shooting && !(couple && partnerTaken)
  const setEnabled = (value: boolean) => {
    update(value)
    setPrompt(false)
  }

  useEffect(() => {
    dialog.current?.close()
    enlarged.current?.close()
  }, [shooting, cell, pairedCell])

  if (!round || !current || cell === null) return null

  const choices = (asCouple: boolean) => [
    ...(asCouple ? COUPLE_IDS : SOLO_IDS),
    ...custom.filter((p) => p.couple === asCouple).map((p) => p.id),
  ]
  const select = (id: string, asCouple: boolean) => {
    if (!canEdit || (asCouple && (!paired || partnerTaken))) return
    const images = asCouple
      ? [id]
      : round.cells.map((_, i) => {
          if (i === side) return id
          return couple ? SOLO_IDS.find((other) => other !== id)! : round.images[i]
        })
    onChange(rounds.map((r) => (r === round ? { ...r, images } : r)))
    dialog.current?.close()
  }

  const upload = async (file: File) => {
    try {
      const image = await createImageBitmap(file)
      const scale = Math.min(1, 200 / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      image.close()
      const id = canvas.toDataURL('image/jpeg', 0.55)
      if (id.length > 30000) throw new Error()
      if (!dialog.current?.open) return
      setCustom((prev) => [
        ...prev.filter((p) => p.id !== id || p.couple !== coupleTab),
        { id, couple: coupleTab },
      ])
      select(id, coupleTab)
    } catch {
      setError('Không đọc được ảnh. Bạn thử chọn ảnh khác nhé.')
    }
  }

  return (
    <>
      <PosePromptModal
        open={prompt}
        online={paired}
        onAccept={() => setEnabled(true)}
        onDecline={() => setEnabled(false)}
      />
      {enabled ? (
        <aside
          aria-label="Gợi ý tạo dáng"
          className="sticky top-[4.25rem] z-20 flex w-full max-w-3xl items-center gap-3 rounded-2xl bg-[#261819] p-2 text-white shadow-lg ring-1 ring-white/20 sm:top-[4.75rem]"
        >
          <button
            type="button"
            aria-label="Xem ảnh mẫu lớn"
            onClick={() => enlarged.current?.showModal()}
          >
            <img
              src={poseImage(current)}
              alt={couple ? 'Mẫu tạo dáng cho hai người' : 'Mẫu tạo dáng một người'}
              className="h-[clamp(4rem,12dvh,6.5rem)] w-[clamp(5rem,17vw,9rem)] shrink-0 rounded-lg bg-black/30 object-contain"
            />
          </button>
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="text-xs text-[#f4ccd0]">
              {turnLabel || 'Gợi ý tạo dáng'} · Ô {cell + 1}
            </p>
            <p className="text-sm font-bold">{couple ? 'Pose đôi' : 'Pose một người'}</p>
            {couple && (
              <p className="text-xs">
                {side === 0 ? 'Theo nhân vật bên trái' : 'Theo nhân vật bên phải'}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 pr-1 text-xs">
            {canEdit && (
              <button
                type="button"
                className="rounded-full bg-white px-3 py-2 font-bold text-[#241718]"
                onClick={() => {
                  setCoupleTab(Boolean(couple))
                  setError('')
                  dialog.current?.showModal()
                }}
              >
                Chọn pose
              </button>
            )}
            <button type="button" className="px-2 py-1 underline" onClick={() => setEnabled(false)}>
              Ẩn gợi ý
            </button>
          </div>
        </aside>
      ) : (
        <button
          type="button"
          className="self-start rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-[#4e090d]"
          onClick={() => setEnabled(true)}
        >
          Bật gợi ý pose
        </button>
      )}
      <dialog
        ref={enlarged}
        aria-label="Ảnh mẫu tạo dáng"
        className="fixed inset-0 m-auto max-w-[92vw] rounded-2xl bg-[#261819] p-3 text-white backdrop:bg-black/70"
      >
        <img
          src={poseImage(current)}
          alt="Ảnh mẫu tạo dáng phóng lớn"
          className="mx-auto max-h-[60dvh] max-w-full object-contain"
        />
        <button
          type="button"
          className="mt-3 w-full rounded-full bg-white py-2 font-semibold text-[#171514]"
          onClick={() => enlarged.current?.close()}
        >
          Đóng
        </button>
      </dialog>
      <dialog
        ref={dialog}
        aria-label="Chọn pose"
        className="silver-panel fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,32rem)] space-y-4 overflow-y-auto rounded-2xl p-4 backdrop:bg-black/60"
      >
        <div className="flex items-center justify-between">
          <strong>Chọn pose · Ô {cell + 1}</strong>
          <button type="button" onClick={() => dialog.current?.close()}>
            Đóng
          </button>
        </div>
        {paired && (
          <div className="flex gap-2">
            {[false, true].map((pair) => (
              <button
                type="button"
                key={String(pair)}
                disabled={pair && partnerTaken}
                aria-pressed={coupleTab === pair}
                onClick={() => setCoupleTab(pair)}
                className="rounded-full border px-3 py-1.5 text-sm aria-pressed:bg-[#53090e] aria-pressed:text-white disabled:opacity-40"
              >
                {pair ? 'Pose đôi' : 'Pose một người'}
              </button>
            ))}
          </div>
        )}
        {coupleTab && paired && (
          <p className="text-sm">
            Ô {round.cells[0] + 1} và ô {round.cells[1] + 1} dùng chung mẫu, mỗi người làm theo một
            bên.
          </p>
        )}
        <div className="grid max-h-[42dvh] grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">
          {choices(coupleTab).map((id, i) => (
            <button
              key={id}
              type="button"
              aria-label={`Chọn mẫu ${i + 1}`}
              aria-pressed={current === id}
              onClick={() => select(id, coupleTab)}
              className="overflow-hidden rounded-lg aria-pressed:ring-2 aria-pressed:ring-[#9e1a22]"
            >
              <img
                src={poseImage(id)}
                alt=""
                className="aspect-square w-full bg-black/5 object-contain"
              />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 text-sm font-semibold">
          <button
            type="button"
            onClick={() =>
              select(shuffled(choices(coupleTab).filter((id) => id !== current))[0], coupleTab)
            }
          >
            Đổi ngẫu nhiên
          </button>
          {!Object.keys(shots).length && onChange && (
            <button
              type="button"
              onClick={() => {
                const singles = shuffled(choices(false))
                const pairs = shuffled(choices(true))
                let nextSolo = 0
                let nextPair = 0
                onChange(
                  rounds.map((r) => ({
                    ...r,
                    images:
                      r.cells.length === 2 && coupleTab
                        ? [pairs[nextPair++ % pairs.length]]
                        : r.cells.map(() => singles[nextSolo++ % singles.length]),
                  })),
                )
                dialog.current?.close()
              }}
            >
              Đổi cả bộ
            </button>
          )}
          <label className="cursor-pointer">
            {turnLabel ? 'Thêm ảnh mẫu cho hai người' : 'Thêm ảnh riêng'}
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void upload(file)
                e.target.value = ''
              }}
            />
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  )
}
