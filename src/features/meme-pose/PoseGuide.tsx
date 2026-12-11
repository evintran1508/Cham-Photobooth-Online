import { Eye, EyeOff, Images, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { COUPLE_IDS, poseImage, shuffled, SOLO_IDS, type PoseRound } from './presets'
import { PosePromptModal } from './PosePromptModal'
import { useBooth } from '../../store'

interface Props {
  rounds: PoseRound[]
  cell: number | null
  shots: Record<number, string>
  shooting: boolean
  shared?: boolean
  embedded?: boolean
  onChange?: (rounds: PoseRound[]) => void
}

export function PoseGuide({ rounds, cell, shots, shooting, shared, embedded, onChange }: Props) {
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
          className={
            embedded
              ? 'flex min-w-0 items-center justify-end gap-2'
              : 'sticky top-[4.25rem] z-20 flex w-full max-w-3xl items-start justify-center gap-2 sm:top-[4.75rem]'
          }
        >
          <button
            type="button"
            aria-label="Xem ảnh mẫu lớn"
            className="min-w-0"
            onClick={() => enlarged.current?.showModal()}
          >
            <img
              src={poseImage(current)}
              alt={couple ? 'Mẫu tạo dáng cho hai người' : 'Mẫu tạo dáng một người'}
              className={
                embedded
                  ? 'block h-[clamp(4rem,12dvh,5.5rem)] w-[min(24vw,6.5rem)] max-w-full object-contain md:h-[clamp(5.25rem,13dvh,7.5rem)] md:w-[clamp(6rem,11vw,9rem)] lg:h-[clamp(6.25rem,15dvh,8.75rem)] lg:w-[clamp(7.5rem,13vw,11rem)]'
                  : 'block h-auto max-h-[30dvh] w-auto max-w-full sm:max-h-[40dvh]'
              }
            />
          </button>
          <div className="flex shrink-0 flex-col gap-1.5">
            {canEdit && (
              <button
                type="button"
                aria-label="Đổi pose"
                title="Đổi pose"
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#241718] ring-1 ring-black/10 transition hover:bg-[#f4ccd0] md:px-3 md:py-2 md:text-xs"
                onClick={() => {
                  setCoupleTab(Boolean(couple))
                  setError('')
                  dialog.current?.showModal()
                }}
              >
                <Images className="size-3.5 shrink-0" />
                <span>Đổi pose</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Ẩn gợi ý"
              title="Ẩn gợi ý"
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#261819] px-2.5 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/25 transition hover:bg-[#4e090d] md:px-3 md:py-2 md:text-xs"
              onClick={() => setEnabled(false)}
            >
              <EyeOff className="size-3.5 shrink-0" />
              <span>Ẩn gợi ý</span>
            </button>
          </div>
        </aside>
      ) : (
        <button
          type="button"
          aria-label="Bật gợi ý pose"
          title={embedded ? 'Bật gợi ý pose' : undefined}
          className={
            embedded
              ? 'inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-[#4e090d] ring-1 ring-black/12 transition hover:bg-[#f4ccd0]'
              : 'self-start rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-[#4e090d]'
          }
          onClick={() => setEnabled(true)}
        >
          <Eye className="size-3.5 shrink-0" />
          <span>Bật gợi ý pose</span>
        </button>
      )}
      <dialog
        ref={enlarged}
        aria-label="Ảnh mẫu tạo dáng"
        className="fixed inset-0 m-auto max-w-[96vw] bg-[#261819] p-2 text-white backdrop:bg-black/70"
      >
        <img
          src={poseImage(current)}
          alt="Ảnh mẫu tạo dáng phóng lớn"
          className="block h-auto max-h-[84dvh] w-auto max-w-full"
        />
        <button
          type="button"
          aria-label="Đóng"
          className="ml-auto mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-[#171514]"
          onClick={() => enlarged.current?.close()}
        >
          <X className="size-3.5" /> Đóng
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
            {shared ? 'Thêm ảnh mẫu cho hai người' : 'Thêm ảnh riêng'}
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
