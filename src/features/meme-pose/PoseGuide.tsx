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
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [custom, setCustom] = useState<{ id: string; couple: boolean }[]>([])
  const enlarged = useRef<HTMLDialogElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const round = rounds.find((r) => cell !== null && r.cells.includes(cell))
  const side = round && cell !== null ? round.cells.indexOf(cell) : 0
  const paired = round?.cells.length === 2
  const isSharedCouple = paired && round.images.length === 1
  const current = round?.images[isSharedCouple ? 0 : side]
  const isCouplePose =
    Boolean(current) &&
    (COUPLE_IDS.includes(current!) || custom.some((p) => p.couple && p.id === current))
  const partnerTaken = paired && Boolean(shots[round.cells[1 - side]])
  const pairedCell = paired ? round.cells[1 - side] : null
  const canEdit = Boolean(onChange) && !shooting && !(isSharedCouple && partnerTaken)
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
    if (!canEdit || !onChange) return
    const shareAcrossPair = asCouple && paired && !partnerTaken
    const images =
      !paired || shareAcrossPair
        ? [id]
        : round.cells.map((_, i) => {
            if (i === side) return id
            return isSharedCouple ? SOLO_IDS.find((other) => other !== id)! : round.images[i]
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
            onClick={() => {
              setPreviewId(null)
              enlarged.current?.showModal()
            }}
          >
            <img
              src={poseImage(current)}
              alt={
                isSharedCouple || isCouplePose
                  ? 'Mẫu tạo dáng cho hai người'
                  : 'Mẫu tạo dáng một người'
              }
              className={
                embedded
                  ? 'block h-[clamp(4rem,12dvh,5.5rem)] w-[min(24vw,6.5rem)] max-w-full object-contain md:h-[clamp(5.25rem,13dvh,7.5rem)] md:w-[clamp(6rem,11vw,9rem)] lg:h-[clamp(6.25rem,15dvh,8.75rem)] lg:w-[clamp(7.5rem,13vw,11rem)]'
                  : 'block h-auto max-h-[30dvh] w-auto max-w-full sm:max-h-[40dvh]'
              }
            />
          </button>
          <div className="flex shrink-0 flex-col gap-1.5">
            {!shooting && (
              <button
                type="button"
                aria-label={canEdit ? 'Đổi pose' : 'Xem pose'}
                title={canEdit ? 'Đổi pose' : 'Xem pose'}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#241718] ring-1 ring-black/10 transition hover:bg-[#f4ccd0] md:px-3 md:py-2 md:text-xs"
                onClick={() => {
                  setCoupleTab(isSharedCouple || isCouplePose)
                  setError('')
                  dialog.current?.showModal()
                }}
              >
                <Images className="size-3.5 shrink-0" />
                <span>{canEdit ? 'Đổi pose' : 'Xem pose'}</span>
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
        onClose={() => setPreviewId(null)}
        className="fixed inset-0 m-auto max-w-[96vw] bg-[#261819] p-2 text-white backdrop:bg-black/70"
      >
        <img
          src={poseImage(previewId ?? current)}
          alt="Ảnh mẫu tạo dáng phóng lớn"
          className="block h-auto max-h-[84dvh] w-auto max-w-full"
        />
        <button
          type="button"
          aria-label="Đóng"
          className="ml-auto mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-[#171514]"
          onClick={() => {
            setPreviewId(null)
            enlarged.current?.close()
          }}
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
          <strong>{canEdit ? `Chọn pose · Ô ${cell + 1}` : `Xem mẫu pose · Ô ${cell + 1}`}</strong>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-xs font-bold text-[#171514] ring-1 ring-black/10 hover:bg-white"
          >
            <X className="size-3.5" /> Đóng
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {[false, true].map((pair) => (
            <button
              type="button"
              key={String(pair)}
              aria-pressed={coupleTab === pair}
              onClick={() => setCoupleTab(pair)}
              className="rounded-full bg-white/80 px-3.5 py-1.5 text-xs font-bold text-[#171514] ring-1 ring-black/10 transition hover:bg-white aria-pressed:bg-[#53090e] aria-pressed:text-white"
            >
              {pair ? 'Pose đôi' : 'Pose một người'}
            </button>
          ))}
        </div>
        <div className="grid max-h-[42dvh] grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">
          {choices(coupleTab).map((id, i) => (
            <button
              key={id}
              type="button"
              aria-label={`${canEdit ? 'Chọn' : 'Xem'} mẫu ${i + 1}`}
              aria-pressed={current === id}
              onClick={() => {
                if (canEdit) {
                  select(id, coupleTab)
                } else {
                  setPreviewId(id)
                  enlarged.current?.showModal()
                }
              }}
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
        {canEdit ? (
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
                      images: coupleTab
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
        ) : (
          <p className="text-xs font-medium text-[#4a433d]">
            Bấm vào từng mẫu để phóng to xem chi tiết.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  )
}
